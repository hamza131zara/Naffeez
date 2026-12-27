import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { AdminProductMediaUrlImporter } from "@/components/admin-product-media-url-importer";
import { AdminProductSizeMatrix } from "@/components/admin-product-size-matrix";
import { AdminProductCategoryFields } from "@/components/admin-product-category-fields";
import { normalizeHomepageBlocks } from "@/lib/storefront/homepage-experience";
import { DEFAULT_PRODUCT_DISPLAY_SETTINGS, type ProductDisplaySettings } from "@/lib/catalog/types";
import {
  deleteProduct,
  deleteProductMedia,
  setProductVariantActive,
  updateProduct,
  updateProductVariant,
  uploadProductMedia,
  importProductMediaFromUrls,
  updateProductHomepagePlacements,
  setProductMediaCardOrder,
  setProductMediaGalleryColour
} from "../actions";

export const metadata = { title: "Edit Product" };

const PRODUCT_FIELD_LABELS: Record<string, string> = {
  title: "Product title",
  slug: "URL slug",
  price: "Sale price",
  compareAtPrice: "Original price",
  categoryId: "Sub-category",
  productType: "Product type",
  sizeGuideSlug: "Size chart",
  material: "Material / fabric",
  fit: "Fit",
  season: "Season",
  audience: "Audience",
  status: "Publication status",
  description: "Description"
};

type RouteParams = Promise<{ productId: string }>;

