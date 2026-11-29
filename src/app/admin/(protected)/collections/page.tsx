import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createCollection } from "./actions";

export const metadata = { title: "Collections" };

export default async function AdminCollectionsPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdminPermission("collections.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: collections }, { data: relationships }] = await Promise.all([
    admin.from("collections").select("id,name,slug,description,status,starts_at,ends_at,updated_at").eq("deployment_environment", environment).order("updated_at", { ascending: false }),
    admin.from("collection_products").select("collection_id").eq("deployment_environment", environment)
  ]);
  const counts = new Map<string, number>();
  for (const row of relationships || []) counts.set(row.collection_id, (counts.get(row.collection_id) || 0) + 1);

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">WEBSITE CONTROL CENTER</p><h1>Collections</h1>
        <p>Curate product groups and decide when a collection is visible in the storefront.</p></div>
      <span className="admin-role-pill">{(collections || []).length} collections</span>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">The collection operation could not be completed ({params.error}).</p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">CURATED EDITS</p><h2>Create a collection</h2></div></div>
      <form action={createCollection} className="admin-form-grid">
        <label className="admin-field"><span>Name</span><input name="name" required minLength={2} maxLength={120} /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
        <label className="admin-field"><span>Status</span><select name="status" defaultValue="draft"><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="admin-field admin-field--wide"><span>Description</span><textarea name="description" rows={3} maxLength={2000} /></label>
        <button className="button button--primary" type="submit">Create collection</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">COLLECTION LIBRARY</p><h2>All collections</h2></div></div>
      {(collections || []).length ? <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>Collection</th><th>Products</th><th>Status</th><th>Last updated</th><th></th></tr></thead>
        <tbody>{(collections || []).map((collection) => <tr key={collection.id}>
          <td><strong>{collection.name}</strong><small>/{collection.slug}</small></td>
          <td>{counts.get(collection.id) || 0}</td>
          <td><span className={"admin-status-pill " + (collection.status === "published" ? "is-published" : "")}>{collection.status}</span></td>
          <td>{new Date(collection.updated_at).toLocaleDateString("en-PK")}</td>
          <td><Link className="text-action" href={"/admin/collections/" + collection.id}>Manage</Link></td>
        </tr>)}</tbody>
      </table></div> : <div className="empty-state"><h2>No collections yet.</h2><p>Create a draft collection, add products and publish it when ready.</p></div>}
    </section>
  </div>;
}
