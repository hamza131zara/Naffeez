import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import {
  createProductVariant,
  deleteProduct,
  deleteProductMedia,
  setProductVariantActive,
  updateProduct,
  updateProductVariant,
  uploadProductMedia,
  importProductMediaFromUrls
} from "../actions";

export const metadata = { title: "Edit Product" };

type RouteParams = Promise<{ productId: string }>;

export default async function AdminProductDetailPage({ params, searchParams }: {
  params: RouteParams;
  searchParams: Promise<{ error?: string; mediaReason?: string; created?: string; updated?: string; "variant-created"?: string; "media-added"?: string }>;
}) {
  const { productId } = await params;
  const { role } = await requireAdminPermission("products.view");
  const canManage = hasAdminPermission(role, "products.manage");
  const queryParams = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound();

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: product }, { data: categories }] = await Promise.all([
    admin.from("products")
      .select("id,title,slug,description,status,base_price_minor,compare_at_price_minor,category_id,material,fit,season,audience,published_at,product_variants(id,sku,size_label,color_name,color_code,price_override_minor,is_active,inventory_levels(variant_id,quantity_on_hand,quantity_reserved,low_stock_threshold,is_in_stock)),product_media(id,storage_path,alt_text,sort_order,media_role,media_type,poster_storage_path,source_provider,zoom_storage_path,detail_label)")
      .eq("id", productId)
      .eq("deployment_environment", environment)
      .maybeSingle(),
    admin.from("categories").select("id,name,is_active").eq("deployment_environment", environment).order("sort_order", { ascending: true })
  ]);
  if (!product) notFound();

  const media = await Promise.all((product.product_media || []).map(async (item) => {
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

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PRODUCT CATALOG / EDIT</p><h1>{product.title}</h1>
        <p>Update product details, variants, gallery and availability.</p></div>
      <Link className="button button--secondary" href="/admin/products">Back to products</Link>
    </header>

    {queryParams.error && <p className="auth-message auth-message--error" role="alert">
      {queryParams.error === "media-import" ? <><span>One or more media links could not be imported.</span><br /><strong>Import details:</strong> {queryParams.mediaReason || "Check the public file URL, sharing permissions, supported media type and size."}</>
        : queryParams.error === "media-size" ? "Media size limit exceeded: images up to 8 MiB, videos up to 25 MiB, and up to 40 MiB total per batch."
        : queryParams.error === "media-type" ? "Unsupported media. Use JPEG, PNG, WebP, AVIF, MP4 or WebM files."
        : queryParams.error === "media-save" ? "The files were validated but could not be saved to Naffeez storage. Please retry or contact the administrator."
        : queryParams.error === "media-links" ? "Add between 1 and 10 public media URLs, one per line."
        : queryParams.error === "media" ? "Select between 1 and 10 supported image or video files."
        : "The last operation could not be completed (" + queryParams.error + ")."}
    </p>}
    {(queryParams.created || queryParams.updated || queryParams["variant-created"] || queryParams["media-added"]) && <p className="auth-message auth-message--success" role="status">Product changes saved.</p>}

    <section className="admin-settings-panel">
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
        <label className="admin-field"><span>Category</span><select name="categoryId" defaultValue={product.category_id || ""}><option value="">No category</option>{(categories || []).map((category) => <option key={category.id} value={category.id} disabled={!category.is_active}>{category.name}{category.is_active ? "" : " (hidden)"}</option>)}</select></label>
        <label className="admin-field"><span>Material / fabric</span><input name="material" maxLength={120} defaultValue={product.material || ""} /></label>
        <label className="admin-field"><span>Fit</span><input name="fit" maxLength={120} defaultValue={product.fit || ""} /></label>
        <label className="admin-field"><span>Season</span><input name="season" list="naffeez-season-options-edit" maxLength={120} defaultValue={product.season || ""} placeholder="Winter, summer, seasonal…" /></label>
        <datalist id="naffeez-season-options-edit"><option value="Winter" /><option value="Summer" /><option value="Seasonal" /><option value="All season" /><option value="Spring" /><option value="Autumn" /></datalist>
        <label className="admin-field"><span>Audience</span><select name="audience" defaultValue={product.audience || "men"}><option value="men">Men</option><option value="unisex">Unisex</option><option value="women">Women</option><option value="kids">Kids</option><option value="all">All audiences</option></select></label>
        <label className="admin-field"><span>Publication status</span><select name="status" defaultValue={product.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="admin-field admin-field--wide"><span>Description</span><textarea name="description" rows={5} maxLength={12000} defaultValue={product.description || ""} /></label>
        <button className="button button--primary" type="submit">Save product details</button>
      </form> : <p>You have read-only access to this product.</p>}
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">VARIANTS</p><h2>Sizes, colours and SKUs</h2>
        <p>Each variant has its own stock level and optional price override.</p></div></div>
      {variants.length ? <div className="admin-variant-list">
        {variants.map((variant) => {
          const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
          return <div className="admin-variant-card" key={variant.id}>
            {canManage ? <form action={updateProductVariant} className="admin-form-grid">
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="variantId" value={variant.id} />
              <label className="admin-field"><span>SKU</span><input name="sku" defaultValue={variant.sku || ""} maxLength={80} /></label>
              <label className="admin-field"><span>Size</span><input name="sizeLabel" defaultValue={variant.size_label || ""} maxLength={40} /></label>
              <label className="admin-field"><span>Colour</span><input name="colorName" defaultValue={variant.color_name || ""} maxLength={80} /></label>
              <label className="admin-field"><span>Colour code</span><input name="colorCode" defaultValue={variant.color_code || ""} placeholder="#111111" maxLength={16} /></label>
              <label className="admin-field"><span>Price override (PKR, optional)</span><input name="priceOverride" type="number" min="0" max="10000000" step="0.01" defaultValue={variant.price_override_minor === null ? "" : (variant.price_override_minor / 100).toFixed(2)} /></label>
              <div className="admin-inline-meta">
                <span>On hand: <strong>{stock?.quantity_on_hand ?? 0}</strong></span>
                <span>Reserved: <strong>{stock?.quantity_reserved ?? 0}</strong></span>
                <span>Available: <strong>{stock ? stock.quantity_on_hand - stock.quantity_reserved : 0}</strong></span>
              </div>
              <button className="button button--secondary" type="submit">Save variant</button>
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
      </div> : <div className="empty-state"><p>No variants have been created for this product yet.</p></div>}

      {canManage && <form action={createProductVariant} className="admin-form-grid admin-add-variant">
        <input type="hidden" name="productId" value={product.id} />
        <h3 className="admin-form-heading">Add a variant</h3>
        <label className="admin-field"><span>SKU</span><input name="sku" maxLength={80} /></label>
        <label className="admin-field"><span>Size</span><input name="sizeLabel" maxLength={40} placeholder="S, M, L, XL…" /></label>
        <label className="admin-field"><span>Colour</span><input name="colorName" maxLength={80} /></label>
        <label className="admin-field"><span>Colour code</span><input name="colorCode" maxLength={16} placeholder="#111111" /></label>
        <label className="admin-field"><span>Price override (PKR, optional)</span><input name="priceOverride" type="number" min="0" step="0.01" /></label>
        <label className="admin-field"><span>Opening stock</span><input name="initialStock" type="number" min="0" step="1" defaultValue="0" /></label>
        <button className="button button--primary" type="submit">Add variant</button>
      </form>}
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">PRODUCT GALLERY</p><h2>Product images and videos</h2>
        <p>Images and MP4/WebM videos are stored in the private product-media bucket and served through signed URLs. You can upload files or import public Google Drive, Pixabay, Pexels and direct media URLs.</p></div></div>
      {media.length ? <div className="admin-media-grid">
        {media.map((item) => <article key={item.id} className="admin-media-card">
          {item.signedUrl ? (item.mediaType === "video" ? <video controls playsInline preload="metadata" poster={item.posterSignedUrl || undefined} className="admin-media-preview"><source src={item.signedUrl} type={item.storage_path.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4"} /></video> : <Image src={item.signedUrl} alt={item.alt_text || product.title} width={720} height={900} unoptimized />) : <div className="admin-media-placeholder">Media unavailable</div>}
          <div><strong>{item.alt_text || product.title}</strong><small>{item.mediaType} · {item.source_provider} · order {item.sort_order}</small></div>
          {canManage && <form action={deleteProductMedia}>
            <input type="hidden" name="productId" value={product.id} />
            <input type="hidden" name="mediaId" value={item.id} />
            <button className="text-action text-action--danger" type="submit">Remove media</button>
          </form>}
        </article>)}
      </div> : <div className="empty-state"><p>No gallery images uploaded yet.</p></div>}
      {canManage && <div className="admin-media-upload-grid">
        <form action={uploadProductMedia} className="admin-media-upload-card" encType="multipart/form-data">
          <input type="hidden" name="productId" value={product.id} />
          <p className="eyebrow">FROM YOUR DEVICE</p>
          <h3>Upload images and videos</h3>
          <label className="admin-field"><span>Select up to 10 files</span><input name="files" type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm" multiple required /></label>
          <label className="admin-field"><span>Shared media alt text</span><input name="altText" maxLength={240} defaultValue={product.title} /></label>
          <p className="admin-field-help">Images: JPEG, PNG, WebP or AVIF, up to 8 MB each. Videos: MP4 or WebM, up to 25 MB each. Maximum 40 MB per batch.</p>
          <button className="button button--primary" type="submit">Upload selected media</button>
        </form>
        <form action={importProductMediaFromUrls} className="admin-media-upload-card">
          <input type="hidden" name="productId" value={product.id} />
          <p className="eyebrow">FROM GOOGLE DRIVE OR PUBLIC URL</p>
          <h3>Import images and videos</h3>
          <label className="admin-field"><span>Paste one file or media-page URL per line</span><textarea name="urls" rows={4} required placeholder={"https://drive.google.com/file/d/…/view\nhttps://cdn.pixabay.com/video/…mp4\nhttps://www.pexels.com/video/…"} /></label>
          <label className="admin-field"><span>Shared media alt text</span><input name="altText" maxLength={240} defaultValue={product.title} /></label>
          <p className="admin-field-help">Use direct, publicly downloadable HTTPS file URLs or individual Google Drive file links shared as “Anyone with the link” · Viewer. Pixabay/Pexels pages are imported only when they expose a downloadable media asset. Some provider download endpoints return HTTP 403; use the provider's direct CDN file URL or upload the downloaded file from your device. Drive folders are not supported. Imported media is copied into Naffeez private storage. Maximum 10 files and 40 MiB per batch.</p>
          <button className="button button--secondary" type="submit">Import public media</button>
        </form>
      </div>}
    </section>

    {canManage && <section className="admin-settings-panel admin-danger-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">DANGER ZONE</p><h2>Delete product</h2>
        <p>Products with inventory movement history cannot be deleted. Archive those products instead to preserve history.</p></div></div>
      <form action={deleteProduct}>
        <input type="hidden" name="productId" value={product.id} />
        <button className="button button--secondary" type="submit">Delete product permanently</button>
      </form>
    </section>}
  </div>;
}
