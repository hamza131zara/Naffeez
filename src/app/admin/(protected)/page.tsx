import { requireAdmin } from "@/lib/supabase/authorization";
import { hasAdminPermission } from "@/lib/supabase/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import Link from "next/link";

export const metadata = { title: "Admin overview" };

export default async function AdminOverviewPage() {
  const { user, role } = await requireAdmin();
  const canViewOrders = hasAdminPermission(role, "orders.view");
  const environment = await getDeploymentEnvironment();
  let newOrderCount = 0;
  let fulfilmentCount = 0;
  let recentOrders: Array<{ id: string; order_number: string; customer_name_snapshot: string; status: string; total_minor: number; created_at: string }> = [];
  if (canViewOrders) {
    const admin = createSupabaseAdminClient();
    const [newResult, fulfilmentResult, recentResult] = await Promise.all([
      admin.from("orders").select("id", { count: "exact", head: true }).eq("deployment_environment", environment).eq("status", "new"),
      admin.from("orders").select("id", { count: "exact", head: true }).eq("deployment_environment", environment).in("status", ["processing", "packed", "ready_for_dispatch", "dispatched"]),
      admin.from("orders").select("id,order_number,customer_name_snapshot,status,total_minor,created_at").eq("deployment_environment", environment).order("created_at", { ascending: false }).limit(5)
    ]);
    newOrderCount = newResult.count || 0;
    fulfilmentCount = fulfilmentResult.count || 0;
    recentOrders = recentResult.data || [];
  }
  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">NAFFEEZ OPERATIONS</p><h1>Overview</h1>
        <p>Welcome back, {user.user_metadata?.full_name || user.email}. Your protected workspace is ready.</p></div>
      <span className="admin-role-pill">{role.replaceAll("_", " ")}</span>
    </header>
    <section className="admin-welcome-panel">
      <p className="eyebrow">PHASE 4.2A · ACCESS FOUNDATION</p>
      <h2>Admin access is protected.</h2>
      <p>Only active staff accounts can enter this workspace. Each operational module will appear here after its own implementation and security tests are complete.</p>
      <ul>
        <li>Customer sign-up, sign-in, email verification and password recovery connect to Supabase Auth.</li>
        <li>Profiles and saved addresses are scoped to the signed-in customer by row-level security.</li>
        <li>Staff permissions come from the private admin membership record, not editable profile metadata.</li>
        <li>The first Super Admin is created once through the owner-email bootstrap flow.</li>
      </ul>
    </section>
    <section className="admin-next-steps">
      <h2>Implementation sequence</h2>
      <div><strong>4.2B</strong><span>Website Control Center</span><small>Complete</small></div>
      <div><strong>4.2C</strong><span>Operational Order Management</span><small>In progress</small></div>
      <div><strong>4.2D</strong><span>Checkout and Payments</span><small>Next</small></div>
      <div><strong>4.2E</strong><span>Invoices, Dispatch and Notifications</span><small>Planned</small></div>
    </section>
    {canViewOrders && <section className="admin-settings-panel admin-operations-dashboard">
      <div className="admin-panel-heading"><div><p className="eyebrow">OPERATIONAL QUEUE</p><h2>Manual orders · {environment}</h2>
        <p>Orders entered from WhatsApp, phone, social and in-person sales.</p></div>
        {hasAdminPermission(role, "orders.create") && <Link className="button button--primary" href="/admin/orders/new">Create manual order</Link>}
      </div>
      <div className="admin-metric-grid">
        <div><span>New orders</span><strong>{newOrderCount}</strong></div>
        <div><span>In fulfilment</span><strong>{fulfilmentCount}</strong></div>
        <div><span>Recent orders</span><strong>{recentOrders.length}</strong></div>
      </div>
      {(recent.data || []).length ? <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Total (PKR)</th><th></th></tr></thead>
        <tbody>{recentOrders.map((order) => <tr key={order.id}>
          <td><strong>{order.order_number}</strong></td><td>{order.customer_name_snapshot}</td>
          <td><span className="admin-status-pill">{order.status.replaceAll("_", " ")}</span></td>
          <td>{(order.total_minor / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</td>
          <td><Link className="text-action" href={"/admin/orders/" + order.id}>Open</Link></td>
        </tr>)}</tbody>
      </table></div> : <div className="empty-state"><h3>No manual orders yet.</h3><p>Create an order for an existing sale to start the fulfilment queue.</p></div>}
      <Link className="text-action" href="/admin/orders">View all orders</Link>
    </section>}
  </div>;
}
