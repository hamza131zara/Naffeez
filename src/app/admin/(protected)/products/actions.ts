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
import { detectMediaFile, importPublicMediaUrl, type ImportedMedia } from "@/lib/media/import";
import { normalizeHomepageBlocks, type HomepageBlockRecord } from "@/lib/storefront/homepage-experience";
import { isSingleVariantSizeLabel } from "@/lib/cart/cart-helpers.mjs";
import type { Json } from "@/lib/supabase/database.types";
import { isPostgresUuid } from "@/lib/validation/postgres-uuid.mjs";

const slugSchema = z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
// PostgreSQL's uuid column accepts any 128-bit UUID layout. Do not apply RFC
// version/variant restrictions to existing database IDs, which may predate them.
const postgresUuidSchema = z.string().refine(isPostgresUuid, "Enter a valid product identifier.");
const productSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: slugSchema,
  description: z.string().trim().max(12000),
  price: z.coerce.number().finite().min(0).max(10000000),
  compareAtPrice: z.string().trim().max(16).refine((value) => value === "" || /^\d+(?:\.\d{1,2})?$/.test(value)),
  categoryId: postgresUuidSchema,
  productType: z.enum(["stuff", "styles", "variant"]),
  sizeGuideSlug: z.string().trim().max(120),
  material: z.string().trim().max(120),
  fit: z.string().trim().max(120),
  season: z.string().trim().max(120),
  audience: z.enum(["men", "unisex", "women", "kids", "all"]),
  status: z.enum(["draft", "published", "archived"])
});
const variantSchema = z.object({
  productId: postgresUuidSchema,
  sku: z.string().trim().max(80),
  sizeLabel: z.string().trim().min(1).max(40).refine(isSingleVariantSizeLabel, "Enter one size per variant. Do not combine sizes with commas."),
  colorName: z.string().trim().max(80),
  colorCode: z.string().trim().max(16).regex(/^$|^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
  priceOverride: z.string().trim(),
  initialStock: z.coerce.number().int().min(0).max(1000000)
});
const uuidSchema = postgresUuidSchema;

function field(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}

function productDisplaySettingsFromForm(formData: FormData) {
  return {
    showDescription: field(formData, "showDescription") === "on",
    showFit: field(formData, "showFit") === "on",
    showFabric: field(formData, "showFabric") === "on",
    showSeason: field(formData, "showSeason") === "on",
    showSizeGuide: field(formData, "showSizeGuide") === "on",
    showDeliveryReturns: field(formData, "showDeliveryReturns") === "on"
  };
}

async function saveProductDisplaySettings(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  environment: string,
  productId: string,
  userId: string,
  settings: ReturnType<typeof productDisplaySettingsFromForm>
) {
  return admin.from("storefront_content").upsert({
    key: "product_display_settings:" + productId,
    deployment_environment: environment,
    value_json: settings as Json,
    is_published: true,
    updated_by: userId,
    updated_at: new Date().toISOString()
  }, { onConflict: "key,deployment_environment" });
}

async function productPublicationReadiness(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  environment: string,
  productId: string
): Promise<{ hasActiveVariant: boolean; hasProductPhoto: boolean }> {
  const [{ data: variants }, { data: photos }] = await Promise.all([
    admin.from("product_variants").select("id")
      .eq("product_id", productId).eq("deployment_environment", environment).eq("is_active", true).limit(1),
    admin.from("product_media").select("id")
      .eq("product_id", productId).eq("media_type", "image").neq("media_role", "zoom").limit(1)
  ]);
  return {
    hasActiveVariant: Boolean(variants?.length),
    hasProductPhoto: Boolean(photos?.length)
  };
}

function safeMediaError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "The media file could not be imported.";
  return raw.replaceAll("\n", " ").replaceAll("\r", " ").trim().slice(0, 220);
}

function productValidationFields(error: z.ZodError): string {
  const fields = Array.from(new Set(error.issues.map((issue) => String(issue.path[0] || "fields"))));
  return fields.filter((name) => /^[A-Za-z][A-Za-z0-9]*$/.test(name)).join(",");
}

