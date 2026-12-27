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
    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "product" ? invalidProductFields.length
        ? "Product could not be saved. Complete or correct: " + invalidProductFields.join(", ") + ". The title must contain at least 2 characters, and a sub-category must be selected."
        : "Product details are incomplete or invalid. Check the title, slug, price and selected sub-category."
        : params.error === "product-id" ? "The product could not be identified. Reopen it from the Products list and try again."
        : params.error === "compare-price" ? "Original price must be greater than the sale price."
        : params.error === "category-environment" ? "Choose an active sub-category belonging to TOPS or BOTTOMS in this deployment environment."
        : params.error === "category-parent" ? "Choose a top-level category as the parent. Sub-categories cannot contain another level."
        : params.error === "category-save" ? "The sub-category could not be saved. Check whether its name or URL slug already exists."
        : params.error === "category-root" ? "TOPS and BOTTOMS are fixed categories and cannot be hidden or edited. Manage their sub-categories below."
        : params.error === "size-guide" ? "The selected size chart is not enabled. Enable it in Store Settings → Category size guides."
        : params.error === "save" ? "The product passed validation but the database could not save it. Refresh and try again; if it repeats, contact the administrator."
        : "The requested product operation could not be completed (" + params.error + "). Check the fields and try again."}
    </p>}
    {params["category-created"] && <p className="auth-message auth-message--success" role="status">Sub-category added successfully.</p>}
    {params["category-updated"] && <p className="auth-message auth-message--success" role="status">Sub-category visibility updated.</p>}
    {params.deleted && <p className="auth-message auth-message--success" role="status">Product deleted.</p>}
    {params.status && <p className="auth-message auth-message--success" role="status">Product status updated.</p>}

    {canManage && <section className="admin-settings-panel">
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
          <div className="admin-product-create-step__heading"><span>03</span><div><h3>Save and continue</h3><p>We recommend saving as a draft first. Next, add one panel for each colour, select its sizes and enter each size&apos;s quantity. Upload or import photos into that colour&apos;s gallery, choose homepage positions and preview the product before publishing.</p></div></div>
          <div className="admin-product-create-step__footer">
            <label className="admin-field"><span>Publication status</span><select name="status" defaultValue="draft"><option value="draft">Save as draft</option><option value="published">Publish immediately</option></select></label>
            <button className="button button--primary" type="submit">Create product and continue</button>
          </div>
        </section>
      </form>
    </section>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">PRODUCT CATALOG</p><h2>All products</h2>
        <p>Only published products appear in the customer-facing shop.</p></div></div>
      {(products || []).length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Product</th><th>Category</th><th>Variants</th><th>Available stock</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{(products || []).map((product) => {
            const category = Array.isArray(product.categories) ? product.categories[0] : product.categories;
            const parent = category?.parent_id ? categoryRecords.find((item) => item.id === category.parent_id) : null;
            const productVariants = product.product_variants || [];
            const activeVariants = productVariants.filter((variant) => variant.is_active).length;
            const combinedSizeVariants = productVariants.filter((variant) => /[,;\r\n]/.test(variant.size_label || ""));
            const availableUnits = productVariants.reduce((total, variant) => {
              const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
              return total + Math.max(0, (stock?.quantity_on_hand ?? 0) - (stock?.quantity_reserved ?? 0));
            }, 0);
            return <tr key={product.id}>
              <td><strong>{product.title}</strong><small>/{product.slug}</small></td>
              <td>{category ? [parent?.name, category.name].filter(Boolean).join(" / ") : "Uncategorised"}</td>
              <td><strong>{activeVariants}</strong><small>{combinedSizeVariants.length ? `${combinedSizeVariants.length} combined-size record(s) · split before publishing` : activeVariants ? "Individual sizes" : "No sizes added"}</small></td>
              <td><strong>{availableUnits}</strong><small>{availableUnits > 0 ? "In stock" : "Out of stock"}</small></td>
              <td>{formatPKR(product.base_price_minor)}{product.compare_at_price_minor && product.compare_at_price_minor > product.base_price_minor ? <small><s>{formatPKR(product.compare_at_price_minor)}</s></small> : null}</td>
              <td><span className={"admin-status-pill " + (product.status === "published" ? "is-published" : "")}>{product.status}</span></td>
              <td><div className="admin-table-actions">
                <Link className="text-action" href={"/admin/products/" + product.id}>Edit</Link>
                <Link className="text-action" href={product.status === "published" ? "/products/" + product.slug : "/admin/products/" + product.id + "/preview"} target="_blank" rel="noreferrer">Preview</Link>
                {canManage && <form action={setProductStatus}>
                  <input type="hidden" name="productId" value={product.id} />
                  <input type="hidden" name="status" value={product.status === "published" ? "draft" : "published"} />
                  <button className="text-action" type="submit">{product.status === "published" ? "Unpublish" : "Publish"}</button>
                </form>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="empty-state"><h2>No products have been added.</h2><p>Create your first draft above. Demo/sample products are hidden from this catalogue. Add only products and quantities verified against your actual stock.</p></div>}
    </section>

    {canManage && <section className="admin-settings-panel" id="product-categories">
      <div className="admin-panel-heading"><div><p className="eyebrow">SHOP STRUCTURE</p><h2>Two fixed categories</h2>
        <p>TOPS and BOTTOMS stay fixed. Add the product types beneath them as sub-categories and hide or activate each type when needed.</p></div>
        <span className="admin-role-pill">2 top-level categories</span>
      </div>
      <form action={createCategory} className="admin-form-grid">
        <label className="admin-field"><span>New sub-category name</span><input name="name" required minLength={2} maxLength={80} placeholder="e.g. Trousers, Hoodies or T-Shirts" /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="e.g. formal-trousers" /></label>
        <label className="admin-field"><span>Parent category</span><select name="parentId" defaultValue="" required><option value="">Choose TOPS or BOTTOMS</option>{categoryRecords.filter((item) => !item.parent_id).sort((a,b)=>a.sort_order-b.sort_order).map((item) => <option key={item.id} value={item.id}>{item.name.toUpperCase()}</option>)}</select></label>
        <label className="admin-field"><span>Display order</span><input name="sortOrder" type="number" min="0" max="10000" defaultValue="0" /></label>
        <label className="admin-field admin-field--wide"><span>Sub-category description (optional)</span><input name="description" maxLength={600} placeholder="Short description for this product group." /></label>
        <button className="button button--primary" type="submit">Add sub-category</button>
      </form>
      <div className="admin-category-tree">
        {categoryRecords.filter((item) => !item.parent_id).sort((a,b)=>a.sort_order-b.sort_order).map((root) => (
          <section className="admin-category-tree__root" key={root.id}>
            <div className="admin-category-tree__root-heading"><strong>{root.name.toUpperCase()}</strong><span>Fixed category · cannot be hidden</span></div>
            {categoryRecords.filter((item) => item.parent_id === root.id).sort((a,b)=>a.sort_order-b.sort_order || a.name.localeCompare(b.name)).map((category) => (
              <div className="admin-category-tree__child" key={category.id}>
                <span><strong>{category.name}</strong><small>/{category.slug}</small></span>
                <span className={"admin-status-pill " + (category.is_active ? "is-published" : "")}>{category.is_active ? "Enabled" : "Disabled"}</span>
                <form action={setCategoryActive}>
                  <input type="hidden" name="categoryId" value={category.id} />
                  <input type="hidden" name="active" value={String(!category.is_active)} />
                  <button className="text-action" type="submit">{category.is_active ? "Disable" : "Enable"}</button>
                </form>
              </div>
            ))}
            {!categoryRecords.some((item) => item.parent_id === root.id) && <p className="admin-field-help">No sub-categories yet. Add the first one above.</p>}
          </section>
        ))}
      </div>
    </section>}
  </div>;
}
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
          <div className="admin-product-create-step__heading"><span>03</span><div><h3>Save and continue</h3><p>We recommend saving as a draft first. Next, add one panel for each colour, select its sizes and enter each size&apos;s quantity. Upload or import photos into that colour&apos;s gallery, choose homepage positions and preview the product before publishing.</p></div></div>
          <div className="admin-product-create-step__footer">
            <label className="admin-field"><span>Publication status</span><select name="status" defaultValue="draft"><option value="draft">Save as draft</option><option value="published">Publish immediately</option></select></label>
            <button className="button button--primary" type="submit">Create product and continue</button>
          </div>
        </section>
      </form>
    </section>
  </div>;
}