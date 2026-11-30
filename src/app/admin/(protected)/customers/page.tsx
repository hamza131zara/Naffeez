import Link from "next/link";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Customers" };

export default async function AdminCustomersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; error?: string }>;
}) {
  await requireAdminPermission("customers.view");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const rawSearch = (params.q || "").replace(/[^a-zA-Z0-9 +\-]/g, "").trim().slice(0, 60);
  let query = admin.from("customers")
    .select("id,full_name,phone,email,updated_at", { count: "exact" })
    .eq("deployment_environment", environment)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (rawSearch) {
    const pattern = "%" + rawSearch + "%";
    query = query.or("full_name.ilike." + pattern + ",phone.ilike." + pattern + ",email.ilike." + pattern);
  }
  const { data: customers, error, count } = await query;
  const ids = (customers || []).map((customer) => customer.id);
  const { data: orderRows } = ids.length
    ? await admin.from("orders").select("customer_id,created_at").eq("deployment_environment", environment).in("customer_id", ids)
    : { data: [] };
  const orderCounts = new Map<string, { count: number; lastOrder: string | null }>();
  for (const order of orderRows || []) {
    const current = orderCounts.get(order.customer_id) || { count: 0, lastOrder: null };
    current.count += 1;
    if (!current.lastOrder || order.created_at > current.lastOrder) current.lastOrder = order.created_at;
    orderCounts.set(order.customer_id, current);
  }

  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">PHASE 4.2C · CUSTOMER DIRECTORY</p><h1>Customers</h1>
      <p>Customer records are created from manual orders and scoped to this deployment environment.</p></div>
      <span className="admin-role-pill">{count || 0} customers</span></header>
    {params.error && <p className="auth-message auth-message--error" role="alert">The requested customer operation could not be completed ({params.error}).</p>}
    {error && <p className="auth-message auth-message--error" role="alert">Customer records could not be loaded.</p>}
    <section className="admin-settings-panel">
      <form method="get" className="admin-form-grid">
        <label className="admin-field"><span>Search name, mobile or email</span><input name="q" maxLength={60} defaultValue={params.q || ""} /></label>
        <button className="button button--secondary" type="submit">Search customers</button>
      </form>
      {(customers || []).length ? <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>Customer</th><th>Mobile / WhatsApp</th><th>Email</th><th>Orders</th><th>Last order</th><th></th></tr></thead>
        <tbody>{(customers || []).map((customer) => {
          const stats = orderCounts.get(customer.id);
          return <tr key={customer.id}>
            <td><strong>{customer.full_name}</strong></td><td>{customer.phone}</td><td>{customer.email || "—"}</td>
            <td>{stats?.count || 0}</td><td>{stats?.lastOrder ? new Date(stats.lastOrder).toLocaleDateString("en-PK") : "—"}</td>
            <td><Link className="text-action" href={"/admin/customers/" + customer.id}>View history</Link></td>
          </tr>;
        })}</tbody>
      </table></div> : <div className="empty-state"><h2>No customer records yet.</h2><p>When you create a manual order, a customer record is created or matched by mobile number within this environment.</p><Link className="button button--secondary" href="/admin/orders/new">Create a manual order</Link></div>}
    </section>
    <p className="form-note">Customer details and order history are staff-only and are never exposed through public catalogue queries.</p>
  </div>;
}
