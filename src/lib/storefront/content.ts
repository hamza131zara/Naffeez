import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import type { Json } from "@/lib/supabase/database.types";

export type StorefrontContentKey = "announcement" | "homepage_campaign" | "social_links" | "homepage_sections" | "category_size_guides" | "homepage_experience" | "store_navigation" | "product_detail_page" | `product_display_settings:${string}`;

export function productDisplaySettingsKey(productId: string): StorefrontContentKey {
  return `product_display_settings:${productId}`;
}

const readPublishedStorefrontContent = cache(async (
  key: StorefrontContentKey,
  environment: "production" | "staging"
): Promise<Record<string, unknown> | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("storefront_content")
    .select("value_json")
    .eq("key", key)
    .eq("deployment_environment", environment)
    .eq("is_published", true)
    .maybeSingle();

  if (error || !data?.value_json || typeof data.value_json !== "object" || Array.isArray(data.value_json)) {
    if (error) console.error("[storefront] Public content could not be loaded", { key, code: error.code });
    return null;
  }

  return data.value_json as Record<string, unknown>;
});

export async function getPublishedStorefrontContent<T extends Record<string, unknown>>(
  key: StorefrontContentKey,
  fallback: T
): Promise<T> {
  const environment = await getDeploymentEnvironment();
  const value = await readPublishedStorefrontContent(key, environment);
  return (value ?? fallback) as T & Json;
}

export function safePublicHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    const stockMediaDomains = ["unsplash.com", "pixabay.com", "pexels.com"];
    const isStockMedia = stockMediaDomains.some((domain) => host === domain || host.endsWith("." + domain));
    if (parsed.protocol !== "https:" || isStockMedia) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}


export function safePublicVideoUrl(value: unknown): string | null {
  const url = safePublicHttpsUrl(value);
  if (!url) return null;

  try {
    const path = new URL(url).pathname.toLowerCase();
    return path.endsWith(".mp4") || path.endsWith(".webm") ? url : null;
  } catch {
    return null;
  }
}
