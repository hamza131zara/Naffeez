import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductStudio } from "@/components/product-studio";
import { DEFAULT_PRODUCT_DISPLAY_SETTINGS, type Product, type ProductDisplaySettings, type ProductMedia } from "@/lib/catalog/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import type { CategorySizeGuide } from "@/components/category-size-guide-drawer";

type Params = Promise<{ productId: string }>;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export default async function AdminProductPreviewPage({ params }: { params: Params }) {
  await requireAdminPermission("products.view");
  const { productId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound();

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: rawProduct }, { data: categories }, { data: sizeGuideRow }, { data: displaySettingsRow }] = await Promise.all([
    admin.from("products")
      .select("id,slug,title,description,base_price_minor,compare_at_price_minor,category_id,product_type,size_guide_slug,material,fit,season,product_variants(id,sku,size_label,color_name,color_code,price_override_minor,is_active,inventory_levels(quantity_on_hand,quantity_reserved)),product_media(id,storage_path,alt_text,sort_order,media_role,media_type,variant_id,zoom_storage_path,detail_label,poster_storage_path)")
      .eq("id", productId)
      .eq("deployment_environment", environment)
      .maybeSingle(),
    admin.from("categories").select("id,name,slug,parent_id").eq("deployment_environment", environment),
    admin.from("storefront_content").select("value_json").eq("key", "category_size_guides").eq("deployment_environment", environment).maybeSingle(),
    admin.from("storefront_content").select("value_json").eq("key", "product_display_settings:" + productId).eq("deployment_environment", environment).maybeSingle()
  ]);
  if (!rawProduct) notFound();
  const rawDisplaySettings = displaySettingsRow?.value_json && typeof displaySettingsRow.value_json === "object" && !Array.isArray(displaySettingsRow.value_json)
    ? displaySettingsRow.value_json as Partial<ProductDisplaySettings>
    : {};
  const displaySettings = { ...DEFAULT_PRODUCT_DISPLAY_SETTINGS, ...rawDisplaySettings };

  const gallery = (await Promise.all((rawProduct.product_media || []).map(async (media): Promise<ProductMedia | null> => {
    let src = "";
    try {
      const external = new URL(media.storage_path);
      if (external.protocol === "https:") src = external.toString();
    } catch {
      const { data, error } = await admin.storage.from("product-media").createSignedUrl(media.storage_path, 60 * 30);
      if (!error && data?.signedUrl) src = data.signedUrl;
    }
    if (!src) return null;

    let zoomSrc: string | null = null;
    if (media.zoom_storage_path) {
      const { data } = await admin.storage.from("product-media").createSignedUrl(media.zoom_storage_path, 60 * 30);
      zoomSrc = data?.signedUrl || null;
    }
    return {
      id: media.id,
      src,
      alt: media.alt_text || rawProduct.title,
      sortOrder: media.sort_order ?? 0,
      mediaRole: media.media_role,
      variantId: media.variant_id,
      zoomSrc,
      detailLabel: media.detail_label,
      mediaType: media.media_type === "video" ? "video" : "image",
      posterSrc: null
    };
  }))).filter((item): item is ProductMedia => item !== null).sort((a, b) => a.sortOrder - b.sortOrder);

  const variants = (rawProduct.product_variants || []).map((variant) => {
    const levels = variant.inventory_levels;
    const level = Array.isArray(levels) ? levels[0] : levels;
    const stock = record(level);
    const onHand = Number(stock.quantity_on_hand || 0);
    const reserved = Number(stock.quantity_reserved || 0);
    return {
      id: variant.id,
      sku: variant.sku,
      sizeLabel: variant.size_label,
      colorName: variant.color_name,
      colorCode: variant.color_code,
      priceOverrideMinor: variant.price_override_minor,
      isActive: variant.is_active,
      availableQuantity: Math.max(0, onHand - reserved),
      isInStock: onHand - reserved > 0
    };
  });

  const product: Product = {
    id: rawProduct.id,
    slug: rawProduct.slug,
    title: rawProduct.title,
    description: rawProduct.description,
    basePriceMinor: rawProduct.base_price_minor,
    compareAtPriceMinor: rawProduct.compare_at_price_minor,
    categoryId: rawProduct.category_id,
    material: rawProduct.material,
    fit: rawProduct.fit,
    season: rawProduct.season,
    productType: rawProduct.product_type || "styles",
    sizeGuideSlug: rawProduct.size_guide_slug,
    images: gallery.filter((item) => item.mediaType === "image").map((item) => ({
      id: item.id, src: item.src, alt: item.alt, sortOrder: item.sortOrder, mediaRole: item.mediaRole,
      variantId: item.variantId, zoomSrc: item.zoomSrc, detailLabel: item.detailLabel
    })),
    gallery,
    variants
  };

  const category = (categories || []).find((item) => item.id === rawProduct.category_id);
  const content = record(sizeGuideRow?.value_json);
  const guides = record(content.guides);
  const selectedGuideSlug = rawProduct.size_guide_slug || category?.slug || "";
  const guide = record(selectedGuideSlug ? guides[selectedGuideSlug] : null);
  const parentCategory = category?.parent_id ? (categories || []).find((item) => item.id === category.parent_id) : null;
  const sizeGuide: CategorySizeGuide | null = guide.enabled === true ? {
    title: typeof guide.title === "string" ? guide.title : (category?.name || "Product") + " Size Guide",
    note: typeof guide.note === "string" ? guide.note : "",
    chart: typeof guide.chart === "string" ? guide.chart : "",
    isSample: guide.is_sample === true,
    diagramUrl: typeof guide.diagram_url === "string" ? guide.diagram_url : "",
    measurementGuide: typeof guide.measurement_guide === "string" ? guide.measurement_guide : ""
  } : null;

  return (
    <div className="container page-section--compact product-detail-page admin-product-preview-page">
      <div className="admin-product-preview-toolbar">
        <div>
          <p className="eyebrow">STAGING / ADMIN PREVIEW</p>
          <strong>{rawProduct.title}</strong>
          <span>Customer-facing product layout · Add to bag is disabled</span>
        </div>
        <div>
          <Link className="button button--secondary" href={"/admin/products/" + productId}>Back to product editor</Link>
          <Link className="text-action" href={"/products/" + rawProduct.slug} target="_blank" rel="noreferrer">Open public page ↗</Link>
        </div>
      </div>
      <ProductStudio product={product} sizeGuide={sizeGuide} displaySettings={displaySettings} categoryLabel={[parentCategory?.name, category?.name].filter(Boolean).join(" / ") || "Products"} previewMode />
    </div>
  );
}
