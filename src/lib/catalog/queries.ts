import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { isVariantSoldOut } from "./availability.mjs";
import type { Category, Collection, Product, ProductImage, ProductMedia, ProductVariant } from "./types";

async function releaseExpiredCheckoutHolds(environment: string) {
  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.rpc("release_expired_checkout_reservations", {
      p_environment: environment
    });
    if (error) console.error("[catalog] Expired checkout holds were not released", { code: error.code });
  } catch {
    // Browsing must remain available if cleanup is temporarily unavailable.
  }
}

type RawImage = {
  id: string;
  storage_path: string;
  alt_text: string | null;
  sort_order: number | null;
  media_role: string | null;
  media_type: "image" | "video" | null;
  poster_storage_path: string | null;
  source_provider: string | null;
  zoom_storage_path: string | null;
  detail_label: string | null;
  variant_id: string | null;
};

type RawVariant = {
  id: string;
  sku: string | null;
  size_label: string | null;
  color_name: string | null;
  color_code: string | null;
  price_override_minor: number | null;
  is_active: boolean;
  inventory_levels?: { is_in_stock: boolean; quantity_available: number }[] | null;
};

type RawProduct = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  base_price_minor: number;
  compare_at_price_minor: number | null;
  category_id: string | null;
  material: string | null;
  fit: string | null;
  season: string | null;
  product_type: "stuff" | "styles" | "variant" | null;
  size_guide_slug: string | null;
  product_media?: RawImage[] | null;
  product_variants?: RawVariant[] | null;
};

function isSampleProductSlug(slug: string): boolean {
  return slug.toLowerCase().startsWith("sample-");
}

function isStockPhotoUrl(value: string | null): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && (host === "unsplash.com" || host.endsWith(".unsplash.com"));
  } catch {
    return false;
  }
}

async function mapProduct(
  client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  row: RawProduct
): Promise<Product> {
  const media = (row.product_media ?? [])
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const signedMedia = await Promise.all(
    media.map(async (entry): Promise<ProductMedia | null> => {
      if (isStockPhotoUrl(entry.storage_path)) return null;
      const storage = client.storage.from("product-media");
      const { data: mediaData, error: mediaError } = await storage.createSignedUrl(entry.storage_path, 60 * 60);
      if (mediaError || !mediaData?.signedUrl) {
        console.error("[catalog] Product media signing failed", { mediaType: entry.media_type ?? "image" });
        return null;
      }

      let zoomSrc: string | null = null;
      if (entry.zoom_storage_path && !isStockPhotoUrl(entry.zoom_storage_path)) {
        const { data: zoomData, error: zoomError } = await storage.createSignedUrl(entry.zoom_storage_path, 60 * 60);
        if (!zoomError && zoomData?.signedUrl) zoomSrc = zoomData.signedUrl;
      }
      // Poster media remains optional; public catalogue signed URLs currently cover
      // only the gallery object itself under the existing product-media policy.
      const posterSrc: string | null = null;

      return {
        id: entry.id,
        src: mediaData.signedUrl,
        alt: entry.alt_text || row.title,
        sortOrder: entry.sort_order ?? 0,
        mediaRole: entry.media_role,
        variantId: entry.variant_id,
        zoomSrc,
        detailLabel: entry.detail_label,
        mediaType: entry.media_type === "video" ? "video" : "image",
        posterSrc
      };
    })
  );

  const gallery = signedMedia.filter((entry): entry is ProductMedia => entry !== null);
  const images: ProductImage[] = gallery
    .filter((entry) => entry.mediaType === "image")
    .map((entry) => ({
      id: entry.id,
      src: entry.src,
      alt: entry.alt,
      sortOrder: entry.sortOrder,
      mediaRole: entry.mediaRole,
      variantId: entry.variantId,
      zoomSrc: entry.zoomSrc,
      detailLabel: entry.detailLabel
    }));

  const variants: ProductVariant[] = (row.product_variants ?? []).map((variant) => {
    const level = variant.inventory_levels?.[0];
    const availableQuantity = level?.quantity_available ?? 0;
    return {
      id: variant.id,
      sku: variant.sku,
      sizeLabel: variant.size_label,
      colorName: variant.color_name,
      colorCode: variant.color_code,
      priceOverrideMinor: variant.price_override_minor,
      isActive: variant.is_active,
      availableQuantity,
      isInStock: !isVariantSoldOut(availableQuantity)
    };
  });

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    basePriceMinor: row.base_price_minor,
    compareAtPriceMinor: row.compare_at_price_minor,
    categoryId: row.category_id,
    material: row.material,
    fit: row.fit,
    season: row.season,
    productType: row.product_type || "styles",
    sizeGuideSlug: row.size_guide_slug,
    images,
    gallery,
    variants
  };
}

const PRODUCT_SELECT = `
  id, slug, title, description, base_price_minor, compare_at_price_minor, category_id, material, fit, season, product_type, size_guide_slug,
  product_media(id, storage_path, alt_text, sort_order, media_role, media_type, poster_storage_path, source_provider, variant_id, zoom_storage_path, detail_label),
  product_variants(
    id, sku, size_label, color_name, color_code, price_override_minor, is_active,
    inventory_levels(is_in_stock,quantity_available)
  )
`;

