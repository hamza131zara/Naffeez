import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export type StorePage = {
  id: string;
  slug: string;
  title: string;
  meta_description: string | null;
  body_markdown: string;
  status: string;
  published_at: string | null;
};

export async function getPublishedStorePage(slug: string): Promise<StorePage | null> {
  const [client, environment] = await Promise.all([
    createSupabaseServerClient(),
    getDeploymentEnvironment()
  ]);
  if (!client) return null;

  const { data, error } = await client
    .from("store_pages")
    .select("id,slug,title,meta_description,body_markdown,status,published_at")
    .eq("slug", slug)
    .eq("deployment_environment", environment)
    .eq("status", "published")
    .not("published_at", "is", null)
    .maybeSingle();

  if (error) {
    console.error("[store-pages] Published page query failed", { code: error.code, slug });
    return null;
  }
  return data;
}
