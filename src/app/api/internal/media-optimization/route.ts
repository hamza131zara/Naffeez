import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { extractBearerToken, isSupportedImagePath } from "@/lib/media/optimization-guards.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PRODUCT_BUCKET = "product-media";
const STOREFRONT_BUCKET = "storefront-media";
const PRODUCT_PREFIX = "production/optimized/products/";
const HOMEPAGE_PREFIX = "production/optimized/homepage/";
const STORAGE_MARKER = "/storage/v1/object/public/storefront-media/";
const HOMEPAGE_KEYS = ["homepage_campaign", "homepage_experience", "homepage_sections"] as const;
const DEFAULT_BATCH_SIZE = 2;
const MAX_BATCH_SIZE = 3;

sharp.concurrency(1);
sharp.cache({ memory: 32, files: 0, items: 8 });

function isAuthorised(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return false;
  const supplied =
    extractBearerToken(request.headers.get("authorization")) ||
    request.headers.get("x-cron-secret")?.trim() ||
    "";
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

function imageExtension(path: string): boolean {
  return isSupportedImagePath(path);
}

function safeHomepagePath(value: string): string | null {
  const markerIndex = value.indexOf(STORAGE_MARKER);
  if (markerIndex < 0) return null;
  const rawPath = value.slice(markerIndex + STORAGE_MARKER.length).split(/[?#]/, 1)[0];
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (!path.startsWith("staging/homepage/")) return null;
  if (path.split("/").some((part) => part === ".." || part === ".")) return null;
  return imageExtension(path) ? path : null;
}

function collectHomepagePaths(value: unknown, paths: Set<string>): void {
  if (typeof value === "string") {
    const path = safeHomepagePath(value);
    if (path) paths.add(path);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectHomepagePaths(item, paths);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectHomepagePaths(item, paths);
    }
  }
}

function remapHomepageValue(value: unknown, replacements: Map<string, string>): unknown {
  if (typeof value === "string") {
    let next = value;
    for (const [sourcePath, destinationPath] of replacements) {
      next = next.replaceAll(STORAGE_MARKER + sourcePath, STORAGE_MARKER + destinationPath);
    }
    return next;
  }
  if (Array.isArray(value)) {
    return value.map((item) => remapHomepageValue(item, replacements));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .map(([key, item]) => [key, remapHomepageValue(item, replacements)])
    );
  }
  return value;
}

async function optimizeWebp(
  sourceBytes: Buffer,
  width: number,
  height: number
): Promise<Buffer> {
  return sharp(sourceBytes, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width,
      height,
      fit: "inside",
      withoutEnlargement: true
    })
    .webp({ quality: 78, effort: 4, smartSubsample: true })
    .toBuffer();
}

async function getPendingProductMedia(admin: ReturnType<typeof createSupabaseAdminClient>) {
  const { data: products, error: productsError } = await admin
    .from("products")
    .select("id")
    .eq("deployment_environment", "production")
    .eq("status", "published");
  if (productsError) throw new Error("Could not read published Production products.");

  const productIds = (products || []).map((product) => product.id);
  if (!productIds.length) return [];

  const { data: media, error: mediaError } = await admin
    .from("product_media")
    .select("id,product_id,storage_path,zoom_storage_path,media_type")
    .in("product_id", productIds)
    .order("product_id")
    .order("sort_order");
  if (mediaError) throw new Error("Could not read Production product media.");

  return (media || []).filter((item) =>
    item.media_type !== "video" &&
    !item.storage_path.startsWith(PRODUCT_PREFIX) &&
    imageExtension(item.storage_path)
  );
}

async function getPendingHomepageAssets(admin: ReturnType<typeof createSupabaseAdminClient>) {
  const { data: rows, error } = await admin
    .from("storefront_content")
    .select("key,value_json")
    .eq("deployment_environment", "production")
    .eq("is_published", true)
    .in("key", [...HOMEPAGE_KEYS]);
  if (error) throw new Error("Could not read published Production homepage settings.");

  const paths = new Set<string>();
  (rows || []).forEach((row) => collectHomepagePaths(row.value_json, paths));
  return { rows: rows || [], paths: [...paths] };
}

