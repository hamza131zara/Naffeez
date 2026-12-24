"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { importPublicMediaUrl } from "@/lib/media/import";

const slugSchema = z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
function field(data: FormData, name: string) { return String(data.get(name) ?? "").trim(); }
function refresh(slug?: string) {
  revalidatePath("/admin/journal");
  revalidatePath("/journal");
  revalidatePath("/");
  if (slug) revalidatePath("/journal/" + slug);
}

export async function createJournalArticle(formData: FormData) {
  const { user } = await requireAdminPermission("journal.manage");
  const parsed = z.object({
    title: z.string().trim().min(3).max(160),
    slug: slugSchema,
    excerpt: z.string().trim().max(360),
    body: z.string().max(60000),
    category: z.enum(["style", "fabric", "care", "news"]),
    author: z.string().trim().min(2).max(100),
    status: z.enum(["draft", "published", "archived"]),
    featured: z.boolean()
  }).safeParse({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    excerpt: field(formData, "excerpt"),
    body: String(formData.get("body_markdown") ?? ""),
    category: field(formData, "category") || "style",
    author: field(formData, "author_name") || "Naffeez Editorial",
    status: field(formData, "status") || "draft",
    featured: field(formData, "is_featured") === "on"
  });
  if (!parsed.success) redirect("/admin/journal?error=article");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data, error } = await admin.from("journal_articles").insert({
    deployment_environment: environment,
    title: parsed.data.title,
    slug: parsed.data.slug,
    excerpt: parsed.data.excerpt || null,
    body_markdown: parsed.data.body,
    category: parsed.data.category,
    author_name: parsed.data.author,
    status: parsed.data.status,
    is_featured: parsed.data.featured,
    published_at: parsed.data.status === "published" ? new Date().toISOString() : null,
    created_by: user.id,
    updated_by: user.id
  }).select("id,title,slug,status").single();
  if (error || !data) redirect("/admin/journal?error=save");
  await recordAdminAudit({ actorId: user.id, action: "journal_article.create", entityType: "journal_article", entityId: data.id, after: data });
  refresh(data.slug);
  redirect("/admin/journal/" + data.id + "?created=1");
}

export async function updateJournalArticle(formData: FormData) {
  const { user } = await requireAdminPermission("journal.manage");
  const articleId = field(formData, "articleId");
  if (!z.string().uuid().safeParse(articleId).success) redirect("/admin/journal");
  const parsed = z.object({
    title: z.string().trim().min(3).max(160),
    slug: slugSchema,
    excerpt: z.string().trim().max(360),
    body: z.string().max(60000),
    category: z.enum(["style", "fabric", "care", "news"]),
    author: z.string().trim().min(2).max(100),
    status: z.enum(["draft", "published", "archived"]),
    featured: z.boolean()
  }).safeParse({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    excerpt: field(formData, "excerpt"),
    body: String(formData.get("body_markdown") ?? ""),
    category: field(formData, "category") || "style",
    author: field(formData, "author_name") || "Naffeez Editorial",
    status: field(formData, "status"),
    featured: field(formData, "is_featured") === "on"
  });
  if (!parsed.success) redirect("/admin/journal/" + articleId + "?error=article");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("journal_articles").select("*").eq("id", articleId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/journal?error=missing");
  const now = new Date().toISOString();
  const { data, error } = await admin.from("journal_articles").update({
    title: parsed.data.title,
    slug: parsed.data.slug,
    excerpt: parsed.data.excerpt || null,
    body_markdown: parsed.data.body,
    category: parsed.data.category,
    author_name: parsed.data.author,
    status: parsed.data.status,
    is_featured: parsed.data.featured,
    published_at: parsed.data.status === "published" ? (before.published_at || now) : null,
    updated_by: user.id,
    updated_at: now
  }).eq("id", articleId).eq("deployment_environment", environment).select("id,title,slug,status").single();
  if (error || !data) redirect("/admin/journal/" + articleId + "?error=save");
  await recordAdminAudit({ actorId: user.id, action: "journal_article.update", entityType: "journal_article", entityId: articleId, before, after: data });
  refresh(before.slug);
  refresh(data.slug);
  redirect("/admin/journal/" + articleId + "?updated=1");
}

export async function uploadJournalCover(formData: FormData) {
  const { user } = await requireAdminPermission("journal.manage");
  const articleId = field(formData, "articleId");
  const altText = field(formData, "cover_alt_text");
  const file = formData.get("file");
  if (!z.string().uuid().safeParse(articleId).success || !(file instanceof File)) redirect("/admin/journal?error=cover");
  const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
  if (!allowed.has(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024) redirect("/admin/journal/" + articleId + "?error=cover-type");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: article } = await admin.from("journal_articles").select("id,slug,cover_storage_path").eq("id", articleId).eq("deployment_environment", environment).maybeSingle();
  if (!article) redirect("/admin/journal?error=missing");
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = articleId + "/" + randomUUID() + "." + extension;
  const { error: uploadError } = await admin.storage.from("journal-media").upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type, upsert: false
  });
  if (uploadError) redirect("/admin/journal/" + articleId + "?error=upload");
  const { data, error } = await admin.from("journal_articles").update({
    cover_storage_path: path,
    cover_alt_text: altText || "Naffeez Journal cover",
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }).eq("id", articleId).eq("deployment_environment", environment).select("id,cover_storage_path,cover_alt_text").single();
  if (error || !data) {
    await admin.storage.from("journal-media").remove([path]);
    redirect("/admin/journal/" + articleId + "?error=cover-save");
  }
  if (article.cover_storage_path && !article.cover_storage_path.startsWith("https://")) await admin.storage.from("journal-media").remove([article.cover_storage_path]);
  await recordAdminAudit({ actorId: user.id, action: "journal_article.cover_upload", entityType: "journal_article", entityId: articleId, after: data });
  refresh(article.slug);
  redirect("/admin/journal/" + articleId + "?cover-updated=1");
}

