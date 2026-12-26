"use server";

import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

const slugSchema = z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const productSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: slugSchema,
  description: z.string().trim().max(12000),
  price: z.coerce.number().finite().min(0).max(10000000),
  compareAtPrice: z.string().trim().max(16).refine((value) => value === "" || /^\d+(?:\.\d{1,2})?$/.test(value)),
  categoryId: z.string().uuid().or(z.literal("")),
  material: z.string().trim().max(120),
  fit: z.string().trim().max(120),
  season: z.string().trim().max(120),
  audience: z.enum(["men", "unisex", "women", "kids", "all"]),
  status: z.enum(["draft", "published", "archived"])
});
const variantSchema = z.object({
  productId: z.string().uuid(),
  sku: z.string().trim().max(80),
  sizeLabel: z.string().trim().max(40),
  colorName: z.string().trim().max(80),
  colorCode: z.string().trim().max(16).regex(/^$|^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
  priceOverride: z.string().trim(),
  initialStock: z.coerce.number().int().min(0).max(1000000)
});
const uuidSchema = z.string().uuid();

function field(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}

function revalidateCatalog() {
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  revalidatePath("/shop");
  revalidatePath("/");
}

export async function createProduct(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const parsed = productSchema.safeParse({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    price: field(formData, "price"),
    compareAtPrice: field(formData, "compareAtPrice"),
    categoryId: field(formData, "categoryId"),
    material: field(formData, "material"),
    fit: field(formData, "fit"),
    season: field(formData, "season"),
    audience: field(formData, "audience") || "men",
    status: field(formData, "status") || "draft"
  });
  if (!parsed.success) redirect("/admin/products?error=product");
  const compareAtMinor = parsed.data.compareAtPrice ? Math.round(Number(parsed.data.compareAtPrice) * 100) : null;
  if (compareAtMinor !== null && compareAtMinor <= Math.round(parsed.data.price * 100)) redirect("/admin/products?error=compare-price");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  if (parsed.data.categoryId) {
    const { data: category } = await admin.from("categories").select("id").eq("id", parsed.data.categoryId).eq("deployment_environment", environment).maybeSingle();
    if (!category) redirect("/admin/products?error=category-environment");
  }
  const now = new Date().toISOString();
  const { data, error } = await admin.from("products").insert({
    deployment_environment: environment,
    title: parsed.data.title,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    base_price_minor: Math.round(parsed.data.price * 100),
    compare_at_price_minor: compareAtMinor,
    category_id: parsed.data.categoryId || null,
    material: parsed.data.material || null,
    fit: parsed.data.fit || null,
    season: parsed.data.season || null,
    audience: parsed.data.audience,
    status: parsed.data.status,
    published_at: parsed.data.status === "published" ? now : null
  }).select("id,title,slug,status,base_price_minor").single();

  if (error || !data) redirect("/admin/products?error=save");
  await recordAdminAudit({
    actorId: user.id,
    action: "product.create",
    entityType: "product",
    entityId: data.id,
    after: data
  });
  revalidateCatalog();
  redirect("/admin/products/" + data.id + "?created=1");
}

export async function updateProduct(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  if (!uuidSchema.safeParse(productId).success) redirect("/admin/products?error=product");
  const parsed = productSchema.safeParse({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    price: field(formData, "price"),
    compareAtPrice: field(formData, "compareAtPrice"),
    categoryId: field(formData, "categoryId"),
    material: field(formData, "material"),
    fit: field(formData, "fit"),
    season: field(formData, "season"),
    audience: field(formData, "audience") || "men",
    status: field(formData, "status")
  });
  if (!parsed.success) redirect("/admin/products/" + productId + "?error=product");
  const compareAtMinor = parsed.data.compareAtPrice ? Math.round(Number(parsed.data.compareAtPrice) * 100) : null;
  if (compareAtMinor !== null && compareAtMinor <= Math.round(parsed.data.price * 100)) redirect("/admin/products/" + productId + "?error=compare-price");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("products").select("*").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/products?error=missing");
  if (parsed.data.categoryId) {
    const { data: category } = await admin.from("categories").select("id").eq("id", parsed.data.categoryId).eq("deployment_environment", environment).maybeSingle();
    if (!category) redirect("/admin/products/" + productId + "?error=category-environment");
  }

  const now = new Date().toISOString();
  const { data, error } = await admin.from("products").update({
    title: parsed.data.title,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    base_price_minor: Math.round(parsed.data.price * 100),
    compare_at_price_minor: compareAtMinor,
    category_id: parsed.data.categoryId || null,
    material: parsed.data.material || null,
    fit: parsed.data.fit || null,
    season: parsed.data.season || null,
    audience: parsed.data.audience,
    status: parsed.data.status,
    published_at: parsed.data.status === "published" ? (before.published_at || now) : null,
    updated_at: now
  }).eq("id", productId).eq("deployment_environment", environment).select("id,title,slug,status,base_price_minor").single();

  if (error || !data) redirect("/admin/products/" + productId + "?error=save");
  await recordAdminAudit({
    actorId: user.id,
    action: "product.update",
    entityType: "product",
    entityId: productId,
    before,
    after: data
  });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?updated=1");
}

export async function deleteProduct(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  if (!uuidSchema.safeParse(productId).success) redirect("/admin/products?error=product");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("products").select("id,title,slug").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/products?error=missing");

  const { data: variants } = await admin.from("product_variants").select("id").eq("product_id", productId).eq("deployment_environment", environment);
  const variantIds = (variants || []).map((variant) => variant.id);
  if (variantIds.length) {
    const { count, error: movementError } = await admin.from("inventory_movements")
      .select("id", { count: "exact", head: true }).in("variant_id", variantIds);
    if (movementError || (count ?? 0) > 0) redirect("/admin/products/" + productId + "?error=history");
    const { error: stockDeleteError } = await admin.from("inventory_levels").delete().in("variant_id", variantIds);
    if (stockDeleteError) redirect("/admin/products/" + productId + "?error=stock");
  }

  const { data: media } = await admin.from("product_media")
    .select("storage_path,zoom_storage_path").eq("product_id", productId);
  const paths = (media || []).flatMap((item) => [item.storage_path, item.zoom_storage_path].filter((path): path is string => Boolean(path) && !path.startsWith("https://")));
  if (paths.length) await admin.storage.from("product-media").remove(paths);

  const { error } = await admin.from("products").delete().eq("id", productId).eq("deployment_environment", environment);
  if (error) redirect("/admin/products/" + productId + "?error=delete");
  await recordAdminAudit({ actorId: user.id, action: "product.delete", entityType: "product", entityId: productId, before });
  revalidateCatalog();
  redirect("/admin/products?deleted=1");
}

export async function createCategory(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    slug: slugSchema,
    description: z.string().trim().max(600),
    sortOrder: z.coerce.number().int().min(0).max(10000)
  });
  const parsed = schema.safeParse({
    name: field(formData, "name"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    sortOrder: field(formData, "sortOrder") || "0"
  });
  if (!parsed.success) redirect("/admin/products?error=category");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data, error } = await admin.from("categories").insert({
    deployment_environment: environment,
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    sort_order: parsed.data.sortOrder,
    is_active: true
  }).select("id,name,slug").single();
  if (error || !data) redirect("/admin/products?error=category-save");
  await recordAdminAudit({ actorId: user.id, action: "category.create", entityType: "category", entityId: data.id, after: data });
  revalidateCatalog();
  redirect("/admin/products?category-created=1");
}