async function hasEnabledSizeGuide(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  environment: string,
  slug: string
): Promise<boolean> {
  if (!slug) return true;
  const { data } = await admin.from("storefront_content")
    .select("value_json")
    .eq("key", "category_size_guides")
    .eq("deployment_environment", environment)
    .maybeSingle();
  const value = data?.value_json;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const guides = (value as Record<string, unknown>).guides;
  if (!guides || typeof guides !== "object" || Array.isArray(guides)) return false;
  const guide = (guides as Record<string, unknown>)[slug];
  return Boolean(guide && typeof guide === "object" && !Array.isArray(guide)
    && (guide as Record<string, unknown>).enabled === true);
}

function revalidateCatalog() {
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/all");
  revalidatePath("/admin/products/new");
  revalidatePath("/admin/products/categories");
  revalidatePath("/admin/inventory");
  revalidatePath("/shop");
  revalidatePath("/");
}

export async function updateProductHomepagePlacements(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  if (!uuidSchema.safeParse(productId).success) redirect("/admin/products?error=product");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const [{ data: product }, { data: currentContent }] = await Promise.all([
    admin.from("products").select("id,slug,status").eq("id", productId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("storefront_content").select("value_json,is_published").eq("key", "homepage_experience").eq("deployment_environment", environment).maybeSingle()
  ]);
  if (!product) redirect("/admin/products?error=missing");

  const requested = {
    selectedPieces: field(formData, "selectedPiecesPosition"),
    spotlights: field(formData, "spotlightsPosition"),
    productStudio: field(formData, "productStudioEnabled") === "on",
    editorialLeft: field(formData, "editorialLeftEnabled") === "on",
    editorialRight: field(formData, "editorialRightEnabled") === "on"
  };
  const hasPlacement = Boolean(
    requested.selectedPieces || requested.spotlights ||
    requested.productStudio || requested.editorialLeft || requested.editorialRight
  );
  if (product.status !== "published" && hasPlacement) {
    redirect("/admin/products/" + productId + "?placement-error=publish-first");
  }

  const beforeValue = currentContent?.value_json && typeof currentContent.value_json === "object"
    && !Array.isArray(currentContent.value_json)
    ? currentContent.value_json as Record<string, unknown>
    : {};
  const blocks = normalizeHomepageBlocks(beforeValue);
  const nextBlocks: HomepageBlockRecord = { ...blocks };

  const updateOrderedSlot = (blockId: "selectedPieces" | "spotlights", rawPosition: string, capacity: number) => {
    const current = Array.from({ length: capacity }, (_, index) => blocks[blockId].productSlugs[index] || "");
    const position = rawPosition ? Number(rawPosition) : 0;
    if (!Number.isInteger(position) || position < 0 || position > capacity) return false;
    const occupant = position > 0 ? current[position - 1] : "";
    if (occupant && occupant !== product.slug) return false;
    const updated = current.map((slug) => slug === product.slug ? "" : slug);
    if (position > 0) updated[position - 1] = product.slug;
    nextBlocks[blockId] = { ...blocks[blockId], productSlugs: updated };
    return true;
  };

  if (!updateOrderedSlot("selectedPieces", requested.selectedPieces, 8)
    || !updateOrderedSlot("spotlights", requested.spotlights, 3)) {
    redirect("/admin/products/" + productId + "?placement-error=occupied");
  }

  const updateSingle = (blockId: "productStudio" | "editorialLeft" | "editorialRight", enabled: boolean) => {
    const current = blocks[blockId].productSlug;
    if (enabled && current && current !== product.slug) return false;
    nextBlocks[blockId] = {
      ...blocks[blockId],
      productSlug: enabled ? product.slug : current === product.slug ? "" : current
    };
    return true;
  };

  if (!updateSingle("productStudio", requested.productStudio)
    || !updateSingle("editorialLeft", requested.editorialLeft)
    || !updateSingle("editorialRight", requested.editorialRight)) {
    redirect("/admin/products/" + productId + "?placement-error=occupied");
  }

  const nextValue = { ...beforeValue, blocks: nextBlocks };
  const { error } = await admin.from("storefront_content").upsert({
    key: "homepage_experience",
    deployment_environment: environment,
    value_json: nextValue,
    is_published: currentContent?.is_published ?? true,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }, { onConflict: "key,deployment_environment" });
  if (error) redirect("/admin/products/" + productId + "?placement-error=save");

  await recordAdminAudit({
    actorId: user.id,
    action: "product.homepage_placements.update",
    entityType: "product",
    entityId: productId,
    before: beforeValue,
    after: nextValue
  });
  revalidatePath("/");
  revalidatePath("/admin/store-settings");
  revalidatePath("/admin/products/" + productId);
  redirect("/admin/products/" + productId + "?placements-updated=1");
}


async function isAllowedCatalogueSubcategory(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  environment: string,
  categoryId: string,
  requireActive = true
): Promise<boolean> {
  const { data: category } = await admin.from("categories")
    .select("id,parent_id,is_active")
    .eq("id", categoryId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!category || !category.parent_id || (requireActive && !category.is_active)) return false;
  const { data: parent } = await admin.from("categories")
    .select("id,slug,parent_id,is_active")
    .eq("id", category.parent_id)
    .eq("deployment_environment", environment)
    .maybeSingle();
  return Boolean(parent && !parent.parent_id && parent.is_active && ["tops", "bottoms"].includes(parent.slug));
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
    productType: field(formData, "productType") || "styles",
    sizeGuideSlug: field(formData, "sizeGuideSlug"),
    material: field(formData, "material"),
    fit: field(formData, "fit"),
    season: field(formData, "season"),
    audience: field(formData, "audience") || "men",
    status: "draft"
  });
  if (!parsed.success) redirect("/admin/products/new?error=product&fields=" + encodeURIComponent(productValidationFields(parsed.error)));
  const compareAtMinor = parsed.data.compareAtPrice ? Math.round(Number(parsed.data.compareAtPrice) * 100) : null;
  if (compareAtMinor !== null && compareAtMinor <= Math.round(parsed.data.price * 100)) redirect("/admin/products/new?error=compare-price");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  if (!(await isAllowedCatalogueSubcategory(admin, environment, parsed.data.categoryId, true))) {
    redirect("/admin/products/new?error=category-environment");
  }
  if (!(await hasEnabledSizeGuide(admin, environment, parsed.data.sizeGuideSlug))) {
    redirect("/admin/products/new?error=size-guide");
  }
  const { data, error } = await admin.from("products").insert({
    deployment_environment: environment,
    title: parsed.data.title,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    base_price_minor: Math.round(parsed.data.price * 100),
    compare_at_price_minor: compareAtMinor,
    category_id: parsed.data.categoryId || null,
    product_type: parsed.data.productType,
    size_guide_slug: parsed.data.sizeGuideSlug || null,
    material: parsed.data.material || null,
    fit: parsed.data.fit || null,
    season: parsed.data.season || null,
    audience: parsed.data.audience,
    status: "draft",
    published_at: null
  }).select("id,title,slug,status,base_price_minor").single();

  if (error || !data) redirect("/admin/products/new?error=save");
  const { error: displaySettingsError } = await saveProductDisplaySettings(admin, environment, data.id, user.id, productDisplaySettingsFromForm(formData));
  if (displaySettingsError) redirect("/admin/products/" + data.id + "?created=1&error=display-settings");
  revalidatePath("/admin/products/" + data.id);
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
  if (!uuidSchema.safeParse(productId).success) redirect("/admin/products/all?error=product-id");
  const parsed = productSchema.safeParse({
    title: field(formData, "title"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    price: field(formData, "price"),
    compareAtPrice: field(formData, "compareAtPrice"),
    categoryId: field(formData, "categoryId"),
    productType: field(formData, "productType") || "styles",
    sizeGuideSlug: field(formData, "sizeGuideSlug"),
    material: field(formData, "material"),
    fit: field(formData, "fit"),
    season: field(formData, "season"),
    audience: field(formData, "audience") || "men",
    status: field(formData, "status")
  });
  if (!parsed.success) redirect("/admin/products/" + productId + "?error=product&fields=" + encodeURIComponent(productValidationFields(parsed.error)));
  const compareAtMinor = parsed.data.compareAtPrice ? Math.round(Number(parsed.data.compareAtPrice) * 100) : null;
  if (compareAtMinor !== null && compareAtMinor <= Math.round(parsed.data.price * 100)) redirect("/admin/products/" + productId + "?error=compare-price");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("products").select("*").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/products/" + productId + "?error=missing");
  if (!(await isAllowedCatalogueSubcategory(
    admin, environment, parsed.data.categoryId, parsed.data.status === "published" || parsed.data.categoryId !== before.category_id
  ))) {
    redirect("/admin/products/" + productId + "?error=category-environment");
  }
  if (!(await hasEnabledSizeGuide(admin, environment, parsed.data.sizeGuideSlug))
    && parsed.data.sizeGuideSlug !== before.size_guide_slug) {
    redirect("/admin/products/" + productId + "?error=size-guide");
  }
  if (parsed.data.status === "published") {
    const readiness = await productPublicationReadiness(admin, environment, productId);
    if (!readiness.hasActiveVariant || !readiness.hasProductPhoto) {
      redirect("/admin/products/" + productId + "?error=readiness");
    }
  }

  const now = new Date().toISOString();
  const { data, error } = await admin.from("products").update({
    title: parsed.data.title,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    base_price_minor: Math.round(parsed.data.price * 100),
    compare_at_price_minor: compareAtMinor,
    category_id: parsed.data.categoryId || null,
    product_type: parsed.data.productType,
    size_guide_slug: parsed.data.sizeGuideSlug || null,
    material: parsed.data.material || null,
    fit: parsed.data.fit || null,
    season: parsed.data.season || null,
    audience: parsed.data.audience,
    status: parsed.data.status,
    published_at: parsed.data.status === "published" ? (before.published_at || now) : null,
    updated_at: now
  }).eq("id", productId).eq("deployment_environment", environment).select("id,title,slug,status,base_price_minor").single();

  if (error || !data) redirect("/admin/products/" + productId + "?error=save");
  const { error: displaySettingsError } = await saveProductDisplaySettings(
    admin, environment, productId, user.id, productDisplaySettingsFromForm(formData)
  );
  if (displaySettingsError) redirect("/admin/products/" + productId + "?error=display-settings");
  revalidatePath("/admin/products/" + productId);
  revalidatePath("/products/" + before.slug);
  revalidatePath("/products/" + data.slug);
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
    .select("storage_path,zoom_storage_path,poster_storage_path").eq("product_id", productId);
  const paths = (media || []).flatMap((item) => [item.storage_path, item.zoom_storage_path, item.poster_storage_path].filter((path): path is string => Boolean(path) && !path.startsWith("https://")));
  if (paths.length) await admin.storage.from("product-media").remove(paths);

  const { error } = await admin.from("products").delete().eq("id", productId).eq("deployment_environment", environment);
  if (error) redirect("/admin/products/" + productId + "?error=delete");
  await recordAdminAudit({ actorId: user.id, action: "product.delete", entityType: "product", entityId: productId, before });
  revalidateCatalog();
  redirect("/admin/products/all?deleted=1");
}

