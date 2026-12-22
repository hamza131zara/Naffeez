"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/authorization";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

const PUBLISHED_CONTENT_KEYS = [
  "announcement",
  "homepage_campaign",
  "homepage_experience",
  "homepage_sections",
  "store_navigation"
] as const;

type PromotionContext = {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  actorId: string;
};

function stableUuid(seed: string): string {
  const bytes = createHash("sha256").update(seed).digest("hex").slice(0, 32).split("");
  bytes[12] = "5";
  bytes[16] = ((parseInt(bytes[16], 16) & 0x3) | 0x8).toString(16);
  const value = bytes.join("");
  return value.slice(0, 8) + "-" + value.slice(8, 12) + "-" + value.slice(12, 16) + "-" + value.slice(16, 20) + "-" + value.slice(20);
}

async function requireProductionSuperAdmin(): Promise<PromotionContext> {
  const { user, role } = await requireAdmin();
  if (role !== "super_admin") throw new Error("Only the Naffeez Super Admin can run this promotion.");
  const environment = await getDeploymentEnvironment();
  if (environment !== "production") throw new Error("This promotion tool is only available on the Production deployment.");
  return { admin: createSupabaseAdminClient(), actorId: user.id };
}

function ensureNoError(context: string, error: { message: string } | null): void {
  if (error) throw new Error(context + ": " + error.message);
}

function targetProductId(slug: string): string {
  return stableUuid("naffeez:production:product:" + slug);
}

function targetVariantId(sourceId: string): string {
  return stableUuid("naffeez:production:variant:" + sourceId);
}

function remapProductPath(sourcePath: string, sourceProductId: string, destinationProductId: string): string {
  const prefix = sourceProductId + "/";
  if (!sourcePath.startsWith(prefix)) throw new Error("A product image path is outside its source product folder.");
  return destinationProductId + "/" + sourcePath.slice(prefix.length);
}

async function ensureStorageCopy(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  bucketName: string,
  sourcePath: string,
  destinationPath: string
): Promise<boolean> {
  const bucket = admin.storage.from(bucketName);
  const { data: existing, error: infoError } = await bucket.info(destinationPath);
  if (existing) return false;
  if (infoError && !/not found|no such key|nosuchkey|404/i.test(infoError.message)) {
    throw new Error("Could not inspect " + bucketName + " destination media: " + infoError.message);
  }
  const { error: copyError } = await bucket.copy(sourcePath, destinationPath);
  if (copyError && !/already exists|resourcealreadyexists|keyalreadyexists/i.test(copyError.message)) {
    throw new Error("Could not copy " + bucketName + " media: " + copyError.message);
  }
  return !copyError;
}

function collectStorefrontAssetPaths(value: unknown, paths: Set<string>): void {
  if (typeof value === "string") {
    const marker = "/storage/v1/object/public/storefront-media/";
    const markerIndex = value.indexOf(marker);
    if (markerIndex < 0) return;
    const suffix = value.slice(markerIndex + marker.length).split(/[?#]/, 1)[0];
    let path = suffix;
    try {
      path = decodeURIComponent(suffix);
    } catch {
      // Keep the original Storage path if the URL contains an invalid escape sequence.
    }
    if (path.startsWith("staging/homepage/")) paths.add(path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry) => collectStorefrontAssetPaths(entry, paths));
    return;
  }
  if (value && typeof value === "object") {
    Object.values(value as Record<string, unknown>).forEach((entry) => collectStorefrontAssetPaths(entry, paths));
  }
}

function remapStorefrontValue(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replaceAll(
      "/storage/v1/object/public/storefront-media/staging/homepage/",
      "/storage/v1/object/public/storefront-media/production/homepage/"
    );
  }
  if (Array.isArray(value)) return value.map(remapStorefrontValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, remapStorefrontValue(entry)])
    );
  }
  return value;
}

