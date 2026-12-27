import Link from "next/link";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { setProductStatus } from "../actions";
import { AdminProductSectionNav } from "@/components/admin-product-section-nav";

export const metadata = { title: "All Products" };

const PAGE_SIZE = 25;

export default async function AdminAllProductsPage({ searchParams }: {
  searchParams: Promise<{
    error?: string;
    deleted?: string;
    "status-updated"?: string;
    productId?: string;
    q?: string;
    filterStatus?: string;
    categoryId?: string;
    page?: string;
  }>;
}) {
  const { role } = await requireAdminPermission("products.view");
  const canManage = hasAdminPermission(role, "products.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();

  const page = Math.max(1, Math.floor(Number(params.page || "1") || 1));
  const searchTerm = (params.q || "").replace(/[^\p{L}\p{N}\s._-]/gu, " ").trim().slice(0, 80);
  const selectedStatus = ["draft", "published", "archived"].includes(params.filterStatus || "") ? params.filterStatus! : "";
  const selectedCategory = params.categoryId || "";

  let productQuery = admin.from("products")
    .select("id,title,slug,status,base_price_minor,compare_at_price_minor,published_at,created_at,categories(name,parent_id),product_variants(id,is_active,size_label,inventory_levels(quantity_on_hand,quantity_reserved),inventory_thresholds:inventory_levels(low_stock_threshold))", { count: "exact" })
    .eq("deployment_environment", environment)
    .not("slug", "like", "sample-%")
    .order("updated_at", { ascending: false });
  if (searchTerm) productQuery = productQuery.or("title.ilike.%" + searchTerm + "%,slug.ilike.%" + searchTerm + "%");
  if (selectedStatus) productQuery = productQuery.eq("status", selectedStatus);
  if (selectedCategory) productQuery = productQuery.eq("category_id", selectedCategory);

  const [{ data: products, count, error: productsError }, { data: categories }] = await Promise.all([
    productQuery.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    admin.from("categories").select("id,name,slug,parent_id,description,sort_order,is_active")
      .eq("deployment_environment", environment).order("sort_order", { ascending: true })
  ]);
  const categoryRecords = (categories || []) as Array<{ id: string; name: string; slug: string; parent_id: string | null; is_active: boolean; sort_order: number }>;
  const totalProducts = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalProducts / PAGE_SIZE));
  const pageRows = products || [];
  const publishedOnPage = pageRows.filter((product) => product.status === "published").length;
  const draftOnPage = pageRows.filter((product) => product.status === "draft").length;
  const outOfStockOnPage = pageRows.filter((product) => (product.product_variants || []).filter((variant) => variant.is_active).length > 0 && (product.product_variants || []).filter((variant) => variant.is_active).reduce((total, variant) => {
    const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
    return total + Math.max(0, (stock?.quantity_on_hand ?? 0) - (stock?.quantity_reserved ?? 0));
  }, 0) === 0).length;

  const pageHref = (nextPage: number) => {
    const query = new URLSearchParams();
    if (searchTerm) query.set("q", searchTerm);
    if (selectedStatus) query.set("filterStatus", selectedStatus);
    if (selectedCategory) query.set("categoryId", selectedCategory);
    query.set("page", String(nextPage));
    return "/admin/products/all?" + query.toString();
  };

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PRODUCT MANAGEMENT / 01</p><h1>All products</h1>
        <p>Search your catalogue, review stock and open any product to edit its details, sizes or photos.</p></div>
      <div className="admin-page-heading__actions">
        <span className="admin-role-pill">{totalProducts} matching products</span>
        {canManage && <Link className="button button--primary" href="/admin/products/new">Add new product</Link>}
      </div>
    </header>
    <AdminProductSectionNav active="all" />
    {params.deleted && <p className="auth-message auth-message--success" role="status">Product deleted.</p>}
    {params.error && <p className="auth-message auth-message--error" role="alert">The product list action could not be completed ({params.error}).</p>}

    <div className="admin-product-list-metrics" aria-label="Current page product summary">
      <div><span>Matching products</span><strong>{totalProducts}</strong></div>
      <div><span>Published on this page</span><strong>{publishedOnPage}</strong></div>
      <div><span>Drafts on this page</span><strong>{draftOnPage}</strong></div>
      <div><span>Out of stock on this page</span><strong>{outOfStockOnPage}</strong></div>
    </div>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">PRODUCT CATALOG</p><h2>Catalogue manager</h2>
        <p>Search by product name or URL slug. Filter by publication status and category, or Create product drafts from the Add New Product page.</p></div></div>
      <form method="get" action="/admin/products/all" className="admin-product-list-filters">
        <label className="admin-field"><span>Search products</span><input name="q" type="search" value={searchTerm} placeholder="Product name or slug" /></label>
        <label className="admin-field"><span>Publication status</span><select name="filterStatus" defaultValue={selectedStatus}><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label>
        <label className="admin-field"><span>Category</span><select name="categoryId" defaultValue={selectedCategory}><option value="">All categories</option>{categoryRecords.filter((item) => item.parent_id).map((item) => {
          const parent = categoryRecords.find((root) => root.id === item.parent_id);
          return <option key={item.id} value={item.id}>{[parent?.name, item.name].filter(Boolean).join(" / ")}</option>;
        })}</select></label>
        <div className="admin-product-list-filters__actions"><button className="button button--primary" type="submit">Apply filters</button><Link className="button button--secondary" href="/admin/products/all">Clear</Link></div>
      </form>
      {productsError ? <div className="empty-state"><h2>Could not load the product catalogue.</h2><p>Refresh the page. Existing product records have not been changed.</p></div>
        : pageRows.length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Product</th><th>Category</th><th>Variants</th><th>Available stock</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{pageRows.map((product) => {
            const category = Array.isArray(product.categories) ? product.categories[0] : product.categories;
            const parent = category?.parent_id ? categoryRecords.find((item) => item.id === category.parent_id) : null;
            const productVariants = product.product_variants || [];
            const activeVariants = productVariants.filter((variant) => variant.is_active).length;
            const combinedSizeVariants = productVariants.filter((variant) => /[,;\r\n]/.test(variant.size_label || ""));
            const availableUnits = productVariants.reduce((total, variant) => {
              const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
              return total + Math.max(0, (stock?.quantity_on_hand ?? 0) - (stock?.quantity_reserved ?? 0));
            }, 0);
            const activeVariantRows = productVariants.filter((variant) => variant.is_active);
            const lowStockVariants = activeVariantRows.filter((variant) => {
              const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
              const threshold = Array.isArray(variant.inventory_thresholds) ? variant.inventory_thresholds[0] : variant.inventory_thresholds;
              const available = Math.max(0, (stock?.quantity_on_hand ?? 0) - (stock?.quantity_reserved ?? 0));
              return available > 0 && available <= (threshold?.low_stock_threshold ?? 0);
            }).length;
            const stockLabel = !activeVariantRows.length ? "Needs variants" : availableUnits === 0 ? "Out of stock" : lowStockVariants ? "Low stock" : "In stock";
            return <tr key={product.id}>
              <td><strong>{product.title}</strong><small>/{product.slug}</small></td>
              <td>{category ? [parent?.name, category.name].filter(Boolean).join(" / ") : "Uncategorised"}</td>
              <td><strong>{activeVariants}</strong><small>{combinedSizeVariants.length ? `${combinedSizeVariants.length} combined-size record(s) · split before publishing` : activeVariants ? "Individual sizes" : "No sizes added"}</small></td>
              <td><strong>{availableUnits}</strong><small>{stockLabel}{lowStockVariants ? " · " + lowStockVariants + " low-stock size(s)" : ""}</small></td>
              <td>{formatPKR(product.base_price_minor)}{product.compare_at_price_minor && product.compare_at_price_minor > product.base_price_minor ? <small><s>{formatPKR(product.compare_at_price_minor)}</s></small> : null}</td>
              <td><span className={"admin-status-pill " + (product.status === "published" ? "is-published" : "")}>{product.status}</span></td>
              <td><div className="admin-table-actions">
                <Link className="text-action" href={"/admin/products/" + product.id}>Edit</Link>
                <Link className="text-action" href={product.status === "published" ? "/products/" + product.slug : "/admin/products/" + product.id + "/preview"} target="_blank" rel="noreferrer">Preview</Link>
                {canManage && product.status !== "archived" && <form action={setProductStatus}>
                  <input type="hidden" name="productId" value={product.id} />
                  <input type="hidden" name="status" value={product.status === "published" ? "draft" : "published"} />
                  <button className="text-action" type="submit">{product.status === "published" ? "Unpublish" : "Publish"}</button>
                </form>}
                {canManage && product.status !== "archived" && <form action={setProductStatus}>
                  <input type="hidden" name="productId" value={product.id} />
                  <input type="hidden" name="status" value="archived" />
                  <button className="text-action" type="submit">Archive</button>
                </form>}
                {canManage && product.status === "archived" && <form action={setProductStatus}>
                  <input type="hidden" name="productId" value={product.id} />
                  <input type="hidden" name="status" value="draft" />
                  <button className="text-action" type="submit">Restore to draft</button>
                </form>}
                {product.status === "archived" && !canManage && <span className="text-action" aria-label="Archived product">Archived</span>}
                {params["status-updated"] && params.productId === product.id && <p className="auth-message auth-message--success admin-action-feedback" role="status">Product status updated to {product.status}.</p>}
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="empty-state"><h2>{searchTerm || selectedStatus || selectedCategory ? "No products match these filters." : "No products have been added."}</h2><p>{searchTerm || selectedStatus || selectedCategory ? "Try changing or clearing your search and filters." : "Create your first product as a draft, then add its colours, sizes, stock and gallery before publishing."}</p>{canManage && !searchTerm && !selectedStatus && !selectedCategory && <Link className="button button--primary" href="/admin/products/new">Add new product</Link>}</div>}
      {totalPages > 1 && <nav className="admin-product-list-pagination" aria-label="Product catalogue pages">
        <span>Showing {Math.min((page - 1) * PAGE_SIZE + 1, totalProducts)}–{Math.min(page * PAGE_SIZE, totalProducts)} of {totalProducts}</span>
        <div>{page > 1 && <Link className="button button--secondary" href={pageHref(page - 1)}>Previous</Link>}
          {page < totalPages && <Link className="button button--secondary" href={pageHref(page + 1)}>Next</Link>}</div>
      </nav>}
    </section>
  </div>;
}