export async function createCategory(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    slug: slugSchema,
    description: z.string().trim().max(600),
    sortOrder: z.coerce.number().int().min(0).max(10000),
    parentId: postgresUuidSchema
  });
  const parsed = schema.safeParse({
    name: field(formData, "name"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    sortOrder: field(formData, "sortOrder") || "0",
    parentId: field(formData, "parentId")
  });
  if (!parsed.success) redirect("/admin/products/categories?error=category");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: parent } = await admin.from("categories").select("id,slug,parent_id,is_active")
    .eq("id", parsed.data.parentId).eq("deployment_environment", environment).maybeSingle();
  if (!parent || parent.parent_id || !parent.is_active || !["tops", "bottoms"].includes(parent.slug)) {
    redirect("/admin/products/categories?error=category-parent");
  }
  const { data, error } = await admin.from("categories").insert({
    deployment_environment: environment,
    parent_id: parsed.data.parentId,
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    sort_order: parsed.data.sortOrder,
    is_active: true
  }).select("id,name,slug").single();
  if (error || !data) redirect("/admin/products/categories?error=category-save");
  await recordAdminAudit({ actorId: user.id, action: "category.create", entityType: "category", entityId: data.id, after: data });
  revalidateCatalog();
  redirect("/admin/products/categories?category-created=1");
}