export async function setCategoryActive(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const id = field(formData, "categoryId");
  if (!uuidSchema.safeParse(id).success) redirect("/admin/products?error=category");
  const active = field(formData, "active") === "true";
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("categories").select("*").eq("id", id).eq("deployment_environment", environment).maybeSingle();
  const { data, error } = await admin.from("categories").update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", id).eq("deployment_environment", environment).select("id,name,is_active").single();
  if (error || !data) redirect("/admin/products?error=category-save");
  await recordAdminAudit({ actorId: user.id, action: "category.visibility", entityType: "category", entityId: id, before, after: data });
  revalidateCatalog();
  redirect("/admin/products?category-updated=1");
}

export async function createProductVariant(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const parsed = variantSchema.safeParse({
    productId: field(formData, "productId"),
    sku: field(formData, "sku"),
    sizeLabel: field(formData, "sizeLabel"),
    colorName: field(formData, "colorName"),
    colorCode: field(formData, "colorCode"),
    priceOverride: field(formData, "priceOverride"),
    initialStock: field(formData, "initialStock") || "0"
  });
  if (!parsed.success) redirect("/admin/products?error=variant");
  if (parsed.data.initialStock > 0) await requireAdminPermission("inventory.manage");
  let priceOverrideMinor: number | null = null;
  if (parsed.data.priceOverride) {
    const price = Number(parsed.data.priceOverride);
    if (!Number.isFinite(price) || price < 0 || price > 10000000) redirect("/admin/products/" + parsed.data.productId + "?error=variant");
    priceOverrideMinor = Math.round(price * 100);
  }
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: parentProduct } = await admin.from("products").select("id").eq("id", parsed.data.productId).eq("deployment_environment", environment).maybeSingle();
  if (!parentProduct) redirect("/admin/products?error=product-environment");
  const { data: variant, error } = await admin.from("product_variants").insert({
    deployment_environment: environment,
    product_id: parsed.data.productId,
    sku: parsed.data.sku || null,
    size_label: parsed.data.sizeLabel || null,
    color_name: parsed.data.colorName || null,
    color_code: parsed.data.colorCode || null,
    price_override_minor: priceOverrideMinor,
    is_active: true
  }).select("id,product_id,sku,size_label,color_name,color_code,price_override_minor").single();
  if (error || !variant) redirect("/admin/products/" + parsed.data.productId + "?error=variant-save");

  const { error: stockError } = await admin.from("inventory_levels").insert({
    variant_id: variant.id,
    quantity_on_hand: 0,
    quantity_reserved: 0,
    low_stock_threshold: 0
  });
  if (stockError) {
    await admin.from("product_variants").delete().eq("id", variant.id);
    redirect("/admin/products/" + parsed.data.productId + "?error=variant-stock");
  }
  if (parsed.data.initialStock > 0) {
    const openingCode = "OPEN-" + variant.id.slice(0, 8).toUpperCase();
    const { error: volumeError } = await admin.rpc("admin_receive_inventory_volume", {
      p_actor_id: user.id,
      p_environment: environment,
      p_volume_code: openingCode,
      p_volume_label: "Opening stock — " + (parsed.data.sku || variant.id.slice(0, 8)),
      p_volume_type: "opening",
      p_supplier_name: null,
      p_received_on: new Date().toISOString().slice(0, 10),
      p_notes: "Opening quantity entered while creating this product variant. Acquisition cost was not recorded.",
      p_items: [{ variant_id: variant.id, quantity: parsed.data.initialStock, unit_cost_minor: null }]
    });
    if (volumeError) {
      await admin.from("inventory_levels").delete().eq("variant_id", variant.id);
      await admin.from("product_variants").delete().eq("id", variant.id);
      redirect("/admin/products/" + parsed.data.productId + "?error=variant-stock");
    }
  }
  await recordAdminAudit({ actorId: user.id, action: "product_variant.create", entityType: "product_variant", entityId: variant.id, after: variant });
  revalidateCatalog();
  redirect("/admin/products/" + parsed.data.productId + "?variant-created=1");
}

