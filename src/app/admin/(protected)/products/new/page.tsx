import { AdminProductCategoryFields } from "@/components/admin-product-category-fields";
import { AdminProductSectionNav } from "@/components/admin-product-section-nav";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createProduct } from "../actions";

export const metadata = { title: "Add New Product" };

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

export default async function AdminNewProductPage({ searchParams }: {
  searchParams: Promise<{ error?: string; fields?: string }>;
}) {
  await requireAdminPermission("products.manage");
  const canManage = true;
  const params = await searchParams;
  const invalidProductFields = (params.fields || "").split(",").filter(Boolean)
    .map((field) => PRODUCT_FIELD_LABELS[field] || field)
    .filter((field, index, items) => items.indexOf(field) === index);
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: categories }, { data: sizeGuideContent }] = await Promise.all([
    admin.from("categories").select("id,name,slug,parent_id,description,sort_order,is_active")
      .eq("deployment_environment", environment).order("sort_order", { ascending: true }),
    admin.from("storefront_content").select("value_json").eq("key", "category_size_guides")
      .eq("deployment_environment", environment).maybeSingle()
  ]);
  const categoryRecords = (categories || []) as Array<{ id: string; name: string; slug: string; parent_id: string | null; is_active: boolean; sort_order: number }>;
  const categoryOptions = categoryRecords.map((item) => ({ id: item.id, name: item.name, slug: item.slug, parentId: item.parent_id, isActive: item.is_active }));
  const guideValue = sizeGuideContent?.value_json && typeof sizeGuideContent.value_json === "object" && !Array.isArray(sizeGuideContent.value_json)
    ? sizeGuideContent.value_json as Record<string, unknown> : {};
  const guides = guideValue.guides && typeof guideValue.guides === "object" && !Array.isArray(guideValue.guides)
    ? guideValue.guides as Record<string, unknown> : {};
  const enabledSizeGuides = Object.entries(guides).flatMap(([slug, rawGuide]) => {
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
    const categoryName = category?.name || (typeof guide.category_name === "string" ? guide.category_name : groupLabel + " custom chart");
    const title = typeof guide.title === "string" ? guide.title : categoryName + " Size Guide";
    return [{ slug, categoryName, groupLabel, title }];
  });

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PRODUCT MANAGEMENT / 02</p><h1>Add new product</h1>
        <p>Complete the product information below in one form. Save as a draft first, then add colours, sizes, stock and product photos on its setup page.</p></div>
    </header>
    <AdminProductSectionNav active="new" />


    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">CATALOG</p><h2>Add a product</h2>
        <p>Enter the product once. Then add each colour, its sizes and quantities, and a separate photo gallery for each colour.</p></div></div>
      <form action={createProduct} className="admin-product-create-form">
        <section className="admin-product-create-step">
          <div className="admin-product-create-step__heading"><span>01</span><div><h3>Product identity</h3><p>Start with the name customers will recognise and where it belongs in your catalogue.</p></div></div>
          <div className="admin-form-grid">
            <label className="admin-field"><span>Product title</span><input name="title" required minLength={2} maxLength={160} placeholder="e.g. Oxford Cotton Shirt" /></label>
            <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="oxford-cotton-shirt" /><small>Lowercase words separated by hyphens.</small></label>
            <AdminProductCategoryFields categories={categoryOptions} />
            <label className="admin-field"><span>Product type</span><select name="productType" defaultValue="styles"><option value="stuff">Stuff</option><option value="styles">Styles</option><option value="variant">Variant</option></select></label>
            <label className="admin-field"><span>Size chart</span><select name="sizeGuideSlug" defaultValue=""><option value="">Use selected sub-category chart automatically</option>{enabledSizeGuides.map((guide) => <option key={guide.slug} value={guide.slug}>{guide.groupLabel} · {guide.categoryName} · {guide.title}</option>)}</select><small>Charts are managed in Site Settings → Category Size Guides. You can assign a different chart for this product.</small></label>
            <label className="admin-field"><span>Audience</span><select name="audience" defaultValue="men"><option value="men">Men</option><option value="unisex">Unisex</option><option value="women">Women</option><option value="kids">Kids</option><option value="all">All audiences</option></select></label>
            <label className="admin-field admin-field--wide"><span>Product description</span><textarea name="description" rows={4} maxLength={12000} placeholder="Describe the fabric, details and how the product fits." /></label>
          </div>
        </section>
        <section className="admin-product-create-step">
          <div className="admin-product-create-step__heading"><span>02</span><div><h3>Pricing and product details</h3><p>Set your selling price, optional original price and useful product attributes.</p></div></div>
          <div className="admin-form-grid">
            <label className="admin-field"><span>Sale price (PKR)</span><input name="price" type="number" min="0" max="10000000" step="0.01" required /></label>
            <label className="admin-field"><span>Original price (PKR, optional)</span><input name="compareAtPrice" type="number" min="0" max="10000000" step="0.01" /><small>Must be higher than the sale price.</small></label>
            <label className="admin-field"><span>Material / fabric</span><input name="material" maxLength={120} placeholder="Cotton, fleece, linen…" /></label>
            <label className="admin-field"><span>Fit</span><input name="fit" maxLength={120} placeholder="Regular, slim, relaxed…" /></label>
            <label className="admin-field"><span>Season</span><input name="season" list="naffeez-season-options" maxLength={120} placeholder="Winter, summer, seasonal…" /></label>
            <datalist id="naffeez-season-options"><option value="Winter" /><option value="Summer" /><option value="Seasonal" /><option value="All season" /><option value="Spring" /><option value="Autumn" /></datalist>
          </div>
        </section>
        <section className="admin-product-create-step">
          <div className="admin-product-create-step__heading"><span>03</span><div><h3>Customer-facing details</h3><p>Choose which information customers should see on this product page. You can change these options later.</p></div></div>
          <fieldset className="admin-product-display-options">
            <legend>Show on product page</legend>
            <div className="admin-product-display-options__grid">
              <label className="admin-checkbox"><input type="checkbox" name="showDescription" defaultChecked /> Show product description</label>
              <label className="admin-checkbox"><input type="checkbox" name="showFit" defaultChecked /> Show fit information</label>
              <label className="admin-checkbox"><input type="checkbox" name="showFabric" defaultChecked /> Show fabric / material details</label>
              <label className="admin-checkbox"><input type="checkbox" name="showSeason" defaultChecked /> Show season information</label>
              <label className="admin-checkbox"><input type="checkbox" name="showSizeGuide" defaultChecked /> Show size guide link</label>
              <label className="admin-checkbox"><input type="checkbox" name="showDeliveryReturns" defaultChecked /> Show delivery & returns information</label>
            </div>
          </fieldset>
        </section>
        <section className="admin-product-create-step">
          <div className="admin-product-create-step__heading"><span>04</span><div><h3>Save and continue</h3><p>We recommend saving as a draft first. Next, add one panel for each colour, select its sizes and enter each size&apos;s quantity. Upload or import photos into that colour&apos;s gallery, choose homepage positions and preview the product before publishing.</p></div></div>
          <div className="admin-product-create-step__footer">
            <p className="admin-field-help">Every new product starts as a draft. Add its variants, accurate stock and product photos in the next step, then publish when it is ready.</p>
            <button className="button button--primary" type="submit">Create draft and continue</button>
            {params.error && <p className="auth-message auth-message--error admin-action-feedback" role="alert">
              {params.error === "product" ? invalidProductFields.length
                ? "Product could not be saved. Complete or correct: " + invalidProductFields.join(", ") + ". The title must contain at least 2 characters, and a sub-category must be selected."
                : "Product details are incomplete or invalid. Check the title, slug, price and selected sub-category."
                : params.error === "compare-price" ? "Original price must be greater than the sale price."
                : params.error === "category-environment" ? "Choose an active sub-category belonging to TOPS or BOTTOMS in this deployment environment."
                : params.error === "size-guide" ? "The selected size chart is not enabled. Enable it in Site Settings → Category Size Guides."
                : params.error === "save" ? "The product passed validation but the database could not save it. Refresh and try again."
                : "The product could not be created (" + params.error + "). Check the form and try again."}
            </p>}
          </div>
        </section>
      </form>
    </section>
  </div>;
}