export default async function AdminProductDetailPage({ params, searchParams }: {
  params: RouteParams;
  searchParams: Promise<{ error?: string; fields?: string; mediaReason?: string; matrixReason?: string; "placement-error"?: string; "placements-updated"?: string; created?: string; updated?: string; "variant-created"?: string; "variant-updated"?: string; "size-matrix-created"?: string; "media-added"?: string; "media-order-updated"?: string; "media-colour-updated"?: string }>;
}) {
  const { productId } = await params;
  const { role } = await requireAdminPermission("products.view");
  const canManage = hasAdminPermission(role, "products.manage");
  const queryParams = await searchParams;
  const invalidProductFields = (queryParams.fields || "").split(",").filter(Boolean)
    .map((field) => PRODUCT_FIELD_LABELS[field] || field)
    .filter((field, index, items) => items.indexOf(field) === index);
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound();

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: product }, { data: categories }, { data: homepageContent }, { data: placementProducts }, { data: sizeGuideContent }, { data: displaySettingsContent }] = await Promise.all([
    admin.from("products")
      .select("id,title,slug,description,status,base_price_minor,compare_at_price_minor,category_id,product_type,size_guide_slug,material,fit,season,audience,published_at,product_variants(id,sku,size_label,color_name,color_code,price_override_minor,is_active,inventory_levels(variant_id,quantity_on_hand,quantity_reserved,low_stock_threshold,is_in_stock)),product_media(id,storage_path,alt_text,sort_order,media_role,media_type,poster_storage_path,source_provider,variant_id,zoom_storage_path,detail_label)")
      .eq("id", productId)
      .eq("deployment_environment", environment)
      .maybeSingle(),
    admin.from("categories").select("id,name,slug,parent_id,is_active,sort_order").eq("deployment_environment", environment).order("sort_order", { ascending: true }),
    admin.from("storefront_content").select("value_json").eq("key", "homepage_experience").eq("deployment_environment", environment).maybeSingle(),
    admin.from("products").select("slug,title,status").eq("deployment_environment", environment).eq("status", "published").not("slug", "like", "sample-%").order("title", { ascending: true }).limit(100),
    admin.from("storefront_content").select("value_json").eq("key", "category_size_guides").eq("deployment_environment", environment).maybeSingle(),
    admin.from("storefront_content").select("value_json").eq("key", "product_display_settings:" + productId).eq("deployment_environment", environment).maybeSingle()
  ]);
  if (!product) notFound();
  const rawProductDisplaySettings = displaySettingsContent?.value_json && typeof displaySettingsContent.value_json === "object" && !Array.isArray(displaySettingsContent.value_json)
    ? displaySettingsContent.value_json as Partial<ProductDisplaySettings>
    : {};
  const productDisplaySettings = { ...DEFAULT_PRODUCT_DISPLAY_SETTINGS, ...rawProductDisplaySettings };

  const orderedProductMedia = (product.product_media || []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const media = await Promise.all(orderedProductMedia.map(async (item) => {
    let signedUrl: string | null = null;
    let posterSignedUrl: string | null = null;
    try {
      const url = new URL(item.storage_path);
      if (url.protocol === "https:" && url.hostname === "images.unsplash.com") signedUrl = url.toString();
    } catch {
      const { data } = await admin.storage.from("product-media").createSignedUrl(item.storage_path, 60 * 30);
      signedUrl = data?.signedUrl || null;
    }
    if (!signedUrl && !item.storage_path.startsWith("https://")) {
      const { data } = await admin.storage.from("product-media").createSignedUrl(item.storage_path, 60 * 30);
      signedUrl = data?.signedUrl || null;
    }
    if (item.poster_storage_path) {
      const { data } = await admin.storage.from("product-media").createSignedUrl(item.poster_storage_path, 60 * 30);
      posterSignedUrl = data?.signedUrl || null;
    }
    return { ...item, signedUrl, posterSignedUrl, mediaType: item.media_type === "video" ? "video" : "image" };
  }));
  const variants = product.product_variants || [];
  const existingVariants = variants.map((variant) => {
    const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
    return {
      id: variant.id,
      sku: variant.sku,
      sizeLabel: variant.size_label || "",
      colorName: variant.color_name,
      colorCode: variant.color_code,
      quantityOnHand: stock?.quantity_on_hand ?? 0,
      quantityReserved: stock?.quantity_reserved ?? 0,
      availableQuantity: stock ? stock.quantity_on_hand - stock.quantity_reserved : 0,
      isActive: variant.is_active
    };
  });
  const sizeMatrixSources = existingVariants.filter((variant) => {
    const label = variant.sizeLabel;
    const hasCombinedSizeLabel = label.includes(",") || label.includes(";") || label.includes(String.fromCharCode(10)) || label.includes(String.fromCharCode(13));
    return hasCombinedSizeLabel && variant.quantityReserved === 0 && Boolean(variant.colorName);
  });
  const categoryRecords = (categories || []) as Array<{ id: string; name: string; slug: string; parent_id: string | null; is_active: boolean; sort_order: number }>;
  const categoryOptions = categoryRecords.map((item) => ({ id: item.id, name: item.name, slug: item.slug, parentId: item.parent_id, isActive: item.is_active }));
  const guideValue = sizeGuideContent?.value_json && typeof sizeGuideContent.value_json === "object" && !Array.isArray(sizeGuideContent.value_json)
    ? sizeGuideContent.value_json as Record<string, unknown> : {};
  const guideRecords = guideValue.guides && typeof guideValue.guides === "object" && !Array.isArray(guideValue.guides)
    ? guideValue.guides as Record<string, unknown> : {};
  const enabledSizeGuides = Object.entries(guideRecords).flatMap(([slug, rawGuide]) => {
    if (!rawGuide || typeof rawGuide !== "object" || Array.isArray(rawGuide)) return [];
    const guide = rawGuide as Record<string, unknown>;
    if (guide.enabled !== true) return [];
    const linkedCategorySlug = typeof guide.category_slug === "string" ? guide.category_slug : slug;
    const category = categoryRecords.find((item) => item.slug === linkedCategorySlug);
    const parent = category ? categoryRecords.find((item) => item.id === category.parent_id) : null;
    const groupLabel = parent?.slug === "bottoms" || guide.group === "bottoms"
      ? "BOTTOMS"
      : parent?.slug === "tops" || guide.group === "tops"
        ? "TOPS"
        : "CUSTOM";
    return [{
      slug,
      title: typeof guide.title === "string" ? guide.title : (category?.name || groupLabel + " Size Guide"),
      categoryName: category?.name || (typeof guide.category_name === "string" ? guide.category_name : groupLabel),
      groupLabel
    }];
  });
  const mediaColourOptions = Array.from(new Map(existingVariants.filter((item) => item.colorName).map((item) => {
    const colorName = item.colorName as string;
    const photoCount = media.filter((entry) => entry.media_role !== "zoom"
      && (!entry.variant_id || variants.find((variant) => variant.id === entry.variant_id)?.color_name === colorName)).length;
    return [colorName, { id: item.id, label: colorName + " · " + photoCount + " photos", photoCount }];
  })).values());
  const categoryForProduct = categoryRecords.find((item) => item.id === product.category_id);
  const availableSizeGuideSlugs = new Set(enabledSizeGuides.map((guide) => guide.slug));
  const defaultSizeGuideSlug = product.size_guide_slug && availableSizeGuideSlugs.has(product.size_guide_slug)
    ? product.size_guide_slug
    : "";
  const homepageBlocks = normalizeHomepageBlocks(homepageContent?.value_json);
  const productTitles = new Map((placementProducts || []).map((item) => [item.slug, item.title]));
  const selectedPiecesPosition = homepageBlocks.selectedPieces.productSlugs.findIndex((slug) => slug === product.slug);
  const spotlightPosition = homepageBlocks.spotlights.productSlugs.findIndex((slug) => slug === product.slug);
  const placementLabel = (slug: string) => slug ? productTitles.get(slug) || slug : "Available";
  const activeVariantCount = variants.filter((variant) => variant.is_active).length;
  const availableStock = existingVariants.reduce((total, variant) => total + Math.max(0, variant.availableQuantity), 0);
  const cardImageCount = media.filter((item) => item.mediaType === "image" && item.media_role !== "zoom").length;
  const readiness = [
    { label: "Product details", ready: Boolean(product.title.trim() && product.slug.trim() && product.category_id && product.base_price_minor >= 0), detail: "Name, category and price" },
    { label: "Sizes & colours", ready: activeVariantCount > 0, detail: activeVariantCount ? activeVariantCount + " active size variant(s)" : "Add each colour and size separately" },
    { label: "Product photos", ready: cardImageCount > 0, detail: cardImageCount ? cardImageCount + " card/gallery image(s)" : "Add at least one product image" }
  ];
  const readinessComplete = readiness.filter((item) => item.ready).length;

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PRODUCT CATALOG / EDIT</p><h1>{product.title}</h1>
        <p>Update product details, variants, gallery and availability.</p></div>
      <div className="admin-product-heading-actions">
        <Link className="button button--secondary" href={product.status === "published" ? "/products/" + product.slug : "/admin/products/" + product.id + "/preview"} target="_blank" rel="noreferrer">Preview product ↗</Link>
        <Link className="button button--secondary" href={"/admin/inventory/volumes?productId=" + product.id}>Receive stock</Link>
        <Link className="button button--secondary" href="/admin/inventory">Manage inventory</Link>
        <Link className="button button--secondary" href="/admin/products">Back to products</Link>
      </div>
    </header>

    <section className="admin-product-readiness" aria-label="Product readiness">
      {queryParams.error === "readiness" && <p className="auth-message auth-message--error admin-action-feedback" role="alert">This product is still a draft. Before publishing, add at least one active size/colour variant, one product image and an active sub-category. Sold-out stock is allowed, but make sure the quantity is correct.</p>}
      <div className="admin-product-readiness__heading">
        <div><p className="eyebrow">PUBLISHING CHECK</p><strong>{readinessComplete} of {readiness.length} essentials complete</strong></div>
        <span className={readinessComplete === readiness.length ? "is-ready" : "is-review"}>{readinessComplete === readiness.length ? "Ready for preview" : "Needs attention"}</span>
      </div>
      <div className="admin-product-readiness__items">
        {readiness.map((item) => <div className="admin-product-readiness__item" key={item.label}>
          <span className={item.ready ? "is-ready" : "is-review"} aria-hidden="true">{item.ready ? "✓" : "!"}</span>
          <div><strong>{item.label}</strong><small>{item.detail}</small></div>
        </div>)}
      </div>
      <p>Available stock: <strong>{availableStock.toLocaleString("en-PK")} units</strong>. A published product can stay visible when sold out; customers will see its current stock status.</p>
    </section>

    <div className="admin-product-editor-shell">
      <div className="admin-product-editor-main">
    <section className="admin-settings-panel" id="product-details">
      <div className="admin-panel-heading"><div><p className="eyebrow">PRODUCT DETAILS</p><h2>Core information</h2>
        <p>Prices are stored as integer minor units (PKR × 100).</p></div>
        <span className={"admin-status-pill " + (product.status === "published" ? "is-published" : "")}>{product.status}</span>
      </div>
      {canManage ? <form action={updateProduct} className="admin-form-grid">
        <input type="hidden" name="productId" value={product.id} />
        <label className="admin-field"><span>Product title</span><input name="title" required maxLength={160} defaultValue={product.title} /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={product.slug} /></label>
        <label className="admin-field"><span>Sale price (PKR)</span><input name="price" type="number" min="0" max="10000000" step="0.01" required defaultValue={(product.base_price_minor / 100).toFixed(2)} /></label>
        <label className="admin-field"><span>Original price (PKR, optional)</span><input name="compareAtPrice" type="number" min="0" max="10000000" step="0.01" defaultValue={product.compare_at_price_minor === null ? "" : (product.compare_at_price_minor / 100).toFixed(2)} /></label>
        <AdminProductCategoryFields categories={categoryOptions} defaultCategoryId={product.category_id || ""} />
        <label className="admin-field"><span>Product type</span><select name="productType" defaultValue={product.product_type || "styles"}><option value="stuff">Stuff</option><option value="styles">Styles</option><option value="variant">Variant</option></select></label>
        <label className="admin-field"><span>Size chart</span><select name="sizeGuideSlug" defaultValue={defaultSizeGuideSlug}><option value="">Use selected sub-category chart automatically</option>{enabledSizeGuides.map((guide) => <option key={guide.slug} value={guide.slug}>{guide.groupLabel} · {guide.categoryName} · {guide.title}</option>)}</select><small>Choose the exact chart for this product. Create and manage reusable charts in Site Settings → Category Size Guides.</small></label>
        <label className="admin-field"><span>Material / fabric</span><input name="material" maxLength={120} defaultValue={product.material || ""} /></label>
        <label className="admin-field"><span>Fit</span><input name="fit" maxLength={120} defaultValue={product.fit || ""} /></label>
        <label className="admin-field"><span>Season</span><input name="season" list="naffeez-season-options-edit" maxLength={120} defaultValue={product.season || ""} placeholder="Winter, summer, seasonal…" /></label>
        <datalist id="naffeez-season-options-edit"><option value="Winter" /><option value="Summer" /><option value="Seasonal" /><option value="All season" /><option value="Spring" /><option value="Autumn" /></datalist>
        <label className="admin-field"><span>Audience</span><select name="audience" defaultValue={product.audience || "men"}><option value="men">Men</option><option value="unisex">Unisex</option><option value="women">Women</option><option value="kids">Kids</option><option value="all">All audiences</option></select></label>
        <label className="admin-field"><span>Publication status</span><select name="status" defaultValue={product.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="admin-field admin-field--wide"><span>Description</span><textarea name="description" rows={5} maxLength={12000} defaultValue={product.description || ""} /></label>
        <fieldset className="admin-product-display-options admin-field--wide">
          <legend>Customer-facing information</legend>
          <p>Select which details customers should see. Colour and size choices remain available whenever needed for purchasing.</p>
          <div className="admin-product-display-options__grid">
            <label className="admin-checkbox"><input type="checkbox" name="showDescription" defaultChecked={productDisplaySettings.showDescription} /> Show product description</label>
            <label className="admin-checkbox"><input type="checkbox" name="showFit" defaultChecked={productDisplaySettings.showFit} /> Show fit information</label>
            <label className="admin-checkbox"><input type="checkbox" name="showFabric" defaultChecked={productDisplaySettings.showFabric} /> Show fabric / material details</label>
            <label className="admin-checkbox"><input type="checkbox" name="showSeason" defaultChecked={productDisplaySettings.showSeason} /> Show season information</label>
            <label className="admin-checkbox"><input type="checkbox" name="showSizeGuide" defaultChecked={productDisplaySettings.showSizeGuide} /> Show size guide link</label>
            <label className="admin-checkbox"><input type="checkbox" name="showDeliveryReturns" defaultChecked={productDisplaySettings.showDeliveryReturns} /> Show delivery & returns information</label>
          </div>
        </fieldset>
        <button className="button button--primary" type="submit">Save product details</button>
        {queryParams.error === "product" && <p className="auth-message auth-message--error admin-action-feedback" id="product-details-feedback" role="alert">Product changes were not saved. Check the highlighted fields and try again.</p>}
        {queryParams.error && ["compare-price","category-environment","size-guide","save","display-settings"].includes(queryParams.error) && <p className="auth-message auth-message--error admin-action-feedback" id="product-details-feedback" role="alert">{queryParams.error === "compare-price" ? "Original price must be greater than the sale price." : queryParams.error === "category-environment" ? "Choose an active sub-category belonging to TOPS or BOTTOMS." : queryParams.error === "size-guide" ? "Choose an enabled size chart." : queryParams.error === "display-settings" ? "Product details were saved, but the display choices could not be saved. Please retry." : "Product details could not be saved. Check the form and try again."}</p>}
        {(queryParams.created || queryParams.updated) && <p className="auth-message auth-message--success admin-action-feedback" id="product-details-feedback" role="status">{queryParams.created ? "Product created successfully as a draft. Add its sizes, stock and photos before publishing." : "Product details and customer-facing display settings saved successfully. Current status: " + product.status + "."}</p>}

      </form> : <p>You have read-only access to this product.</p>}
    </section>

    <section className="admin-settings-panel" id="product-variants">
      <div className="admin-panel-heading"><div><p className="eyebrow">VARIANTS</p><h2>Sizes, colours and SKUs</h2>
        <p>Each variant has its own stock level and optional price override.</p></div></div>
      {!variants.some((variant) => variant.is_active) && <p className="auth-message auth-message--error" role="status">No colour/size variants exist for this product. This is why the storefront shows Out of stock and Add to Bag is disabled. Add the product colours and size quantities below.</p>}
      {variants.length > 0 && <div className="admin-variant-list">
        {variants.map((variant) => {
          const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
          return <div className="admin-variant-card" key={variant.id}>
            {canManage ? <form action={updateProductVariant} className="admin-form-grid">
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="variantId" value={variant.id} />
              <label className="admin-field"><span>SKU</span><input name="sku" defaultValue={variant.sku || ""} maxLength={80} /></label>
              <label className="admin-field"><span>Size</span><input name="sizeLabel" defaultValue={variant.size_label || ""} maxLength={40} placeholder="One size per variant, e.g. M" required /></label>
              <label className="admin-field"><span>Colour</span><input name="colorName" defaultValue={variant.color_name || ""} maxLength={80} /></label>
              <label className="admin-field"><span>Colour code</span><input name="colorCode" defaultValue={variant.color_code || ""} placeholder="#111111" maxLength={16} /></label>
              <label className="admin-field"><span>Price override (PKR, optional)</span><input name="priceOverride" type="number" min="0" max="10000000" step="0.01" defaultValue={variant.price_override_minor === null ? "" : (variant.price_override_minor / 100).toFixed(2)} /></label>
              <div className="admin-inline-meta">
                <span>On hand: <strong>{stock?.quantity_on_hand ?? 0}</strong></span>
                <span>Reserved: <strong>{stock?.quantity_reserved ?? 0}</strong></span>
                <span>Available: <strong>{stock ? stock.quantity_on_hand - stock.quantity_reserved : 0}</strong></span>
                <span>Gallery media: <strong>{media.filter((item) => item.media_role !== "zoom" && (!item.variant_id || variants.find((candidate) => candidate.id === item.variant_id)?.color_name === variant.color_name)).length}</strong></span>
              </div>
              <button className="button button--secondary" type="submit">Save variant details</button>
            </form> : <div><strong>{variant.sku || "No SKU"}</strong><span>{variant.size_label || "No size"} / {variant.color_name || "No colour"}</span></div>}
            <div className="admin-table-actions">
              <span className={"admin-status-pill " + (variant.is_active ? "is-published" : "")}>{variant.is_active ? "Active" : "Disabled"}</span>
              {canManage && <form action={setProductVariantActive}>
                <input type="hidden" name="productId" value={product.id} />
                <input type="hidden" name="variantId" value={variant.id} />
                <input type="hidden" name="active" value={String(!variant.is_active)} />
                <button className="text-action" type="submit">{variant.is_active ? "Disable" : "Activate"}</button>
              </form>}
            </div>
          </div>;
        })}
      </div>}
      {canManage && <AdminProductSizeMatrix productId={product.id} existingVariants={existingVariants} sourceVariants={sizeMatrixSources} canManageInventory={hasAdminPermission(role, "inventory.manage")} />}
      {queryParams.error && (["variant-size","variant","variant-save","variant-stock","size-matrix","size-matrix-duplicate"].includes(queryParams.error) || queryParams.error === "variant-exists") && <p className="auth-message auth-message--error admin-action-feedback" id="product-variants-feedback" role="alert">{queryParams.matrixReason || "Check the colour, individual sizes, SKU values and stock quantities, then retry."}</p>}
      {(queryParams["variant-created"] || queryParams["variant-updated"] || queryParams["size-matrix-created"]) && <p className="auth-message auth-message--success admin-action-feedback" id="product-variants-feedback" role="status">{queryParams["size-matrix-created"] ? "Size variants and stock quantities saved." : "Variant details saved."}</p>}

    </section>

    <section className="admin-settings-panel" id="product-gallery">
      <div className="admin-panel-heading"><div><p className="eyebrow">PRODUCT GALLERY</p><h2>Product images and videos</h2>
        <p>Images and MP4/WebM videos are stored in the private product-media bucket and served through signed URLs. You can upload files or import public Google Drive, Pixabay, Pexels and direct media URLs. For product cards, choose which image is the main image and which is shown on hover.</p></div></div>
      <p className="form-note">Upload or import around 7–10 clear photos for each colour. Assign each batch to its colour; shared photos appear with every colour. Card image order remains separate from the colour-specific detail gallery.</p>
      {canManage && mediaColourOptions.length > 0 && media.some((item) => !item.variant_id) && <form action={setProductMediaGalleryColour} className="admin-media-gallery-bulk">
        <input type="hidden" name="productId" value={product.id} />
        <input type="hidden" name="mediaId" value="all-shared" />
        <label className="admin-field"><span>Assign all shared photos to one colour</span><select name="variantId" required defaultValue=""><option value="">Choose colour</option>{mediaColourOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <p className="admin-field-help">This moves every photo currently marked Shared into the selected colour gallery. Existing colour-specific galleries are unchanged.</p>
        <button className="button button--secondary" type="submit">Assign all shared photos</button>
      </form>}
      {media.length ? <div className="admin-media-grid">
        {media.map((item) => {
          const cardImages = media.filter((entry) => entry.mediaType === "image" && entry.media_role !== "zoom");
          const cardImageIndex = item.mediaType === "image" && item.media_role !== "zoom" ? cardImages.findIndex((entry) => entry.id === item.id) : -1;
          return <article key={item.id} className="admin-media-card">
            {item.signedUrl ? (item.mediaType === "video" ? <video controls playsInline preload="metadata" poster={item.posterSignedUrl || undefined} className="admin-media-preview"><source src={item.signedUrl} type={item.storage_path.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4"} /></video> : <Image src={item.signedUrl} alt={item.alt_text || product.title} width={720} height={900} unoptimized />) : <div className="admin-media-placeholder">Media unavailable</div>}
            <div><strong>{item.alt_text || product.title}</strong><small>{item.mediaType} · {item.source_provider} · order {item.sort_order} · {item.variant_id ? (variants.find((variant) => variant.id === item.variant_id)?.color_name || "Variant gallery") : "Shared gallery"}</small>
              {cardImageIndex === 0 && <span className="admin-status-pill is-published">Card main image</span>}
              {cardImageIndex === 1 && <span className="admin-status-pill is-published">Card hover image</span>}
              {cardImageIndex > 1 && <span className="admin-status-pill">Detail gallery image</span>}
            </div>
            {canManage && cardImageIndex >= 0 && <div className="admin-media-card__card-order">
              <form action={setProductMediaCardOrder}>
                <input type="hidden" name="productId" value={product.id} />
                <input type="hidden" name="mediaId" value={item.id} />
                <input type="hidden" name="role" value="main" />
                <button className="text-action" type="submit" disabled={cardImageIndex === 0}>Set as main</button>
              </form>
              <form action={setProductMediaCardOrder}>
                <input type="hidden" name="productId" value={product.id} />
                <input type="hidden" name="mediaId" value={item.id} />
                <input type="hidden" name="role" value="hover" />
                <button className="text-action" type="submit" disabled={cardImageIndex === 1 || cardImages.length < 2}>Set as hover</button>
              </form>
            </div>}
            {canManage && <form action={setProductMediaGalleryColour} className="admin-media-card__gallery-form">
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="mediaId" value={item.id} />
              <label className="admin-field"><span>Gallery assignment</span><select name="variantId" defaultValue={item.variant_id || ""}>
                <option value="">Shared product gallery</option>
                {mediaColourOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select></label>
              <button className="text-action" type="submit">Save gallery assignment</button>
            </form>}
            {canManage && <form action={deleteProductMedia}>
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="mediaId" value={item.id} />
              <button className="text-action text-action--danger" type="submit">Remove media</button>
            </form>}
          </article>;
        })}
      </div> : <div className="empty-state"><p>No gallery images uploaded yet.</p></div>}
      {canManage && <div className="admin-media-upload-grid">
        <form action={uploadProductMedia} className="admin-media-upload-card" encType="multipart/form-data">
          <input type="hidden" name="productId" value={product.id} />
          <label className="admin-field"><span>Gallery colour</span><select name="variantId" defaultValue=""><option value="">Shared product gallery</option>{mediaColourOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select><small>Choose a colour to show these images when customers select that swatch. Shared gallery images appear for every colour.</small></label>
          <p className="eyebrow">FROM YOUR DEVICE</p>
          <h3>Upload images and videos</h3>
          <label className="admin-field"><span>Select up to 10 files</span><input name="files" type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm" multiple required /></label>
          <label className="admin-field"><span>Shared media alt text</span><input name="altText" maxLength={240} defaultValue={product.title} /></label>
          <p className="admin-field-help">Images: JPEG, PNG, WebP or AVIF, up to 8 MB each. Videos: MP4 or WebM, up to 25 MB each. Maximum 40 MB per batch.</p>
          <button className="button button--primary" type="submit">Upload selected media</button>
        </form>
        {/* FROM GOOGLE DRIVE OR PUBLIC URL. Google Drive files are shared as Anyone with the link · Viewer. Paste one file or media-page URL per line. Pixabay/Pexels page exposing a downloadable file. Maximum 40 MB total per batch. */}
        <AdminProductMediaUrlImporter
          productId={product.id}
          productTitle={product.title}
          variantOptions={mediaColourOptions}
          action={importProductMediaFromUrls}
          clearDraft={Boolean(queryParams["media-added"])}
        />
      </div>}
      {queryParams.error && ["media-import","media-size","media-type","media-save","media-links","media","media-hover-needs-two","media-order","media-colour"].includes(queryParams.error) && <p className="auth-message auth-message--error admin-action-feedback" id="product-gallery-feedback" role="alert">{queryParams.mediaReason || "Media could not be saved. Check the file type, size, colour assignment and URL permissions, then retry."}</p>}
      {(queryParams["media-added"] || queryParams["media-order-updated"] || queryParams["media-colour-updated"]) && <p className="auth-message auth-message--success admin-action-feedback" id="product-gallery-feedback" role="status">{queryParams["media-added"] ? queryParams["media-added"] + " media file(s) added." : queryParams["media-colour-updated"] ? queryParams["media-colour-updated"] + " photo(s) reassigned." : "Photo order saved."}</p>}

    </section>

    <section className="admin-settings-panel" id="homepage-placements">
      <div className="admin-panel-heading"><div><p className="eyebrow">STOREFRONT PLACEMENT</p><h2>Where this product appears</h2>
        <p>Choose the homepage locations for this product. Occupied positions are protected. Moving this product changes only its own position and never shifts another product.</p></div></div>
      {product.status !== "published" && <p className="form-note">Publish this product before assigning new homepage placements. Existing placements can still be removed.</p>}
      {canManage ? <form action={updateProductHomepagePlacements} className="admin-form-grid admin-product-placement-form">
        <input type="hidden" name="productId" value={product.id} />
        <label className="admin-field"><span>Selected Pieces · carousel position</span>
          <select name="selectedPiecesPosition" defaultValue={selectedPiecesPosition >= 0 ? String(selectedPiecesPosition + 1) : ""}>
            <option value="">Not shown in this carousel</option>
            {Array.from({ length: 8 }, (_, index) => {
              const occupant = homepageBlocks.selectedPieces.productSlugs[index] || "";
              const disabled = Boolean(occupant && occupant !== product.slug);
              return <option key={index} value={String(index + 1)} disabled={disabled}>Position {index + 1} · {occupant === product.slug ? "This product" : placementLabel(occupant)}</option>;
            })}
          </select>
        </label>
        <label className="admin-field"><span>Product spotlights · position</span>
          <select name="spotlightsPosition" defaultValue={spotlightPosition >= 0 ? String(spotlightPosition + 1) : ""}>
            <option value="">Not shown in spotlights</option>
            {Array.from({ length: 3 }, (_, index) => {
              const occupant = homepageBlocks.spotlights.productSlugs[index] || "";
              const disabled = Boolean(occupant && occupant !== product.slug);
              return <option key={index} value={String(index + 1)} disabled={disabled}>Spotlight {index + 1} · {occupant === product.slug ? "This product" : placementLabel(occupant)}</option>;
            })}
          </select>
        </label>
        <div className="admin-product-placement-options">
          <label className="admin-checkbox"><input type="checkbox" name="productStudioEnabled" defaultChecked={homepageBlocks.productStudio.productSlug === product.slug} disabled={Boolean(homepageBlocks.productStudio.productSlug && homepageBlocks.productStudio.productSlug !== product.slug) || (product.status !== "published" && homepageBlocks.productStudio.productSlug !== product.slug)} /> Feature in Product Studio {homepageBlocks.productStudio.productSlug && homepageBlocks.productStudio.productSlug !== product.slug ? "· occupied by " + placementLabel(homepageBlocks.productStudio.productSlug) : ""}</label>
          <label className="admin-checkbox"><input type="checkbox" name="editorialLeftEnabled" defaultChecked={homepageBlocks.editorialLeft.productSlug === product.slug} disabled={Boolean(homepageBlocks.editorialLeft.productSlug && homepageBlocks.editorialLeft.productSlug !== product.slug) || (product.status !== "published" && homepageBlocks.editorialLeft.productSlug !== product.slug)} /> Feature in Editorial · left {homepageBlocks.editorialLeft.productSlug && homepageBlocks.editorialLeft.productSlug !== product.slug ? "· occupied by " + placementLabel(homepageBlocks.editorialLeft.productSlug) : ""}</label>
          <label className="admin-checkbox"><input type="checkbox" name="editorialRightEnabled" defaultChecked={homepageBlocks.editorialRight.productSlug === product.slug} disabled={Boolean(homepageBlocks.editorialRight.productSlug && homepageBlocks.editorialRight.productSlug !== product.slug) || (product.status !== "published" && homepageBlocks.editorialRight.productSlug !== product.slug)} /> Feature in Editorial · right {homepageBlocks.editorialRight.productSlug && homepageBlocks.editorialRight.productSlug !== product.slug ? "· occupied by " + placementLabel(homepageBlocks.editorialRight.productSlug) : ""}</label>
        </div>
        <p className="admin-field-help">Each location is independent. Leave a location unassigned to keep this product out of it. To free an occupied slot, open the product currently assigned there and remove its placement first.</p>
        <button className="button button--primary" type="submit">Save this product’s placements</button>
        {queryParams["placement-error"] && <p className="auth-message auth-message--error admin-action-feedback" id="homepage-placements-feedback" role="alert">{queryParams["placement-error"] === "occupied" ? "That position is already assigned. Choose an available slot." : queryParams["placement-error"] === "publish-first" ? "Publish this product before assigning homepage placements." : "Homepage placements could not be saved. Please retry."}</p>}
        {queryParams["placements-updated"] && <p className="auth-message auth-message--success admin-action-feedback" id="homepage-placements-feedback" role="status">Homepage placements saved. Other products’ positions were preserved.</p>}

      </form> : <p>You have read-only access to homepage placements.</p>}
    </section>


    {canManage && <section className="admin-settings-panel admin-danger-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">DANGER ZONE</p><h2>Delete product</h2>
        <p>Products with inventory movement history cannot be deleted. Archive those products instead to preserve history.</p></div></div>
      <form action={deleteProduct}>
        <input type="hidden" name="productId" value={product.id} />
        <button className="button button--secondary" type="submit">Delete product permanently</button>
      </form>
    </section>}
      </div>
      <aside className="admin-product-editor-aside">
        <nav className="admin-product-workflow-nav" aria-label="Product management steps">
          <a href="#product-details"><span>01</span><span><strong>Product details</strong><small>Name, category and customer display</small></span></a>
          <a href="#product-variants"><span>02</span><span><strong>Sizes & stock</strong><small>Colours, size matrix and SKUs</small></span></a>
          <a href="#product-gallery"><span>03</span><span><strong>Product photos</strong><small>Gallery, main image and video</small></span></a>
          <a href="#homepage-placements"><span>04</span><span><strong>Homepage locations</strong><small>Feature and campaign positions</small></span></a>
        </nav>
        <div className="admin-product-editor-tip"><strong>Before publishing</strong><p>Check every size, enter real stock, choose a clear main photo and preview the customer page.</p></div>
      </aside>
    </div>
  </div>;
}
