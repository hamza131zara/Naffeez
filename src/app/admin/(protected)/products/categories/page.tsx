import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createCategory, setCategoryActive, updateCategory } from "../actions";
import { AdminProductSectionNav } from "@/components/admin-product-section-nav";

export const metadata = { title: "Product Categories" };

export default async function AdminProductCategoriesPage({ searchParams }: {
  searchParams: Promise<{ error?: string; "category-created"?: string; "category-updated"?: string }>;
}) {
  await requireAdminPermission("products.manage");
  const canManage = true;
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: categories } = await admin.from("categories")
    .select("id,name,slug,parent_id,description,sort_order,is_active")
    .eq("deployment_environment", environment)
    .order("sort_order", { ascending: true });
  const categoryRecords = (categories || []) as Array<{ id: string; name: string; slug: string; parent_id: string | null; description: string | null; is_active: boolean; sort_order: number }>;

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PRODUCT MANAGEMENT / 03</p><h1>Categories & sub-categories</h1>
        <p>Keep your shop organised. TOPS and BOTTOMS are fixed; add and manage product types beneath them.</p></div>
      <span className="admin-role-pill">2 main categories</span>
    </header>
    <AdminProductSectionNav active="categories" />
    {params.error && <p className="auth-message auth-message--error" role="alert">The category operation could not be completed ({params.error}). Check the parent category and ensure its name and URL slug are unique.</p>}
    {params["category-created"] && <p className="auth-message auth-message--success" role="status">Sub-category added successfully.</p>}
    {params["category-updated"] && <p className="auth-message auth-message--success" role="status">Sub-category visibility updated.</p>}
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
                <details className="admin-category-tree__edit">
                  <summary>Edit details</summary>
                  <form action={updateCategory} className="admin-category-edit-form">
                    <input type="hidden" name="categoryId" value={category.id} />
                    <label className="admin-field"><span>Name</span><input name="name" required minLength={2} maxLength={80} defaultValue={category.name} /></label>
                    <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={category.slug} /></label>
                    <label className="admin-field"><span>Display order</span><input name="sortOrder" type="number" min="0" max="10000" defaultValue={category.sort_order} /></label>
                    <label className="admin-field admin-field--wide"><span>Description</span><input name="description" maxLength={600} defaultValue={category.description || ""} /></label>
                    <button className="button button--secondary" type="submit">Save sub-category</button>
                  </form>
                </details>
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