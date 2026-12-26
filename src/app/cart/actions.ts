"use server";

import "server-only";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

const slugSchema = z.string().min(1).max(120).regex(/^[a-z0-9-]+$/);

/**
 * Refresh the expiring signed image URLs stored in a visitor's local cart.
 * Only currently published products and their first image are returned.
 */
export async function refreshCartThumbnails(slugs: string[]): Promise<Record<string, string>> {
  const parsed = z.array(slugSchema).max(20).safeParse([...new Set(slugs)]);
  if (!parsed.success || !parsed.data.length) return {};

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: products, error } = await admin
    .from("products")
    .select("slug, product_media(storage_path, sort_order, media_type)")
    .in("slug", parsed.data)
    .eq("status", "published")
    .eq("deployment_environment", environment);

  if (error || !products) {
    console.error("[cart] Could not refresh product thumbnails", { code: error?.code });
    return {};
  }

  const firstImageBySlug = new Map<string, string>();
  for (const product of products) {
    const firstImage = (product.product_media ?? [])
      .filter((media) => media.media_type !== "video" &&
        typeof media.storage_path === "string" &&
        media.storage_path.length > 0 &&
        !/^https?:\\/\\//i.test(media.storage_path))
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))[0];

    if (firstImage?.storage_path) firstImageBySlug.set(product.slug, firstImage.storage_path);
  }

  const paths = [...new Set(firstImageBySlug.values())];
  if (!paths.length) return {};

  const { data: signedRows, error: signError } = await admin.storage
    .from("product-media")
    .createSignedUrls(paths, 60 * 60);

  if (signError || !signedRows) {
    console.error("[cart] Could not sign refreshed product thumbnails", { message: signError?.message });
    return {};
  }

  const signedByPath = new Map<string, string>();
  for (const row of signedRows) {
    if (row.path && row.signedUrl) signedByPath.set(row.path, row.signedUrl);
  }

  const refreshed: Record<string, string> = {};
  for (const [slug, path] of firstImageBySlug) {
    const url = signedByPath.get(path);
    if (url) refreshed[slug] = url;
  }
  return refreshed;
}