async function optimizeProductAsset(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  item: {
    id: string;
    product_id: string;
    storage_path: string;
    zoom_storage_path: string | null;
  }
) {
  const storage = admin.storage.from(PRODUCT_BUCKET);
  const { data: original, error: downloadError } = await storage.download(item.storage_path);
  if (downloadError || !original) {
    throw new Error("Could not download a Production product image for optimization.");
  }

  const originalBytes = Buffer.from(await original.arrayBuffer());
  const optimizedBytes = await optimizeWebp(originalBytes, 1600, 1600);
  const destinationPath = PRODUCT_PREFIX + item.product_id + "/" + item.id + ".webp";

  const { error: uploadError } = await storage.upload(destinationPath, optimizedBytes, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: true
  });
  if (uploadError) throw new Error("Could not save an optimized Production product image.");

  const { error: updateError } = await admin
    .from("product_media")
    .update({
      storage_path: destinationPath,
      // Keep the full-size original available for the product lightbox's zoom action.
      zoom_storage_path: item.zoom_storage_path || item.storage_path
    })
    .eq("id", item.id)
    .eq("product_id", item.product_id);
  if (updateError) throw new Error("Could not update the Production product image reference.");

  return {
    kind: "product",
    originalBytes: originalBytes.byteLength,
    optimizedBytes: optimizedBytes.byteLength,
    savedPercent: Math.max(0, Math.round((1 - optimizedBytes.byteLength / originalBytes.byteLength) * 100))
  };
}

async function optimizeHomepageAsset(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  sourcePath: string,
  rows: Array<{ key: string; value_json: unknown }>
) {
  const storage = admin.storage.from(STOREFRONT_BUCKET);
  const { data: original, error: downloadError } = await storage.download(sourcePath);
  if (downloadError || !original) {
    throw new Error("Could not download a Production homepage image for optimization.");
  }

  const originalBytes = Buffer.from(await original.arrayBuffer());
  const optimizedBytes = await optimizeWebp(originalBytes, 1800, 1400);
  const hash = createHash("sha256").update(sourcePath).digest("hex").slice(0, 20);
  const destinationPath = HOMEPAGE_PREFIX + hash + ".webp";

  const { error: uploadError } = await storage.upload(destinationPath, optimizedBytes, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: true
  });
  if (uploadError) throw new Error("Could not save an optimized Production homepage image.");

  const replacement = new Map([[sourcePath, destinationPath]]);
  for (const row of rows) {
    const current = JSON.stringify(row.value_json);
    if (!current.includes(STORAGE_MARKER + sourcePath)) continue;

    const { error: updateError } = await admin
      .from("storefront_content")
      .update({
        value_json: remapHomepageValue(row.value_json, replacement) as typeof row.value_json,
        updated_at: new Date().toISOString()
      })
      .eq("deployment_environment", "production")
      .eq("key", row.key);
    if (updateError) throw new Error("Could not update a Production homepage image reference.");
  }

  return {
    kind: "homepage",
    originalBytes: originalBytes.byteLength,
    optimizedBytes: optimizedBytes.byteLength,
    savedPercent: Math.max(0, Math.round((1 - optimizedBytes.byteLength / originalBytes.byteLength) * 100))
  };
}

async function handle(request: NextRequest) {
  if (!isAuthorised(request)) return jsonError("Unauthorized", 401);
  if (process.env.NAFFEEZ_DEPLOYMENT_ENV !== "production") {
    return jsonError("Media optimization is only enabled on the Production deployment.", 403);
  }

  const admin = createSupabaseAdminClient();

  if (request.method === "GET") {
    return NextResponse.json({
      status: "ready",
      environment: "production"
    }, { headers: { "Cache-Control": "no-store" } });
  }

  let requestedBatch = DEFAULT_BATCH_SIZE;
  try {
    const body = await request.json() as { batchSize?: unknown };
    if (typeof body.batchSize === "number" && Number.isFinite(body.batchSize)) {
      requestedBatch = Math.floor(body.batchSize);
    }
  } catch {
    // A missing or malformed body uses the safe default batch size.
  }
  const batchSize = Math.max(1, Math.min(MAX_BATCH_SIZE, requestedBatch));

  const processed: Array<Record<string, number | string>> = [];
  let remainingProduct = await getPendingProductMedia(admin);
  let remainingHomepage = await getPendingHomepageAssets(admin);

  while (processed.length < batchSize && remainingProduct.length) {
    const item = remainingProduct[0];
    processed.push(await optimizeProductAsset(admin, item));
    remainingProduct = await getPendingProductMedia(admin);
    remainingHomepage = await getPendingHomepageAssets(admin);
  }

  while (processed.length < batchSize && !remainingProduct.length && remainingHomepage.paths.length) {
    const sourcePath = remainingHomepage.paths[0];
    processed.push(await optimizeHomepageAsset(admin, sourcePath, remainingHomepage.rows));
    remainingHomepage = await getPendingHomepageAssets(admin);
  }

  const remaining = remainingProduct.length + remainingHomepage.paths.length;
  return NextResponse.json({
    environment: "production",
    processed: processed.length,
    remaining,
    remainingProductImages: remainingProduct.length,
    remainingHomepageImages: remainingHomepage.paths.length,
    done: remaining === 0,
    results: processed
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