export async function updateProductVariant(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const variantId = field(formData, "variantId");
  const productId = field(formData, "productId");
  if (!uuidSchema.safeParse(variantId).success || !uuidSchema.safeParse(productId).success) redirect("/admin/products");
  const schema = z.object({
    sku: z.string().trim().max(80),
    sizeLabel: z.string().trim().max(40),
    colorName: z.string().trim().max(80),
    colorCode: z.string().trim().max(16).regex(/^$|^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
    priceOverride: z.string().trim()
  });
  const parsed = schema.safeParse({
    sku: field(formData, "sku"),
    sizeLabel: field(formData, "sizeLabel"),
    colorName: field(formData, "colorName"),
    colorCode: field(formData, "colorCode"),
    priceOverride: field(formData, "priceOverride")
  });
  if (!parsed.success) redirect("/admin/products/" + productId + "?error=variant");
  let priceOverrideMinor: number | null = null;
  if (parsed.data.priceOverride) {
    const price = Number(parsed.data.priceOverride);
    if (!Number.isFinite(price) || price < 0 || price > 10000000) redirect("/admin/products/" + productId + "?error=variant");
    priceOverrideMinor = Math.round(price * 100);
  }
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("product_variants").select("*").eq("id", variantId).eq("product_id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/products/" + productId + "?error=missing");
  const { data, error } = await admin.from("product_variants").update({
    sku: parsed.data.sku || null,
    size_label: parsed.data.sizeLabel || null,
    color_name: parsed.data.colorName || null,
    color_code: parsed.data.colorCode || null,
    price_override_minor: priceOverrideMinor,
    updated_at: new Date().toISOString()
  }).eq("id", variantId).eq("deployment_environment", environment).select("id,product_id,sku,size_label,color_name,color_code,price_override_minor").single();
  if (error || !data) redirect("/admin/products/" + productId + "?error=variant-save");
  await recordAdminAudit({ actorId: user.id, action: "product_variant.update", entityType: "product_variant", entityId: variantId, before, after: data });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?variant-updated=1");
}

export async function setProductVariantActive(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const variantId = field(formData, "variantId");
  const productId = field(formData, "productId");
  const active = field(formData, "active") === "true";
  if (!uuidSchema.safeParse(variantId).success || !uuidSchema.safeParse(productId).success) redirect("/admin/products");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("product_variants").select("*").eq("id", variantId).eq("product_id", productId).eq("deployment_environment", environment).maybeSingle();
  const { data, error } = await admin.from("product_variants").update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", variantId).eq("product_id", productId).eq("deployment_environment", environment).select("id,is_active").single();
  if (error || !data) redirect("/admin/products/" + productId + "?error=variant-save");
  await recordAdminAudit({ actorId: user.id, action: "product_variant.visibility", entityType: "product_variant", entityId: variantId, before, after: data });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?variant-updated=1");
}

type ProductMediaPayload = {
  bytes: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/avif";
  extension: string;
};

const MEDIA_LIMIT_BYTES = 8 * 1024 * 1024;
const MEDIA_BATCH_LIMIT_BYTES = 40 * 1024 * 1024;
const MEDIA_BATCH_LIMIT = 10;

function detectProductImage(bytes: Buffer): ProductMediaPayload["mimeType"] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (bytes.length >= 16 && bytes.toString("ascii", 4, 8) === "ftyp"
    && ["avif", "avis"].includes(bytes.toString("ascii", 8, 12))) return "image/avif";
  return null;
}

