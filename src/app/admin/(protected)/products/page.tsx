import Link from "next/link";
import { formatPKR } from "@/lib/format";
import { AdminProductCategoryFields } from "@/components/admin-product-category-fields";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createCategory, setCategoryActive, setProductStatus, createProduct } from "./actions";

export const metadata = { title: "Products" };

export default async function AdminProductsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; deleted?: string; status?: string; "category-created"?: string }>;
}) {
  const { role } = await requireAdminPermission("products.view");
  const canManage = hasAdminPermission(role, "products.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: products }, { data: categories }, { data: sizeGuideContent }] = await Promise.all([
    admin.from("products")
      .select("id,title,slug,status,base_price_minor,compare_at_price_minor,published_at,created_at,categories(name,parent_id),product_variants(id,is_active)")
      .eq("deployment_environment", environment)
      .order("updated_at", { ascending: false })
      .limit(100),
    admin.from("categories").select("id,name,slug,parent_id,description,sort_order,is_active").eq("deployment_environment", environment).order("sort_order", { ascending: true }),
    admin.from("storefront_content").select("value_json").eq("key", "category_size_guides").eq("deployment_environment", environment).maybeSingle()
  ]);
  const categoryRecords = (categories || []) as Array<{ id: string; name: string; slug: string; parent_id: string | null; is_active: boolean; sort_order: number }>;
  const categoryOptions = categoryRecords.map((item) => ({ id: item.id, name: item.name, parentId: item.parent_id, isActive: item.is_active }));
  const guideValue = sizeGuideContent?.value_json && typeof sizeGuideContent.value_json === "object" && !Array.isArray(sizeGuideContent.value_json)
    ? sizeGuideContent.value_json as Record<string, unknown> : {};
  const guides = guideValue.guides && typeof guideValue.guides === "object" && !Array.isArray(guideValue.guides)
    ? guideValue.guides as Record<string, unknown> : {};
  const enabledSizeGuides = categoryRecords.flatMap((category) => {
    const guide = guides[category.slug];
    if (!guide || typeof guide !== "object" || Array.isArray(guide) || (guide as Record<string, unknown>).enabled !== true) return [];
    const title = typeof (guide as Record<string, unknown>).title === "string" ? String((guide as Record<string, unknown>).title) : category.name + " Size Guide";
    return [{ slug: category.slug, categoryName: category.name, title }];
  });

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">WEBSITE CONTROL CENTER</p><h1>Products</h1>
        <p>Create and manage the catalog for this deployment. Choose a parent category and sub-category, then assign the correct size chart.</p></div>
      <span className="admin-role-pill">{(products || []).length} products</span>
    </header>

    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "category-parent" ? "Choose a top-level category as the parent. Sub-categories cannot contain another level."
        : params.error === "category-save" ? "The category could not be saved. Check whether its name or URL slug already exists."
        : params.error === "size-guide" ? "The selected size chart is not enabled. Enable it in Store Settings → Category size guides."
        : "The requested product operation could not be completed (" + params.error + "). Check the fields and try again."}
    </p>}
    {params["category-created"] && <p className="auth-message auth-message--success" role="status">Category saved successfully.</p>}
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
            <label className="admin-field"><span>Size chart</span><select name="sizeGuideSlug" defaultValue=""><option value="">Use selected sub-category chart automatically</option>{enabledSizeGuides.map((guide) => <option key={guide.slug} value={guide.slug}>{guide.categoryName} · {guide.title}</option>)}</select><small>Charts are managed in Store Settings → Category size guides. You can assign a different chart for a specific product.</small></label>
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
          <thead><tr><th>Product</th><th>Category</th><th>Variants</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{(products || []).map((product) => {
            const category = Array.isArray(product.categories) ? product.categories[0] : product.categories;
            const parent = category?.parent_id ? categoryRecords.find((item) => item.id === category.parent_id) : null;
            const activeVariants = (product.product_variants || []).filter((variant) => variant.is_active).length;
            return <tr key={product.id}>
              <td><strong>{product.title}</strong><small>/{product.slug}</small></td>
              <td>{category ? [parent?.name, category.name].filter(Boolean).join(" / ") : "Uncategorised"}</td>
              <td>{activeVariants}</td>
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
      </div> : <div className="empty-state"><h2>No products have been added.</h2><p>Create your first draft above. No sample products or prices are inserted automatically.</p></div>}
    </section>

    {canManage && <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">SHOP STRUCTURE</p><h2>Categories</h2>
        <p>Categories control the storefront browse filters and product grouping.</p></div></div>
      <form action={createCategory} className="admin-form-grid">
        <label className="admin-field"><span>Category name</span><input name="name" required minLength={2} maxLength={80} placeholder="e.g. Bottom or Trousers" /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="e.g. bottom or trousers" /></label>
        <label className="admin-field"><span>Parent category (optional)</span><select name="parentId" defaultValue=""><option value="">Top-level category</option>{categoryRecords.filter((item) => !item.parent_id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><small>Example: create Bottom first, then create Trousers with Bottom as its parent.</small></label>
        <label className="admin-field"><span>Sort order</span><input name="sortOrder" type="number" min="0" max="10000" defaultValue="0" /></label>
        <label className="admin-field"><span>Description</span><input name="description" maxLength={600} /></label>
        <button className="button button--secondary" type="submit">Add category</button>
      </form>
      <div className="admin-category-list">{categoryRecords.map((category) => {
        const parent = category.parent_id ? categoryRecords.find((item) => item.id === category.parent_id) : null;
        return <div key={category.id}>
        <span><strong>{parent ? parent.name + " / " + category.name : category.name}</strong><small>/{category.slug}</small></span>
        <span className={"admin-status-pill " + (category.is_active ? "is-published" : "")}>{category.is_active ? "Active" : "Hidden"}</span>
        {canManage && <form action={setCategoryActive}>
          <input type="hidden" name="categoryId" value={category.id} />
          <input type="hidden" name="active" value={String(!category.is_active)} />
          <button className="text-action" type="submit">{category.is_active ? "Hide" : "Activate"}</button>
        </form>}
      </div>;
      })}</div>
    </section>}
  </div>;
}
