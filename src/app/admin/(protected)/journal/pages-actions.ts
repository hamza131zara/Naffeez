"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

const pageSlug = z.enum(["about", "shipping-returns", "faqs", "size-guide", "privacy", "terms"]);
const pageSchema = z.object({
  slug: pageSlug,
  title: z.string().trim().min(3).max(160),
  metaDescription: z.string().trim().max(360),
  body: z.string().trim().min(10).max(40000),
  status: z.enum(["draft", "published", "archived"])
});
function field(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}
function revalidateStorePage(slug: string) {
  revalidatePath("/admin/journal");
  revalidatePath("/" + slug);
}

export async function createStorePage(formData: FormData) {
  const { user } = await requireAdminPermission("pages.manage");
  const parsed = pageSchema.safeParse({
    slug: field(formData, "slug"),
    title: field(formData, "title"),
    metaDescription: field(formData, "meta_description"),
    body: String(formData.get("body_markdown") ?? ""),
    status: field(formData, "status") || "draft"
  });
  if (!parsed.success) redirect("/admin/journal?error=page");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin.from("store_pages")
    .select("id")
    .eq("slug", parsed.data.slug)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (existing) redirect("/admin/journal?error=page-exists");

  const now = new Date().toISOString();
  const { data, error } = await admin.from("store_pages").insert({
    deployment_environment: environment,
    slug: parsed.data.slug,
    title: parsed.data.title,
    meta_description: parsed.data.metaDescription || null,
    body_markdown: parsed.data.body,
    status: parsed.data.status,
    published_at: parsed.data.status === "published" ? now : null,
    created_by: user.id,
    updated_by: user.id
  }).select("id,slug,title,status").single();
  if (error || !data) redirect("/admin/journal?error=page-save");

  await recordAdminAudit({
    actorId: user.id,
    action: "store_page.create",
    entityType: "store_page",
    entityId: data.id,
    after: data
  });
  revalidateStorePage(data.slug);
  redirect("/admin/journal/pages/" + data.id + "?created=1");
}

export async function updateStorePage(formData: FormData) {
  const { user } = await requireAdminPermission("pages.manage");
  const pageId = field(formData, "pageId");
  if (!z.string().uuid().safeParse(pageId).success) redirect("/admin/journal");
  const parsed = pageSchema.safeParse({
    slug: field(formData, "slug"),
    title: field(formData, "title"),
    metaDescription: field(formData, "meta_description"),
    body: String(formData.get("body_markdown") ?? ""),
    status: field(formData, "status")
  });
  if (!parsed.success) redirect("/admin/journal/pages/" + pageId + "?error=page");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: before } = await admin.from("store_pages").select("*")
    .eq("id", pageId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!before) redirect("/admin/journal?error=page-missing");

  const now = new Date().toISOString();
  const { data, error } = await admin.from("store_pages").update({
    slug: parsed.data.slug,
    title: parsed.data.title,
    meta_description: parsed.data.metaDescription || null,
    body_markdown: parsed.data.body,
    status: parsed.data.status,
    published_at: parsed.data.status === "published" ? (before.published_at || now) : null,
    updated_by: user.id,
    updated_at: now
  }).eq("id", pageId).eq("deployment_environment", environment)
    .select("id,slug,title,status").single();
  if (error || !data) redirect("/admin/journal/pages/" + pageId + "?error=page-save");

  await recordAdminAudit({
    actorId: user.id,
    action: "store_page.update",
    entityType: "store_page",
    entityId: pageId,
    before,
    after: data
  });
  revalidateStorePage(before.slug);
  revalidateStorePage(data.slug);
  redirect("/admin/journal/pages/" + pageId + "?updated=1");
}