export async function updateCategory(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const parsed = z.object({
    categoryId: postgresUuidSchema,
    name: z.string().trim().min(2).max(80),
    slug: slugSchema,
    description: z.string().trim().max(600),
    sortOrder: z.coerce.number().int().min(0).max(10000)
  }).safeParse({
    categoryId: field(formData, "categoryId"),
    name: field(formData, "name"),
    slug: field(formData, "slug"),
    description: field(formData, "description"),
    sortOrder: field(formData, "sortOrder") || "0"
  });
  if (!parsed.success) redirect("/admin/products/categories?error=category");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("categories").select("*")
    .eq("id", parsed.data.categoryId).eq("deployment_environment", environment).maybeSingle();
  if (!before || !before.parent_id) redirect("/admin/products/categories?error=category-root&category-updated=" + encodeURIComponent(parsed.data.categoryId));
  const { data: parent } = await admin.from("categories").select("id,slug,parent_id,is_active")
    .eq("id", before.parent_id).eq("deployment_environment", environment).maybeSingle();
  if (!parent || parent.parent_id || !["tops", "bottoms"].includes(parent.slug)) {
    redirect("/admin/products/categories?error=category-parent&category-updated=" + encodeURIComponent(parsed.data.categoryId));
  }
  const { data, error } = await admin.from("categories").update({
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description || null,
    sort_order: parsed.data.sortOrder,
    updated_at: new Date().toISOString()
  }).eq("id", parsed.data.categoryId).eq("deployment_environment", environment)
    .select("id,name,slug,description,sort_order,is_active").single();
  if (error || !data) redirect("/admin/products/categories?error=category-update&category-updated=" + encodeURIComponent(parsed.data.categoryId));
  await recordAdminAudit({ actorId: user.id, action: "category.update", entityType: "category", entityId: data.id, before, after: data });
  revalidateCatalog();
  redirect("/admin/products/categories?category-updated=" + encodeURIComponent(parsed.data.categoryId));
}

