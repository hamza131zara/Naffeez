import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { addProductToCollection, removeProductFromCollection, updateCollection } from "../actions";

export const metadata = { title: "Edit Collection" };

export default async function AdminCollectionDetailPage({ params, searchParams }: {
  params: Promise<{ collectionId: string }>;
  searchParams: Promise<{ error?: string; updated?: string; "product-added"?: string; "product-removed"?: string }>;
}) {
  await requireAdminPermission("collections.manage");
  const { collectionId } = await params;
  const messages = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(collectionId)) notFound();
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: collection }, { data: assigned }, { data: products }] = await Promise.all([
    admin.from("collections").select("*").eq("id", collectionId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("collection_products").select("product_id,sort_order,products(id,title,slug,status)").eq("collection_id", collectionId).eq("deployment_environment", environment).order("sort_order", { ascending: true }),
    admin.from("products").select("id,title,slug,status").eq("deployment_environment", environment).order("title", { ascending: true }).limit(300)
  ]);
  if (!collection) notFound();
  const assignedIds = new Set((assigned || []).map((row) => row.product_id));

  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">COLLECTION LIBRARY / EDIT</p><h1>{collection.name}</h1>
      <p>Add and order products. Customers see this collection only when its status is published.</p></div>
      <Link className="button button--secondary" href="/admin/collections">Back to collections</Link></header>
    {messages.error && <p className="auth-message auth-message--error" role="alert">The collection change could not be saved ({messages.error}).</p>}
    {(messages.updated || messages["product-added"] || messages["product-removed"]) && <p className="auth-message auth-message--success" role="status">Collection saved.</p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">COLLECTION DETAILS</p><h2>Settings</h2></div>
        <span className={"admin-status-pill " + (collection.status === "published" ? "is-published" : "")}>{collection.status}</span></div>
      <form action={updateCollection} className="admin-form-grid">
        <input type="hidden" name="collectionId" value={collection.id} />
        <label className="admin-field"><span>Name</span><input name="name" required maxLength={120} defaultValue={collection.name} /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={collection.slug} /></label>
        <label className="admin-field"><span>Status</span><select name="status" defaultValue={collection.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="admin-field admin-field--wide"><span>Description</span><textarea name="description" rows={3} maxLength={2000} defaultValue={collection.description || ""} /></label>
        <button className="button button--primary" type="submit">Save collection</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">COLLECTION CONTENT</p><h2>Assigned products ({(assigned || []).length})</h2></div></div>
      {(assigned || []).length ? <div className="admin-category-list">
        {(assigned || []).map((row) => {
          const product = Array.isArray(row.products) ? row.products[0] : row.products;
          if (!product) return null;
          return <div key={row.product_id}>
            <span><strong>{product.title}</strong><small>/{product.slug} · {product.status} · sort {row.sort_order}</small></span>
            <form action={removeProductFromCollection}>
              <input type="hidden" name="collectionId" value={collection.id} />
              <input type="hidden" name="productId" value={row.product_id} />
              <button className="text-action text-action--danger" type="submit">Remove</button>
            </form>
          </div>;
        })}
      </div> : <div className="empty-state"><p>No products assigned yet.</p></div>}

      <form action={addProductToCollection} className="admin-form-grid admin-add-variant">
        <input type="hidden" name="collectionId" value={collection.id} />
        <label className="admin-field admin-field--wide"><span>Add product</span><select name="productId" required defaultValue="">
          <option value="" disabled>Select a product</option>
          {(products || []).filter((product) => !assignedIds.has(product.id)).map((product) => <option key={product.id} value={product.id}>{product.title} ({product.status})</option>)}
        </select></label>
        <label className="admin-field"><span>Sort order</span><input name="sortOrder" type="number" min="0" defaultValue={(assigned || []).length * 10} /></label>
        <button className="button button--secondary" type="submit">Add to collection</button>
      </form>
    </section>
  </div>;
}