export async function getPublishedProducts(options?: {
  categorySlug?: string;
  search?: string;
  limit?: number;
  sort?: "newest" | "price-low" | "price-high";
}): Promise<{ products: Product[]; configured: boolean; unavailable: boolean }> {
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return { products: [], configured: false, unavailable: false };
  await releaseExpiredCheckoutHolds(environment);

  let query = client
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("status", "published")
    .eq("deployment_environment", environment)
    .not("slug", "like", "sample-%")
    .limit(options?.limit ?? 24);

  const sort = options?.sort ?? "newest";
  if (sort === "price-low") query = query.order("base_price_minor", { ascending: true });
  else if (sort === "price-high") query = query.order("base_price_minor", { ascending: false });
  else query = query.order("published_at", { ascending: false, nullsFirst: false });

  if (options?.categorySlug) {
    const { data: category } = await client
      .from("categories")
      .select("id,parent_id")
      .eq("slug", options.categorySlug)
      .eq("is_active", true)
      .eq("deployment_environment", environment)
      .maybeSingle();

    if (!category?.id) return { products: [], configured: true, unavailable: false };
    let categoryIds = [category.id];
    if (!category.parent_id) {
      const { data: children } = await client.from("categories")
        .select("id")
        .eq("parent_id", category.id)
        .eq("is_active", true)
        .eq("deployment_environment", environment);
      categoryIds = [...categoryIds, ...(children || []).map((item) => item.id)];
    }
    query = query.in("category_id", categoryIds);
  }

  if (options?.search?.trim()) {
    const term = options.search.trim().replace(/[%]/g, " ").slice(0, 80);
    query = query.ilike("title", "%" + term + "%");
  }

  const { data, error } = await query;
  if (error || !data) {
    console.error("[catalog] Product query failed", { code: error?.code });
    return { products: [], configured: true, unavailable: true };
  }

  const mappedProducts = await Promise.all((data as unknown as RawProduct[]).map((row) => mapProduct(client, row)));
  return {
    products: mappedProducts.filter((product) => product.gallery.length > 0),
    configured: true,
    unavailable: false
  };
}



export async function getPublishedCollections(): Promise<{
  collections: Collection[];
  configured: boolean;
  unavailable: boolean;
}> {
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return { collections: [], configured: false, unavailable: false };

  const { data, error } = await client
    .from("collections")
    .select("id, name, slug, description")
    .eq("status", "published")
    .eq("deployment_environment", environment)
    .order("name", { ascending: true });

  if (error || !data) {
    console.error("[catalog] Collection query failed", { code: error?.code });
    return { collections: [], configured: true, unavailable: true };
  }

  return { collections: data as Collection[], configured: true, unavailable: false };
}

export async function getPublishedCollectionPage(slug: string): Promise<{
  collection: Collection | null;
  products: Product[];
  configured: boolean;
  unavailable: boolean;
}> {
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return { collection: null, products: [], configured: false, unavailable: false };
  await releaseExpiredCheckoutHolds(environment);

  const { data: collection, error: collectionError } = await client
    .from("collections")
    .select("id, name, slug, description")
    .eq("slug", slug)
    .eq("deployment_environment", environment)
    .eq("status", "published")
    .maybeSingle();

  if (collectionError) {
    console.error("[catalog] Collection detail query failed", { code: collectionError.code });
    return { collection: null, products: [], configured: true, unavailable: true };
  }
  if (!collection) return { collection: null, products: [], configured: true, unavailable: false };

  const { data, error } = await client
    .from("collection_products")
    .select("sort_order, products!inner(" + PRODUCT_SELECT + ")")
    .eq("collection_id", collection.id)
    .eq("deployment_environment", environment)
    .order("sort_order", { ascending: true })
    .limit(48);

  if (error || !data) {
    console.error("[catalog] Collection products query failed", { code: error?.code });
    return { collection: collection as Collection, products: [], configured: true, unavailable: true };
  }

  const rows = data as unknown as Array<{ products: RawProduct | RawProduct[] | null }>;
  const productRows = rows.flatMap((row) => {
    if (!row.products) return [];
    const products = Array.isArray(row.products) ? row.products : [row.products];
    return products.filter((product) => !isSampleProductSlug(product.slug));
  });

  const mappedProducts = await Promise.all(productRows.map((row) => mapProduct(client, row)));
  return {
    collection: collection as Collection,
    products: mappedProducts.filter((product) => product.gallery.length > 0),
    configured: true,
    unavailable: false
  };
}

export async function getPublishedProductBySlug(slug: string): Promise<Product | null> {
  if (isSampleProductSlug(slug)) return null;
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return null;
  await releaseExpiredCheckoutHolds(environment);

  const { data, error } = await client
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("slug", slug)
    .eq("status", "published")
    .eq("deployment_environment", environment)
    .maybeSingle();

  if (error) {
    console.error("[catalog] Product detail query failed", { code: error.code });
    return null;
  }

  if (!data) return null;
  const product = await mapProduct(client, data as unknown as RawProduct);
  return product.gallery.length > 0 ? product : null;
}

export async function getActiveCategories(): Promise<Category[]> {
  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return [];

  const { data, error } = await client
    .from("categories")
     .select("id, name, slug, description, sort_order, parent_id")
    .eq("is_active", true)
    .eq("deployment_environment", environment)
    .order("sort_order", { ascending: true });

  if (error || !data) {
    console.error("[catalog] Category query failed", { code: error?.code });
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    sortOrder: row.sort_order,
    parentId: row.parent_id
  })) as Category[];
}

export async function getPublishedProductsByIds(ids: string[]): Promise<Product[]> {
  const safeIds = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 50);
  if (!safeIds.length) return [];

  const [client, environment] = await Promise.all([createSupabaseServerClient(), getDeploymentEnvironment()]);
  if (!client) return [];

  const { data, error } = await client
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("status", "published")
    .eq("deployment_environment", environment)
    .not("slug", "like", "sample-%")
    .in("id", safeIds);

  if (error || !data) {
    console.error("[catalog] Saved product query failed", { code: error?.code });
    return [];
  }

  const mappedProducts = await Promise.all((data as unknown as RawProduct[]).map((row) => mapProduct(client, row)));
  return mappedProducts.filter((product) => product.gallery.length > 0);
}