export async function setCategoryActive(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const id = field(formData, "categoryId");
  if (!uuidSchema.safeParse(id).success) redirect("/admin/products/categories?error=category");
  const active = field(formData, "active") === "true";
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("categories").select("*").eq("id", id).eq("deployment_environment", environment).maybeSingle();
  if (!before || !before.parent_id) redirect("/admin/products/categories?error=category-root&category-active-updated=" + encodeURIComponent(id));
  const { data, error } = await admin.from("categories").update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", id).eq("deployment_environment", environment).select("id,name,is_active").single();
  if (error || !data) redirect("/admin/products/categories?error=category-save&category-active-updated=" + encodeURIComponent(id));
  await recordAdminAudit({ actorId: user.id, action: "category.visibility", entityType: "category", entityId: id, before, after: data });
  revalidateCatalog();
  redirect("/admin/products/categories?category-active-updated=" + encodeURIComponent(id));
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
  if (!isSingleVariantSizeLabel(field(formData, "sizeLabel"))) {
    redirect("/admin/products/" + field(formData, "productId") + "?error=variant-size");
  }
  if (!parsed.success) redirect("/admin/products/" + field(formData, "productId") + "?error=variant");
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

export async function createProductSizeMatrix(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const sourceVariantId = field(formData, "sourceVariantId");
  const colorName = field(formData, "colorName");
  const colorCode = field(formData, "colorCode");
  const skuPrefix = field(formData, "skuPrefix");
  const rawPriceOverride = field(formData, "priceOverride");

  if (!uuidSchema.safeParse(productId).success ||
      (sourceVariantId && !uuidSchema.safeParse(sourceVariantId).success)) {
    redirect("/admin/products?error=variant");
  }

  let rawSizes: unknown;
  try {
    rawSizes = JSON.parse(field(formData, "sizes_json"));
  } catch {
    redirect("/admin/products/" + productId + "?error=size-matrix");
  }

  const sizeMatrixSchema = z.array(z.object({
    size_label: z.string().trim().min(1).max(40).refine(
      isSingleVariantSizeLabel,
      "Enter one size per row."
    ),
    quantity: z.number().int().min(0).max(1000000)
  })).min(1).max(20);
  const parsedSizes = sizeMatrixSchema.safeParse(rawSizes);
  if (!parsedSizes.success || !colorName.trim() || colorName.length > 80 ||
      (colorCode && !/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(colorCode)) ||
      skuPrefix.length > 20) {
    redirect("/admin/products/" + productId + "?error=size-matrix");
  }

  if (new Set(parsedSizes.data.map((item) => item.size_label.toLowerCase())).size !== parsedSizes.data.length) {
    redirect("/admin/products/" + productId + "?error=size-matrix-duplicate");
  }

  let priceOverrideMinor: number | null = null;
  if (rawPriceOverride) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(rawPriceOverride)) {
      redirect("/admin/products/" + productId + "?error=size-matrix");
    }
    const price = Number(rawPriceOverride);
    if (!Number.isFinite(price) || price < 0 || price > 10000000) {
      redirect("/admin/products/" + productId + "?error=size-matrix");
    }
    priceOverrideMinor = Math.round(price * 100);
  }

  const needsInventoryPermission = Boolean(
    sourceVariantId || parsedSizes.data.some((item) => item.quantity > 0)
  );
  if (needsInventoryPermission) await requireAdminPermission("inventory.manage");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("admin_create_product_size_matrix", {
    p_actor_id: user.id,
    p_environment: environment,
    p_product_id: productId,
    p_color_name: colorName,
    p_color_code: colorCode || null,
    p_sku_prefix: skuPrefix || null,
    p_price_override_minor: priceOverrideMinor,
    p_items: parsedSizes.data as Json,
    p_source_variant_id: sourceVariantId || null
  });

  if (error) {
    const message = String(error.message || "Check the selected sizes, quantities and stock source.")
      .replaceAll("\\n", " ").replaceAll("\\r", " ").slice(0, 180);
    if (/A variant already exists for size/i.test(message)) {
      redirect("/admin/products/" + productId + "?error=variant-exists&matrixReason=" + encodeURIComponent(message));
    }
    const reason = encodeURIComponent(message);
    redirect("/admin/products/" + productId + "?error=size-matrix&matrixReason=" + reason);
  }

  revalidateCatalog();
  redirect("/admin/products/" + productId + "?size-matrix-created=1");
}