function imageExtension(mimeType: ProductMediaPayload["mimeType"]) {
  return mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1];
}

function googleDriveFileId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.hostname !== "drive.google.com" || (url.port && url.port !== "443")) return null;
    const pathMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
    const id = pathMatch?.[1] || url.searchParams.get("id");
    return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function allowedDriveHost(url: URL) {
  return url.protocol === "https:"
    && (!url.port || url.port === "443")
    && (url.hostname === "drive.google.com"
      || url.hostname === "drive.usercontent.google.com"
      || url.hostname.endsWith(".googleusercontent.com"));
}

async function readDriveBodyLimited(response: Response): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Google Drive returned an empty response.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MEDIA_LIMIT_BYTES) {
        await reader.cancel();
        throw new Error("Each image must be 8 MB or smaller.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

async function fetchGoogleDriveImage(rawUrl: string): Promise<ProductMediaPayload> {
  const id = googleDriveFileId(rawUrl);
  if (!id) throw new Error("Use a valid public Google Drive file-sharing link.");
  let target = "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(id);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = new URL(target);
    if (!allowedDriveHost(current)) throw new Error("The Google Drive download redirected to an unsupported host.");
    const response = await fetch(current, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
      headers: { "user-agent": "Mozilla/5.0 NaffeezProductMediaImporter/1.0" }
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Google Drive returned an incomplete download redirect.");
      target = new URL(location, current).toString();
      continue;
    }
    if (!response.ok) throw new Error("Google Drive could not provide the image. Check link access permissions.");
    const sizeHeader = Number(response.headers.get("content-length") || 0);
    if (sizeHeader > MEDIA_LIMIT_BYTES) throw new Error("Each image must be 8 MB or smaller.");
    const bytes = await readDriveBodyLimited(response);
    const mimeType = detectProductImage(bytes);
    if (!mimeType) throw new Error("The shared Drive file is not a supported JPEG, PNG, WebP or AVIF image.");
    return { bytes, mimeType, extension: imageExtension(mimeType) };
  }
  throw new Error("Google Drive redirected too many times. Try a direct public file-sharing link.");
}

async function persistProductMediaBatch(args: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  productId: string;
  productTitle: string;
  altText: string;
  actorId: string;
  images: ProductMediaPayload[];
}) {
  const { admin, productId, productTitle, altText, actorId, images } = args;
  const { data: lastMedia } = await admin.from("product_media")
    .select("sort_order")
    .eq("product_id", productId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  let nextOrder = (lastMedia?.sort_order ?? -1) + 1;
  const paths: string[] = [];
  const rows: Array<{ product_id: string; storage_path: string; alt_text: string; sort_order: number; media_role: string }> = [];

  for (const image of images) {
    const storagePath = productId + "/" + randomUUID() + "." + image.extension;
    const { error } = await admin.storage.from("product-media").upload(storagePath, image.bytes, {
      contentType: image.mimeType,
      upsert: false
    });
    if (error) {
      if (paths.length) await admin.storage.from("product-media").remove(paths);
      return { ok: false as const };
    }
    paths.push(storagePath);
    rows.push({
      product_id: productId,
      storage_path: storagePath,
      alt_text: altText || productTitle,
      sort_order: nextOrder++,
      media_role: "gallery"
    });
  }

  const { data: inserted, error: insertError } = await admin.from("product_media")
    .insert(rows)
    .select("id,storage_path");
  if (insertError || !inserted || inserted.length !== rows.length) {
    await admin.storage.from("product-media").remove(paths);
    return { ok: false as const };
  }

  for (const item of inserted) {
    await recordAdminAudit({
      actorId,
      action: "product_media.bulk_upload",
      entityType: "product_media",
      entityId: item.id,
      after: { product_id: productId, storage_path: item.storage_path }
    });
  }
  return { ok: true as const, count: inserted.length };
}

export async function uploadProductMedia(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const altText = field(formData, "altText");
  const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (!uuidSchema.safeParse(productId).success || files.length < 1 || files.length > MEDIA_BATCH_LIMIT) {
    redirect("/admin/products/" + productId + "?error=media");
  }

  let totalBytes = 0;
  const images: ProductMediaPayload[] = [];
  for (const file of files) {
    totalBytes += file.size;
    if (file.size > MEDIA_LIMIT_BYTES || totalBytes > MEDIA_BATCH_LIMIT_BYTES) {
      redirect("/admin/products/" + productId + "?error=media-size");
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const mimeType = detectProductImage(bytes);
    if (!mimeType) redirect("/admin/products/" + productId + "?error=media-type");
    images.push({ bytes, mimeType, extension: imageExtension(mimeType) });
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id,title")
    .eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");

  const result = await persistProductMediaBatch({
    admin, productId, productTitle: product.title, altText, actorId: user.id, images
  });
  if (!result.ok) redirect("/admin/products/" + productId + "?error=media-save");
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-added=" + result.count);
}

export async function importProductMediaFromDrive(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const altText = field(formData, "altText");
  const urls = field(formData, "urls").split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  if (!uuidSchema.safeParse(productId).success || urls.length < 1 || urls.length > MEDIA_BATCH_LIMIT) {
    redirect("/admin/products/" + productId + "?error=drive-links");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id,title")
    .eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");

  let images: ProductMediaPayload[];
  try {
    images = [];
    let totalBytes = 0;
    for (const url of urls) {
      const image = await fetchGoogleDriveImage(url);
      totalBytes += image.bytes.length;
      if (totalBytes > MEDIA_BATCH_LIMIT_BYTES) throw new Error("The total image batch must not exceed 40 MB.");
      images.push(image);
    }
  } catch {
    redirect("/admin/products/" + productId + "?error=drive-import");
  }

  const result = await persistProductMediaBatch({
    admin, productId, productTitle: product.title, altText, actorId: user.id, images
  });
  if (!result.ok) redirect("/admin/products/" + productId + "?error=media-save");
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-added=" + result.count);
}

export async function deleteProductMedia(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  if (!uuidSchema.safeParse(productId).success || !uuidSchema.safeParse(mediaId).success) redirect("/admin/products");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");
  const { data: before } = await admin.from("product_media").select("*").eq("id", mediaId).eq("product_id", productId).maybeSingle();
  if (!before) redirect("/admin/products/" + productId + "?error=missing");
  const paths = [before.storage_path, before.zoom_storage_path].filter((path): path is string => Boolean(path) && !path.startsWith("https://"));
  if (paths.length) await admin.storage.from("product-media").remove(paths);
  const { error } = await admin.from("product_media").delete().eq("id", mediaId).eq("product_id", productId);
  if (error) redirect("/admin/products/" + productId + "?error=media-delete");
  await recordAdminAudit({ actorId: user.id, action: "product_media.delete", entityType: "product_media", entityId: mediaId, before });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-removed=1");
}


export async function setProductStatus(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const status = field(formData, "status");
  if (!uuidSchema.safeParse(productId).success || !["draft", "published", "archived"].includes(status)) redirect("/admin/products");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("products").select("id,status,published_at").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/products?error=missing");
  const { data, error } = await admin.from("products").update({
    status,
    published_at: status === "published" ? (before.published_at || new Date().toISOString()) : null,
    updated_at: new Date().toISOString()
  }).eq("id", productId).eq("deployment_environment", environment).select("id,status,published_at").single();
  if (error || !data) redirect("/admin/products/" + productId + "?error=status");
  await recordAdminAudit({ actorId: user.id, action: "product.status", entityType: "product", entityId: productId, before, after: data });
  revalidateCatalog();
  redirect("/admin/products?status-updated=1");
}
