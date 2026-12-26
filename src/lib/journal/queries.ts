import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export type JournalArticle = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body_markdown: string;
  category: string;
  cover_storage_path: string | null;
  cover_alt_text: string | null;
  author_name: string;
  is_featured: boolean;
  published_at: string | null;
  cover_url: string | null;
};

function isSampleArticleSlug(slug: string): boolean {
  return slug.toLowerCase().startsWith("sample-");
}

function withCoverUrl(client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, article: Omit<JournalArticle, "cover_url">): JournalArticle {
  let coverUrl: string | null = null;
  const storagePath = article.cover_storage_path;
  if (storagePath) {
    let isStockPhoto = false;
    try {
      const url = new URL(storagePath);
      const host = url.hostname.toLowerCase();
      isStockPhoto = url.protocol === "https:" && (host === "unsplash.com" || host.endsWith(".unsplash.com"));
    } catch {
      // Supabase Storage paths are not absolute URLs.
    }
    if (!isStockPhoto && !storagePath.startsWith("https://")) {
      coverUrl = client.storage.from("journal-media").getPublicUrl(storagePath).data.publicUrl;
    }
  }
  return { ...article, cover_url: coverUrl };
}

export async function getPublishedJournalArticles(limit = 24): Promise<JournalArticle[]> {
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return [];
  const { data, error } = await client
    .from("journal_articles")
    .select("id,title,slug,excerpt,body_markdown,category,cover_storage_path,cover_alt_text,author_name,is_featured,published_at")
    .eq("deployment_environment", environment)
    .eq("status", "published")
    .not("slug", "like", "sample-%")
    .not("published_at", "is", null)
    .order("is_featured", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(Math.max(1, Math.min(limit, 50)));
  if (error || !data) {
    console.error("[journal] Published articles could not be loaded", { code: error?.code });
    return [];
  }
  return data.map((article) => withCoverUrl(client, article));
}

export async function getPublishedJournalArticle(slug: string): Promise<JournalArticle | null> {
  if (isSampleArticleSlug(slug)) return null;
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return null;
  const { data, error } = await client
    .from("journal_articles")
    .select("id,title,slug,excerpt,body_markdown,category,cover_storage_path,cover_alt_text,author_name,is_featured,published_at")
    .eq("slug", slug)
    .eq("deployment_environment", environment)
    .eq("status", "published")
    .not("published_at", "is", null)
    .maybeSingle();
  if (error || !data) return null;
  return withCoverUrl(client, data);
}