export async function updateProductVariant(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const variantId = field(formData, "variantId");
  const productId = field(formData, "productId");
  if (!uuidSchema.safeParse(variantId).success || !uuidSchema.safeParse(productId).success) redirect("/admin/products");
  const schema = z.object({
    sku: z.string().trim().max(80),
    sizeLabel: z.string().trim().min(1).max(40).refine(isSingleVariantSizeLabel, "Enter one size per variant. Do not combine sizes with commas."),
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
  if (!isSingleVariantSizeLabel(field(formData, "sizeLabel"))) {
    redirect("/admin/products/" + productId + "?error=variant-size");
  }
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

type ProductMediaPayload = ImportedMedia;

const MEDIA_BATCH_LIMIT_BYTES = 40 * 1024 * 1024;
const MEDIA_BATCH_LIMIT = 10;
const MEDIA_IMAGE_LIMIT_BYTES = 8 * 1024 * 1024;
const MEDIA_VIDEO_LIMIT_BYTES = 25 * 1024 * 1024;

async function persistProductMediaBatch(args: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  productId: string;
  productTitle: string;
  altText: string;
  actorId: string;
  variantId: string | null;
  images: ProductMediaPayload[];
}) {
  const { admin, productId, productTitle, altText, actorId, variantId, images } = args;
  const { data: lastMedia } = await admin.from("product_media")
    .select("sort_order")
    .eq("product_id", productId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  let nextOrder = (lastMedia?.sort_order ?? -1) + 1;
  const paths: string[] = [];
  const rows: Array<{ product_id: string; variant_id: string | null; storage_path: string; alt_text: string; sort_order: number; media_role: string; media_type: string; source_provider: string; poster_storage_path: null }> = [];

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
      variant_id: variantId,
      storage_path: storagePath,
      alt_text: altText || productTitle,
      sort_order: nextOrder++,
      media_role: "gallery",
      media_type: image.mediaType,
      source_provider: image.sourceProvider,
      poster_storage_path: null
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
  const variantId = field(formData, "variantId");
  const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (!uuidSchema.safeParse(productId).success || files.length < 1 || files.length > MEDIA_BATCH_LIMIT) {
    redirect("/admin/products/" + productId + "?error=media");
  }

  let totalBytes = 0;
  const images: ProductMediaPayload[] = [];
  for (const file of files) {
    totalBytes += file.size;
    if (totalBytes > MEDIA_BATCH_LIMIT_BYTES) redirect("/admin/products/" + productId + "?error=media-size");
    const bytes = Buffer.from(await file.arrayBuffer());
    const detected = detectMediaFile(bytes);
    if (!detected) redirect("/admin/products/" + productId + "?error=media-type");
    const limit = detected.mediaType === "video" ? MEDIA_VIDEO_LIMIT_BYTES : MEDIA_IMAGE_LIMIT_BYTES;
    if (bytes.length > limit) redirect("/admin/products/" + productId + "?error=media-size");
    images.push({ bytes, ...detected, sourceProvider: "upload" });
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id,title")
    .eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");
  if (variantId) {
    const { data: variant } = await admin.from("product_variants").select("id")
      .eq("id", variantId).eq("product_id", productId).eq("deployment_environment", environment).maybeSingle();
    if (!variant) redirect("/admin/products/" + productId + "?error=media-colour");
  }

  const result = await persistProductMediaBatch({
    admin, productId, productTitle: product.title, altText, actorId: user.id,
    variantId: variantId || null, images
  });
  if (!result.ok) redirect("/admin/products/" + productId + "?error=media-save");
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-added=" + result.count);
}

export async function importProductMediaFromUrls(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const altText = field(formData, "altText");
  const variantId = field(formData, "variantId");
  const urls = field(formData, "urls").split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  if (!uuidSchema.safeParse(productId).success || urls.length < 1 || urls.length > MEDIA_BATCH_LIMIT) {
    redirect("/admin/products/" + productId + "?error=media-links");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id,title")
    .eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");
  if (variantId) {
    const { data: variant } = await admin.from("product_variants").select("id")
      .eq("id", variantId).eq("product_id", productId).eq("deployment_environment", environment).maybeSingle();
    if (!variant) redirect("/admin/products/" + productId + "?error=media-colour");
  }

  let images: ProductMediaPayload[];
  try {
    images = [];
    let totalBytes = 0;
    for (const [index, url] of urls.entries()) {
      try {
        const media = await importPublicMediaUrl(url);
        totalBytes += media.bytes.length;
        if (totalBytes > MEDIA_BATCH_LIMIT_BYTES) throw new Error("The total media batch must not exceed 40 MB.");
        images.push(media);
      } catch (error) {
        throw new Error("URL " + String(index + 1) + ": " + safeMediaError(error));
      }
    }
  } catch (error) {
    const reason = safeMediaError(error);
    redirect("/admin/products/" + productId + "?error=media-import&mediaReason=" + encodeURIComponent(reason));
  }

  const result = await persistProductMediaBatch({
    admin, productId, productTitle: product.title, altText, actorId: user.id,
    variantId: variantId || null, images
  });
  if (!result.ok) redirect("/admin/products/" + productId + "?error=media-save");
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-added=" + result.count);
}

export async function setProductMediaCardOrder(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  const role = field(formData, "role");
  if (!uuidSchema.safeParse(productId).success || !uuidSchema.safeParse(mediaId).success
    || !["main", "hover"].includes(role)) redirect("/admin/products");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");

  const { data: mediaRows, error: mediaError } = await admin.from("product_media")
    .select("id,media_type,media_role,sort_order")
    .eq("product_id", productId)
    .order("sort_order", { ascending: true });
  if (mediaError || !mediaRows?.some((item) => item.id === mediaId)) {
    redirect("/admin/products/" + productId + "?error=media-order");
  }

  const images = mediaRows.filter((item) => item.media_type === "image" && item.media_role !== "zoom");
  const selected = images.find((item) => item.id === mediaId);
  if (!selected) redirect("/admin/products/" + productId + "?error=media-order");
  if (role === "hover" && images.length < 2) redirect("/admin/products/" + productId + "?error=media-hover-needs-two");

  let orderedImages = [...images];
  if (role === "main") {
    orderedImages = [selected, ...images.filter((item) => item.id !== mediaId)];
  } else {
    const currentMain = images.find((item) => item.id !== mediaId);
    if (!currentMain) redirect("/admin/products/" + productId + "?error=media-hover-needs-two");
    orderedImages = [currentMain, selected, ...images.filter((item) => item.id !== currentMain.id && item.id !== mediaId)];
  }
  const nonCardMedia = mediaRows.filter((item) => item.media_type !== "image" || item.media_role === "zoom");
  const orderedMedia = [...orderedImages, ...nonCardMedia];
  const previousOrders = new Map(mediaRows.map((item) => [item.id, item.sort_order]));
  let failed = false;
  for (const [index, item] of orderedMedia.entries()) {
    const { error } = await admin.from("product_media").update({ sort_order: index }).eq("id", item.id).eq("product_id", productId);
    if (error) { failed = true; break; }
  }
  if (failed) {
    for (const item of mediaRows) {
      await admin.from("product_media").update({ sort_order: item.sort_order ?? 0 }).eq("id", item.id).eq("product_id", productId);
    }
    redirect("/admin/products/" + productId + "?error=media-order");
  }

  await recordAdminAudit({
    actorId: user.id,
    action: "product_media.card_order",
    entityType: "product",
    entityId: productId,
    before: mediaRows.map((item) => ({ id: item.id, sort_order: item.sort_order })),
    after: orderedMedia.map((item, index) => ({ id: item.id, sort_order: index }))
  });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-order-updated=1");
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
  const paths = [before.storage_path, before.zoom_storage_path, before.poster_storage_path].filter((path): path is string => Boolean(path) && !path.startsWith("https://"));
  if (paths.length) await admin.storage.from("product-media").remove(paths);
  const { error } = await admin.from("product_media").delete().eq("id", mediaId).eq("product_id", productId);
  if (error) redirect("/admin/products/" + productId + "?error=media-delete");
  await recordAdminAudit({ actorId: user.id, action: "product_media.delete", entityType: "product_media", entityId: mediaId, before });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-removed=1");
}


export async function setProductMediaGalleryColour(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const mediaId = field(formData, "mediaId");
  const variantId = field(formData, "variantId");
  if (!uuidSchema.safeParse(productId).success
    || (mediaId !== "all-shared" && !uuidSchema.safeParse(mediaId).success)
    || (variantId && !uuidSchema.safeParse(variantId).success)) {
    redirect("/admin/products?error=media-colour");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: product } = await admin.from("products").select("id")
    .eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!product) redirect("/admin/products?error=missing");

  if (variantId) {
    const { data: variant } = await admin.from("product_variants").select("id")
      .eq("id", variantId).eq("product_id", productId).eq("deployment_environment", environment).maybeSingle();
    if (!variant) redirect("/admin/products/" + productId + "?error=media-colour");
  }

  let query = admin.from("product_media").update({ variant_id: variantId || null })
    .eq("product_id", productId);
  if (mediaId === "all-shared") query = query.is("variant_id", null);
  else query = query.eq("id", mediaId);

  const { data: updated, error } = await query.select("id,variant_id");
  if (error || !updated?.length) redirect("/admin/products/" + productId + "?error=media-colour");
  await recordAdminAudit({
    actorId: user.id,
    action: "product_media.gallery_assignment",
    entityType: "product",
    entityId: productId,
    after: {
      media_ids: updated.map((item) => item.id),
      variant_id: variantId || null,
      gallery_assignment_count: updated.length
    }
  });
  revalidateCatalog();
  redirect("/admin/products/" + productId + "?media-colour-updated=" + updated.length);
}

export async function setProductStatus(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const productId = field(formData, "productId");
  const status = field(formData, "status");
  if (!uuidSchema.safeParse(productId).success || !["draft", "published", "archived"].includes(status)) redirect("/admin/products");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("products").select("id,status,published_at,category_id").eq("id", productId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/products/all?error=missing");
  if (status === "published") {
    if (!before.category_id || !(await isAllowedCatalogueSubcategory(admin, environment, before.category_id, true))) redirect("/admin/products/" + productId + "?error=readiness");
    const readiness = await productPublicationReadiness(admin, environment, productId);
    if (!readiness.hasActiveVariant || !readiness.hasProductPhoto) redirect("/admin/products/" + productId + "?error=readiness");
  }
  const { data, error } = await admin.from("products").update({
    status,
    published_at: status === "published" ? (before.published_at || new Date().toISOString()) : null,
    updated_at: new Date().toISOString()
  }).eq("id", productId).eq("deployment_environment", environment).select("id,status,published_at").single();
  if (error || !data) redirect("/admin/products/" + productId + "?error=status");
  await recordAdminAudit({ actorId: user.id, action: "product.status", entityType: "product", entityId: productId, before, after: data });
  revalidateCatalog();
  redirect("/admin/products/all?status-updated=1&productId=" + encodeURIComponent(productId));
}
