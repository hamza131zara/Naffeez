import Link from "next/link";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { setProductStatus } from "../actions";
import { AdminProductSectionNav } from "@/components/admin-product-section-nav";

export const metadata = { title: "All Products" };

export default async function AdminAllProductsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; deleted?: string; status?: string; "status-updated"?: string }>;
}) {
  const { role } = await requireAdminPermission("products.view");
  const canManage = hasAdminPermission(role, "products.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: products }, { data: categories }] = await Promise.all([
    admin.from("products")
      .select("id,title,slug,status,base_price_minor,compare_at_price_minor,published_at,created_at,categories(name,parent_id),product_variants(id,is_active,size_label,inventory_levels(quantity_on_hand,quantity_reserved))")
      .eq("deployment_environment", environment)
      .not("slug", "like", "sample-%")
      .order("updated_at", { ascending: false })
      .limit(100),
    admin.from("categories").select("id,name,slug,parent_id,description,sort_order,is_active")
      .eq("deployment_environment", environment).order("sort_order", { ascending: true })
  ]);
  const categoryRecords = (categories || []) as Array<{ id: string; name: string; slug: string; parent_id: string | null; is_active: boolean; sort_order: number }>;

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PRODUCT MANAGEMENT / 01</p><h1>All products</h1>
        <p>Browse your catalogue, check stock and open any product to edit its details, sizes or photos.</p></div>
      <div className="admin-page-heading__actions">
        <span className="admin-role-pill">{(products || []).length} products</span>
        {canManage && <Link className="button button--primary" href="/admin/products/new">Add new product</Link>}
      </div>
    </header>
    <AdminProductSectionNav active="all" />
    {params.deleted && <p className="auth-message auth-message--success" role="status">Product deleted.</p>}
    {(params.status || params["status-updated"]) && <p className="auth-message auth-message--success" role="status">Product status updated.</p>}
    {params.error && <p className="auth-message auth-message--error" role="alert">The product list action could not be completed ({params.error}).</p>}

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
      </div> : <div className="empty-state"><h2>No products have been added.</h2><p>Create your first product as a draft, then add its colours, sizes, stock and gallery before publishing.</p>{canManage && <Link className="button button--primary" href="/admin/products/new">Add new product</Link>}</div>}
    </section>


  </div>;
}