"use server";

import { randomUUID } from "node:crypto";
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
    quantity_on_hand: parsed.data.initialStock,
    quantity_reserved: 0,
    low_stock_threshold: 0
  });
  if (stockError) {
    await admin.from("product_variants").delete().eq("id", variant.id);
    redirect("/admin/products/" + parsed.data.productId + "?error=variant-stock");
  }
  if (parsed.data.initialStock > 0) {
    const { error: movementError } = await admin.from("inventory_movements").insert({
      variant_id: variant.id,
      movement_type: "opening_stock",
      quantity_delta: parsed.data.initialStock,
      reason: "Opening stock when the variant was created",
      actor_id: user.id
    });
    if (movementError) redirect("/admin/products/" + parsed.data.productId + "?error=variant-stock");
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

export async function uploadProductMedia(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const file = formData.get("file");
  const altText = field(formData, "altText");
  if (!uuidSchema.safeParse(productId).success || !(file instanceof File)) redirect("/admin/products?error=media");
  const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
  if (!allowed.has(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024) redirect("/admin/products/" + productId + "?error=media-type");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id,title").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const storagePath = productId + "/" + randomUUID() + "." + extension;
  const { error: uploadError } = await admin.storage.from("product-media").upload(storagePath, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type, upsert: false
  });
  if (uploadError) redirect("/admin/products/" + productId + "?error=upload");
  const { data: media, error } = await admin.from("product_media").insert({
    product_id: productId,
    storage_path: storagePath,
    alt_text: altText || product.title,
    sort_order: 0,
    media_role: "gallery"
  }).select("id,storage_path").single();
  if (error || !media) {
    await admin.storage.from("product-media").remove([storagePath]);
    redirect("/admin/products/" + productId + "?error=media-save");
  }
  await recordAdminAudit({ actorId: user.id, action: "product_media.upload", entityType: "product_media", entityId: media.id, after: { product_id: productId, storage_path: storagePath } });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-added=1");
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