async function promoteCatalogue(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<Record<string, number>> {
  const [{ data: sourceCategories, error: sourceCategoryError }, { data: sourceProducts, error: sourceProductError }] =
    await Promise.all([
      admin.from("categories").select("*").eq("deployment_environment", "staging").order("sort_order"),
      admin.from("products").select("*").eq("deployment_environment", "staging").eq("status", "published").order("title")
    ]);
  ensureNoError("Could not read Staging categories", sourceCategoryError);
  ensureNoError("Could not read published Staging products", sourceProductError);
  if (!sourceProducts?.length) throw new Error("Staging has no published products to promote.");

  const { data: existingProductionCategories, error: existingCategoryError } = await admin
    .from("categories").select("id,slug").eq("deployment_environment", "production");
  ensureNoError("Could not inspect Production categories", existingCategoryError);

  const categoryIdBySlug = new Map((existingProductionCategories || []).map((row) => [row.slug, row.id]));
  for (const category of sourceCategories || []) {
    if (!categoryIdBySlug.has(category.slug)) {
      categoryIdBySlug.set(category.slug, stableUuid("naffeez:production:category:" + category.slug));
    }
  }
  const sourceCategoryById = new Map((sourceCategories || []).map((row) => [row.id, row]));

  const categoryRows = (sourceCategories || []).map((category) => ({
    id: categoryIdBySlug.get(category.slug)!,
    deployment_environment: "production",
    slug: category.slug,
    name: category.name,
    description: category.description,
    parent_id: category.parent_id
      ? categoryIdBySlug.get(sourceCategoryById.get(category.parent_id)?.slug || "") || null
      : null,
    is_active: category.is_active,
    sort_order: category.sort_order,
    created_at: category.created_at,
    updated_at: category.updated_at
  }));
  const rootRows = categoryRows.filter((row) => !row.parent_id);
  const childRows = categoryRows.filter((row) => row.parent_id);
  const { error: rootError } = await admin.from("categories").upsert(rootRows, { onConflict: "id" });
  ensureNoError("Could not promote root categories", rootError);
  const { error: childError } = await admin.from("categories").upsert(childRows, { onConflict: "id" });
  ensureNoError("Could not promote category subcategories", childError);

  const productIdBySourceId = new Map(sourceProducts.map((product) => [product.id, targetProductId(product.slug)]));
  const productRows = sourceProducts.map((product) => {
    const sourceCategory = product.category_id ? sourceCategoryById.get(product.category_id) : null;
    const mappedCategoryId = sourceCategory ? categoryIdBySlug.get(sourceCategory.slug) : null;
    if (product.category_id && !mappedCategoryId) {
      throw new Error("The Production category mapping is missing for " + product.slug + ".");
    }
    return {
      id: productIdBySourceId.get(product.id)!,
      deployment_environment: "production",
      title: product.title,
      slug: product.slug,
      description: product.description,
      base_price_minor: product.base_price_minor,
      compare_at_price_minor: product.compare_at_price_minor,
      category_id: mappedCategoryId || null,
      product_type: product.product_type,
      // Staging size charts are explicitly marked as sample data and are not promoted.
      size_guide_slug: null,
      material: product.material,
      fit: product.fit,
      season: product.season,
      audience: product.audience,
      status: "published",
      published_at: product.published_at,
      created_at: product.created_at,
      updated_at: product.updated_at
    };
  });
  const { error: productUpsertError } = await admin.from("products").upsert(productRows, { onConflict: "id" });
  ensureNoError("Could not promote published products", productUpsertError);

  const sourceProductIds = sourceProducts.map((product) => product.id);
  const { data: sourceVariants, error: variantsError } = await admin
    .from("product_variants").select("*")
    .eq("deployment_environment", "staging")
    .in("product_id", sourceProductIds);
  ensureNoError("Could not read Staging product variants", variantsError);

  const variants = sourceVariants || [];
  const variantRows = variants.map((variant) => {
    const mappedProductId = productIdBySourceId.get(variant.product_id);
    if (!mappedProductId) throw new Error("A Staging variant does not belong to a published product.");
    return {
      id: targetVariantId(variant.id),
      deployment_environment: "production",
      product_id: mappedProductId,
      sku: variant.sku,
      size_label: variant.size_label,
      color_name: variant.color_name,
      color_code: variant.color_code,
      price_override_minor: variant.price_override_minor,
      is_active: variant.is_active,
      created_at: variant.created_at,
      updated_at: variant.updated_at
    };
  });
  if (variantRows.length) {
    const { error: variantUpsertError } = await admin.from("product_variants").upsert(variantRows, { onConflict: "id" });
    ensureNoError("Could not promote product variants", variantUpsertError);
  }

  const sourceVariantIds = variants.map((variant) => variant.id);
  let sourceInventory: Array<{ variant_id: string; quantity_on_hand: number; low_stock_threshold: number }> = [];
  if (sourceVariantIds.length) {
    const { data, error } = await admin.from("inventory_levels")
      .select("variant_id,quantity_on_hand,low_stock_threshold")
      .in("variant_id", sourceVariantIds);
    ensureNoError("Could not read Staging stock quantities", error);
    sourceInventory = data || [];
  }

  const productionVariantIds = variants.map((variant) => targetVariantId(variant.id));
  let existingProductionLevels: Array<{ variant_id: string }> = [];
  if (productionVariantIds.length) {
    const { data, error } = await admin.from("inventory_levels")
      .select("variant_id")
      .in("variant_id", productionVariantIds);
    ensureNoError("Could not inspect Production inventory levels", error);
    existingProductionLevels = data || [];
  }
  const existingLevelIds = new Set(existingProductionLevels.map((row) => row.variant_id));
  const sourceInventoryByVariant = new Map(sourceInventory.map((row) => [row.variant_id, row]));
  const missingInventoryRows = variants
    .filter((variant) => !existingLevelIds.has(targetVariantId(variant.id)))
    .map((variant) => {
      const sourceLevel = sourceInventoryByVariant.get(variant.id);
      return {
        variant_id: targetVariantId(variant.id),
        quantity_on_hand: sourceLevel?.quantity_on_hand ?? 0,
        quantity_reserved: 0,
        low_stock_threshold: sourceLevel?.low_stock_threshold ?? 0,
        updated_at: new Date().toISOString()
      };
    });
  if (missingInventoryRows.length) {
    const { error: inventoryError } = await admin.from("inventory_levels").upsert(missingInventoryRows, {
      onConflict: "variant_id"
    });
    ensureNoError("Could not promote real inventory quantities", inventoryError);
  }

  return {
    categories: categoryRows.length,
    products: productRows.length,
    variants: variantRows.length,
    inventoryLevelsCreated: missingInventoryRows.length,
    recordedUnits: sourceInventory.reduce((sum, row) => sum + row.quantity_on_hand, 0)
  };
}

async function promoteProductMedia(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  slug: string
): Promise<Record<string, number | string>> {
  const { data: product, error: productError } = await admin.from("products").select("id,slug")
    .eq("deployment_environment", "staging").eq("status", "published").eq("slug", slug).maybeSingle();
  ensureNoError("Could not find the published Staging product", productError);
  if (!product) throw new Error("The requested product is not a published Staging product.");

  const destinationProductId = targetProductId(slug);
  const { data: sourceVariants, error: variantError } = await admin.from("product_variants").select("id")
    .eq("deployment_environment", "staging").eq("product_id", product.id);
  ensureNoError("Could not read product variant mappings", variantError);
  const variantIdMap = new Map((sourceVariants || []).map((variant) => [variant.id, targetVariantId(variant.id)]));

  const { data: media, error: mediaError } = await admin.from("product_media").select("*")
    .eq("product_id", product.id).order("sort_order");
  ensureNoError("Could not read Staging product image records", mediaError);

  let copiedObjects = 0;
  const targetRows = [];
  for (const item of media || []) {
    const storagePath = remapProductPath(item.storage_path, product.id, destinationProductId);
    if (await ensureStorageCopy(admin, "product-media", item.storage_path, storagePath)) copiedObjects += 1;

    const zoomPath = item.zoom_storage_path
      ? remapProductPath(item.zoom_storage_path, product.id, destinationProductId)
      : null;
    if (item.zoom_storage_path && zoomPath
      && await ensureStorageCopy(admin, "product-media", item.zoom_storage_path, zoomPath)) copiedObjects += 1;

    const posterPath = item.poster_storage_path
      ? remapProductPath(item.poster_storage_path, product.id, destinationProductId)
      : null;
    if (item.poster_storage_path && posterPath
      && await ensureStorageCopy(admin, "product-media", item.poster_storage_path, posterPath)) copiedObjects += 1;

    const mappedVariantId = item.variant_id ? variantIdMap.get(item.variant_id) : null;
    if (item.variant_id && !mappedVariantId) {
      throw new Error("A media item for " + slug + " references a variant that was not promoted.");
    }
    targetRows.push({
      id: stableUuid("naffeez:production:product-media:" + item.id),
      product_id: destinationProductId,
      variant_id: mappedVariantId || null,
      storage_path: storagePath,
      zoom_storage_path: zoomPath,
      poster_storage_path: posterPath,
      alt_text: item.alt_text,
      detail_label: item.detail_label,
      media_role: item.media_role,
      media_type: item.media_type,
      source_provider: item.source_provider,
      sort_order: item.sort_order,
      created_at: item.created_at
    });
  }

  if (targetRows.length) {
    const { error: upsertError } = await admin.from("product_media").upsert(targetRows, { onConflict: "id" });
    ensureNoError("Could not connect Production images for " + slug, upsertError);
  }
  return { product: slug, mediaRecords: targetRows.length, newStorageObjects: copiedObjects };
}

async function promoteStorefrontContent(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string
): Promise<Record<string, number>> {
  const { data: contentRows, error } = await admin.from("storefront_content").select("*")
    .eq("deployment_environment", "staging")
    .eq("is_published", true)
    .in("key", [...PUBLISHED_CONTENT_KEYS]);
  ensureNoError("Could not read published Staging storefront settings", error);

  const rows = contentRows || [];
  const missingKeys = PUBLISHED_CONTENT_KEYS.filter((key) => !rows.some((row) => row.key === key));
  if (missingKeys.length) throw new Error("Staging is missing published storefront settings: " + missingKeys.join(", "));

  const assetPaths = new Set<string>();
  rows.forEach((row) => collectStorefrontAssetPaths(row.value_json, assetPaths));
  let copiedAssets = 0;
  for (const sourcePath of assetPaths) {
    const destinationPath = sourcePath.replace(/^staging\/homepage\//, "production/homepage/");
    if (destinationPath === sourcePath) throw new Error("A homepage media reference is outside the Staging homepage folder.");
    if (await ensureStorageCopy(admin, "storefront-media", sourcePath, destinationPath)) copiedAssets += 1;
  }

  const productionRows = rows.map((row) => ({
    key: row.key,
    deployment_environment: "production",
    value_json: remapStorefrontValue(row.value_json) as typeof row.value_json,
    is_published: true,
    updated_by: actorId,
    updated_at: new Date().toISOString()
  }));
  const { error: upsertError } = await admin.from("storefront_content").upsert(productionRows, {
    onConflict: "key,deployment_environment"
  });
  ensureNoError("Could not publish the Staging storefront settings to Production", upsertError);

  return { settings: productionRows.length, storefrontAssetsCopied: copiedAssets };
}

async function promoteJournal(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<Record<string, number>> {
  const { data: articles, error } = await admin.from("journal_articles").select("*")
    .eq("deployment_environment", "staging").eq("status", "published").order("published_at");
  ensureNoError("Could not read published Staging Journal articles", error);

  const rows = [];
  let copiedCovers = 0;
  for (const article of articles || []) {
    const id = stableUuid("naffeez:production:journal:" + article.slug);
    let coverPath = article.cover_storage_path;
    if (coverPath && !coverPath.startsWith("https://")) {
      const prefix = article.id + "/";
      if (!coverPath.startsWith(prefix)) {
        throw new Error("The Journal cover for " + article.slug + " is not in its article folder.");
      }
      const destinationPath = id + "/" + coverPath.slice(prefix.length);
      if (await ensureStorageCopy(admin, "journal-media", coverPath, destinationPath)) copiedCovers += 1;
      coverPath = destinationPath;
    }
    rows.push({
      id,
      deployment_environment: "production",
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt,
      body_markdown: article.body_markdown,
      category: article.category,
      author_name: article.author_name,
      cover_storage_path: coverPath,
      cover_alt_text: article.cover_alt_text,
      is_featured: article.is_featured,
      status: "published",
      published_at: article.published_at,
      created_at: article.created_at,
      updated_at: article.updated_at,
      created_by: article.created_by,
      updated_by: article.updated_by
    });
  }
  if (rows.length) {
    const { error: upsertError } = await admin.from("journal_articles").upsert(rows, { onConflict: "id" });
    ensureNoError("Could not promote published Journal articles", upsertError);
  }
  return { articles: rows.length, journalCoversCopied: copiedCovers };
}

async function promoteCollections(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<Record<string, number>> {
  const [{ data: collections, error: collectionError }, { data: products, error: productError }] = await Promise.all([
    admin.from("collections").select("*").eq("deployment_environment", "staging").eq("status", "published"),
    admin.from("products").select("id,slug").eq("deployment_environment", "staging").eq("status", "published")
  ]);
  ensureNoError("Could not read Staging collections", collectionError);
  ensureNoError("Could not read published products for collections", productError);

  const approvedCollections = (collections || []).filter((collection) =>
    !/sample|demo|staging/i.test([collection.name, collection.slug, collection.description || ""].join(" "))
  );
  const sourceProductSlugById = new Map((products || []).map((product) => [product.id, product.slug]));
  const targetCollectionIdBySourceId = new Map<string, string>();
  const targetRows = approvedCollections.map((collection) => {
    const id = stableUuid("naffeez:production:collection:" + collection.slug);
    targetCollectionIdBySourceId.set(collection.id, id);
    return {
      id,
      deployment_environment: "production",
      name: collection.name,
      slug: collection.slug,
      description: collection.description,
      status: "published",
      starts_at: collection.starts_at,
      ends_at: collection.ends_at,
      created_at: collection.created_at,
      updated_at: collection.updated_at
    };
  });
  if (targetRows.length) {
    const { error: upsertError } = await admin.from("collections").upsert(targetRows, { onConflict: "id" });
    ensureNoError("Could not promote approved collections", upsertError);
  }

  let linksWritten = 0;
  for (const collection of approvedCollections) {
    const { data: links, error: linksError } = await admin.from("collection_products").select("*")
      .eq("deployment_environment", "staging").eq("collection_id", collection.id);
    ensureNoError("Could not read collection product links", linksError);
    const targetCollectionId = targetCollectionIdBySourceId.get(collection.id)!;
    const targetLinks = (links || []).flatMap((link) => {
      const productSlug = sourceProductSlugById.get(link.product_id);
      if (!productSlug) return [];
      return [{
        collection_id: targetCollectionId,
        product_id: targetProductId(productSlug),
        deployment_environment: "production",
        sort_order: link.sort_order,
        created_at: link.created_at
      }];
    });
    if (targetLinks.length) {
      const { error: linkError } = await admin.from("collection_products").upsert(targetLinks, {
        onConflict: "collection_id,product_id"
      });
      ensureNoError("Could not connect promoted collection products", linkError);
      linksWritten += targetLinks.length;
    }
  }
  return { approvedCollections: targetRows.length, collectionProductLinks: linksWritten };
}

async function promotePaymentQr(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  actorId: string
): Promise<Record<string, string>> {
  const [{ data: sourceMethod, error: sourceError }, { data: destinationMethod, error: destinationError }] =
    await Promise.all([
      admin.from("checkout_payment_methods").select("qr_storage_path")
        .eq("deployment_environment", "staging").eq("method_code", "easypaisa").eq("is_active", true).maybeSingle(),
      admin.from("checkout_payment_methods").select("id,qr_storage_path")
        .eq("deployment_environment", "production").eq("method_code", "easypaisa").maybeSingle()
    ]);
  ensureNoError("Could not read the Staging Easypaisa QR configuration", sourceError);
  ensureNoError("Could not read the Production Easypaisa configuration", destinationError);
  if (!sourceMethod?.qr_storage_path || !destinationMethod) {
    throw new Error("The active Staging Easypaisa QR or Production Easypaisa payment method is missing.");
  }

  const sourcePath = sourceMethod.qr_storage_path;
  const destinationPath = sourcePath.startsWith("staging/")
    ? "production/" + sourcePath.slice("staging/".length)
    : sourcePath;
  if (destinationPath !== sourcePath) {
    await ensureStorageCopy(admin, "payment-qr", sourcePath, destinationPath);
  }

  const { error: updateError } = await admin.from("checkout_payment_methods").update({
    qr_storage_path: destinationPath,
    updated_by: actorId,
    updated_at: new Date().toISOString()
  }).eq("id", destinationMethod.id).eq("deployment_environment", "production");
  ensureNoError("Could not update the Production Easypaisa QR path", updateError);
  return { paymentMethod: "easypaisa", qrPath: destinationPath };
}

async function verifyPromotion(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<Record<string, unknown>> {
  const [
    { data: products, error: productsError },
    { data: variants, error: variantsError },
    { data: content, error: contentError },
    { data: articles, error: articlesError },
    { data: collections, error: collectionsError },
    { data: checkout, error: checkoutError },
    { count: deliveryZoneCount, error: zonesError },
    { data: easypaisa, error: easypaisaError }
  ] = await Promise.all([
    admin.from("products").select("id,slug").eq("deployment_environment", "production").eq("status", "published"),
    admin.from("product_variants").select("id").eq("deployment_environment", "production"),
    admin.from("storefront_content").select("key,is_published").eq("deployment_environment", "production").eq("is_published", true),
    admin.from("journal_articles").select("id").eq("deployment_environment", "production").eq("status", "published"),
    admin.from("collections").select("id,slug,name").eq("deployment_environment", "production").eq("status", "published"),
    admin.from("checkout_settings").select("checkout_enabled").eq("deployment_environment", "production").maybeSingle(),
    admin.from("delivery_zones").select("id", { count: "exact", head: true }).eq("deployment_environment", "production"),
    admin.from("checkout_payment_methods").select("is_active,qr_storage_path")
      .eq("deployment_environment", "production").eq("method_code", "easypaisa").maybeSingle()
  ]);
  ensureNoError("Could not verify Production products", productsError);
  ensureNoError("Could not verify Production variants", variantsError);
  ensureNoError("Could not verify Production storefront content", contentError);
  ensureNoError("Could not verify Production Journal articles", articlesError);
  ensureNoError("Could not verify Production collections", collectionsError);
  ensureNoError("Could not verify Production checkout setting", checkoutError);
  ensureNoError("Could not verify Production delivery zones", zonesError);
  ensureNoError("Could not verify Production Easypaisa", easypaisaError);

  const productIds = (products || []).map((product) => product.id);
  let mediaCount = 0;
  if (productIds.length) {
    const { count, error } = await admin.from("product_media").select("id", { count: "exact", head: true })
      .in("product_id", productIds);
    ensureNoError("Could not verify Production product image records", error);
    mediaCount = count || 0;
  }
  const variantIds = (variants || []).map((variant) => variant.id);
  let inventoryRows: Array<{ quantity_on_hand: number; quantity_reserved: number }> = [];
  if (variantIds.length) {
    const { data, error } = await admin.from("inventory_levels").select("quantity_on_hand,quantity_reserved")
      .in("variant_id", variantIds);
    ensureNoError("Could not verify Production stock levels", error);
    inventoryRows = data || [];
  }
  const publicKeys = (content || []).map((row) => row.key).sort();
  const { data: storefrontObjects, error: storefrontMediaError } =
    await admin.storage.from("storefront-media").list("production/homepage", { limit: 100 });
  ensureNoError("Could not verify copied Production homepage media", storefrontMediaError);

  const result = {
    publishedProducts: products?.length || 0,
    productVariants: variants?.length || 0,
    productMediaRecords: mediaCount,
    stockUnitsOnHand: inventoryRows.reduce((sum, row) => sum + row.quantity_on_hand, 0),
    stockUnitsReserved: inventoryRows.reduce((sum, row) => sum + row.quantity_reserved, 0),
    publishedStorefrontKeys: publicKeys,
    publishedJournalArticles: articles?.length || 0,
    publishedCollections: (collections || []).map((row) => row.slug),
    homepageStorageObjects: storefrontObjects?.length || 0,
    easypaisaActive: Boolean(easypaisa?.is_active),
    easypaisaQrCopiedToProduction: Boolean(easypaisa?.qr_storage_path?.startsWith("production/")),
    checkoutEnabled: checkout?.checkout_enabled ?? false,
    deliveryZoneCount: deliveryZoneCount || 0
  };

  if (result.publishedProducts !== 12 || result.productVariants !== 33 || result.productMediaRecords !== 73) {
    throw new Error("Production catalogue verification did not match the audited Staging snapshot. Review the counts before proceeding.");
  }
  if (!result.publishedStorefrontKeys.includes("homepage_campaign")
    || !result.publishedStorefrontKeys.includes("homepage_experience")) {
    throw new Error("Production homepage content is incomplete.");
  }
  if (result.stockUnitsOnHand !== 22 || result.stockUnitsReserved !== 0) {
    throw new Error("Production inventory does not match the audited Staging stock snapshot.");
  }
  if (result.checkoutEnabled || result.deliveryZoneCount !== 0) {
    throw new Error("Production checkout or delivery settings changed unexpectedly; leave checkout closed until owner approval.");
  }
  return result;
}

export async function getProductionPromotionPlan() {
  const { admin } = await requireProductionSuperAdmin();
  const { data: products, error: productError } = await admin.from("products").select("id,slug,title")
    .eq("deployment_environment", "staging").eq("status", "published").order("title");
  ensureNoError("Could not inspect published Staging products", productError);
  if (!products?.length) throw new Error("No published Staging products were found.");

  const productIds = products.map((product) => product.id);
  const [{ data: variants, error: variantError }, { data: media, error: mediaError }] = await Promise.all([
    admin.from("product_variants").select("id").eq("deployment_environment", "staging").in("product_id", productIds),
    admin.from("product_media").select("id").in("product_id", productIds)
  ]);
  ensureNoError("Could not count Staging variants", variantError);
  ensureNoError("Could not count Staging product images", mediaError);

  const steps = [
    { id: "catalogue", label: "Categories, products, variants and real stock" },
    ...products.map((product) => ({ id: "media:" + product.slug, label: "Product images — " + product.title })),
    { id: "storefront-content", label: "Homepage settings and homepage images/videos" },
    { id: "journal", label: "Published Journal articles" },
    { id: "collections", label: "Approved non-demo collection" },
    { id: "payment-qr", label: "Production Easypaisa QR asset" },
    { id: "verify", label: "Verify Production catalogue and settings" }
  ];
  return {
    productCount: products.length,
    variantCount: variants?.length || 0,
    productMediaCount: media?.length || 0,
    steps
  };
}

export async function runProductionPromotionStep(step: string) {
  const { admin, actorId } = await requireProductionSuperAdmin();
  let result: Record<string, unknown>;

  if (step === "catalogue") {
    result = await promoteCatalogue(admin);
  } else if (step.startsWith("media:")) {
    const slug = step.slice("media:".length);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Invalid product slug in promotion step.");
    result = await promoteProductMedia(admin, slug);
  } else if (step === "storefront-content") {
    result = await promoteStorefrontContent(admin, actorId);
  } else if (step === "journal") {
    result = await promoteJournal(admin);
  } else if (step === "collections") {
    result = await promoteCollections(admin);
  } else if (step === "payment-qr") {
    result = await promotePaymentQr(admin, actorId);
  } else if (step === "verify") {
    result = await verifyPromotion(admin);
  } else {
    throw new Error("Unknown Production promotion step.");
  }

  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/collections");
  revalidatePath("/journal");
  revalidatePath("/admin/products");
  revalidatePath("/admin/collections");
  revalidatePath("/admin/store-settings");
  return { step, result };
}