export async function importJournalCoverFromUrl(formData: FormData) {
  const { user } = await requireAdminPermission("journal.manage");
  const articleId = field(formData, "articleId");
  const altText = field(formData, "cover_alt_text") || "Naffeez Journal cover";
  const rawUrl = field(formData, "cover_url");
  if (!z.string().uuid().safeParse(articleId).success || !rawUrl) {
    redirect("/admin/journal/" + articleId + "?error=cover-link");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: article } = await admin.from("journal_articles")
    .select("id,slug,cover_storage_path")
    .eq("id", articleId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!article) redirect("/admin/journal?error=missing");

  let media;
  try {
    media = await importPublicMediaUrl(rawUrl, "image");
  } catch (error) {
    const raw = error instanceof Error ? error.message : "The image could not be imported.";
    const reason = raw.replace(/https?:\/\/\S+/gi, "the supplied image link").replace(/[\r\n]+/g, " ").trim().slice(0, 220);
    redirect("/admin/journal/" + articleId + "?error=cover-import&mediaReason=" + encodeURIComponent(reason));
  }

  const storagePath = articleId + "/" + randomUUID() + "." + media.extension;
  const { error: uploadError } = await admin.storage.from("journal-media").upload(storagePath, media.bytes, {
    contentType: media.mimeType,
    upsert: false,
    cacheControl: "31536000"
  });
  if (uploadError) redirect("/admin/journal/" + articleId + "?error=cover-upload");

  const { data, error } = await admin.from("journal_articles").update({
    cover_storage_path: storagePath,
    cover_alt_text: altText,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }).eq("id", articleId).eq("deployment_environment", environment)
    .select("id,cover_storage_path,cover_alt_text").single();

  if (error || !data) {
    await admin.storage.from("journal-media").remove([storagePath]);
    redirect("/admin/journal/" + articleId + "?error=cover-save");
  }
  if (article.cover_storage_path && !article.cover_storage_path.startsWith("https://")) {
    await admin.storage.from("journal-media").remove([article.cover_storage_path]);
  }
  await recordAdminAudit({
    actorId: user.id,
    action: "journal_article.cover_import",
    entityType: "journal_article",
    entityId: articleId,
    after: data
  });
  refresh(article.slug);
  redirect("/admin/journal/" + articleId + "?cover-updated=1");
}

export async function deleteJournalArticle(formData: FormData) {
  const { user } = await requireAdminPermission("journal.manage");
  const articleId = field(formData, "articleId");
  if (!z.string().uuid().safeParse(articleId).success) redirect("/admin/journal");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("journal_articles").select("*").eq("id", articleId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/journal?error=missing");
  if (before.cover_storage_path && !before.cover_storage_path.startsWith("https://")) await admin.storage.from("journal-media").remove([before.cover_storage_path]);
  const { error } = await admin.from("journal_articles").delete().eq("id", articleId).eq("deployment_environment", environment);
  if (error) redirect("/admin/journal/" + articleId + "?error=delete");
  await recordAdminAudit({ actorId: user.id, action: "journal_article.delete", entityType: "journal_article", entityId: articleId, before });
  refresh(before.slug);
  redirect("/admin/journal?deleted=1");
}
