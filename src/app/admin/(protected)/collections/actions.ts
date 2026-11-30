"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

const slug = z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
function field(data: FormData, name: string) { return String(data.get(name) ?? "").trim(); }
function refresh() { revalidatePath("/admin/collections"); revalidatePath("/collections"); revalidatePath("/"); }

export async function createCollection(formData: FormData) {
  const { user } = await requireAdminPermission("collections.manage");
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    slug,
    description: z.string().trim().max(2000),
    status: z.enum(["draft", "published", "archived"])
  }).safeParse({
    name: field(formData, "name"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    status: field(formData, "status") || "draft"
  });
  if (!parsed.success) redirect("/admin/collections?error=collection");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data, error } = await admin.from("collections").insert({
    deployment_environment: environment,
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    status: parsed.data.status
  }).select("id,name,slug,status").single();
  if (error || !data) redirect("/admin/collections?error=save");
  await recordAdminAudit({ actorId: user.id, action: "collection.create", entityType: "collection", entityId: data.id, after: data });
  refresh();
  redirect("/admin/collections/" + data.id + "?created=1");
}

export async function updateCollection(formData: FormData) {
  const { user } = await requireAdminPermission("collections.manage");
  const collectionId = field(formData, "collectionId");
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    slug,
    description: z.string().trim().max(2000),
    status: z.enum(["draft", "published", "archived"])
  }).safeParse({
    name: field(formData, "name"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    status: field(formData, "status")
  });
  if (!z.string().uuid().safeParse(collectionId).success || !parsed.success) redirect("/admin/collections?error=collection");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("collections").select("*").eq("id", collectionId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/collections?error=missing");
  const { data, error } = await admin.from("collections").update({
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    status: parsed.data.status,
    updated_at: new Date().toISOString()
  }).eq("id", collectionId).eq("deployment_environment", environment).select("id,name,slug,status").single();
  if (error || !data) redirect("/admin/collections/" + collectionId + "?error=save");
  await recordAdminAudit({ actorId: user.id, action: "collection.update", entityType: "collection", entityId: collectionId, before, after: data });
  refresh();
  redirect("/admin/collections/" + collectionId + "?updated=1");
}

export async function addProductToCollection(formData: FormData) {
  const { user } = await requireAdminPermission("collections.manage");
  const collectionId = field(formData, "collectionId");
  const productId = field(formData, "productId");
  const sortOrder = z.coerce.number().int().min(0).max(100000).safeParse(field(formData, "sortOrder") || "0");
  if (!z.string().uuid().safeParse(collectionId).success || !z.string().uuid().safeParse(productId).success || !sortOrder.success) {
    redirect("/admin/collections/" + collectionId + "?error=product");
  }
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const [{ data: collection }, { data: product }] = await Promise.all([
    admin.from("collections").select("id").eq("id", collectionId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("products").select("id").eq("id", productId).eq("deployment_environment", environment).maybeSingle()
  ]);
  if (!collection || !product) redirect("/admin/collections/" + collectionId + "?error=product-environment");
  const { data, error } = await admin.from("collection_products").upsert({
    collection_id: collectionId, product_id: productId, sort_order: sortOrder.data, deployment_environment: environment
  }, { onConflict: "collection_id,product_id" }).select("collection_id,product_id,sort_order").single();
  if (error || !data) redirect("/admin/collections/" + collectionId + "?error=product-save");
  await recordAdminAudit({ actorId: user.id, action: "collection.product_add", entityType: "collection", entityId: collectionId, after: data });
  refresh();
  redirect("/admin/collections/" + collectionId + "?product-added=1");
}

export async function removeProductFromCollection(formData: FormData) {
  const { user } = await requireAdminPermission("collections.manage");
  const collectionId = field(formData, "collectionId");
  const productId = field(formData, "productId");
  if (!z.string().uuid().safeParse(collectionId).success || !z.string().uuid().safeParse(productId).success) {
    redirect("/admin/collections");
  }
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("collection_products").select("*")
    .eq("collection_id", collectionId).eq("product_id", productId).eq("deployment_environment", environment).maybeSingle();
  const { error } = await admin.from("collection_products").delete()
    .eq("collection_id", collectionId).eq("product_id", productId).eq("deployment_environment", environment);
  if (error) redirect("/admin/collections/" + collectionId + "?error=remove");
  await recordAdminAudit({ actorId: user.id, action: "collection.product_remove", entityType: "collection", entityId: collectionId, before });
  refresh();
  redirect("/admin/collections/" + collectionId + "?product-removed=1");
}
