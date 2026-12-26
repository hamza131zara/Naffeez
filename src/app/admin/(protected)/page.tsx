import { requireAdmin } from "@/lib/supabase/authorization";
import { hasAdminPermission } from "@/lib/supabase/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import Link from "next/link";

export const metadata = { title: "Admin overview" };

type RecentOrder = {
  id: string;
  order_number: string;
  customer_name_snapshot: string;
  status: string;
  source: string;
  total_minor: number;
  created_at: string;
};

export default async function AdminOverviewPage() {
  const { user, role } = await requireAdmin();
  const canViewOrders = hasAdminPermission(role, "orders.view");
  const environment = await getDeploymentEnvironment();
  let newOrderCount = 0;
  let fulfilmentCount = 0;
  let recentOrders: RecentOrder[] = [];

  if (canViewOrders) {
    const admin = createSupabaseAdminClient();
    const [newResult, fulfilmentResult, recentResult] = await Promise.all([
      admin.from("orders").select("id", { count: "exact", head: true })
        .eq("deployment_environment", environment).eq("status", "new"),
      admin.from("orders").select("id", { count: "exact", head: true })
        .eq("deployment_environment", environment)
        .in("status", ["confirmed", "processing", "packed", "ready_for_dispatch", "dispatched"]),
      admin.from("orders")
        .select("id,order_number,customer_name_snapshot,status,source,total_minor,created_at")
        .eq("deployment_environment", environment)
        .order("created_at", { ascending: false })
        .limit(8)
    ]);
    newOrderCount = newResult.count || 0;
    fulfilmentCount = fulfilmentResult.count || 0;
    recentOrders = (recentResult.data || []) as RecentOrder[];
  }

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div>
        <p className="eyebrow">NAFFEEZ OPERATIONS · {environment.toUpperCase()}</p>
        <h1>Overview</h1>
        <p>Welcome back, {user.user_metadata?.full_name || user.email}. Review incoming orders and continue fulfilment.</p>
      </div>
      <span className="admin-role-pill">{role.replaceAll("_", " ")}</span>
    </header>

    {canViewOrders ? <>
      <section className="admin-metric-grid">
        <div><span>New orders to review</span><strong>{newOrderCount}</strong></div>
        <div><span>In fulfilment</span><strong>{fulfilmentCount}</strong></div>
        <div><span>Recent orders</span><strong>{recentOrders.length}</strong></div>
      </section>
      <section className="admin-settings-panel admin-operations-dashboard">
        <div className="admin-panel-heading">
          <div>
            <p className="eyebrow">ORDER WORK QUEUE</p>
            <h2>Recent orders</h2>
            <p>Online and staff-entered orders for this environment.</p>
          </div>
          {hasAdminPermission(role, "orders.create") && <Link className="button button--primary" href="/admin/orders/new">Create manual order</Link>}
        </div>
        {recentOrders.length ? <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Source</th><th>Status</th><th>Total (PKR)</th><th>Created</th><th /></tr></thead>
            <tbody>{recentOrders.map((order) => <tr key={order.id}>
              <td><strong>{order.order_number}</strong></td>
              <td>{order.customer_name_snapshot}</td>
              <td>{order.source.replaceAll("_", " ")}</td>
              <td><span className={"admin-status-pill " + (order.status === "new" ? "is-published" : "")}>{order.status.replaceAll("_", " ")}</span></td>
              <td>{(order.total_minor / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</td>
              <td>{new Date(order.created_at).toLocaleDateString("en-PK")}</td>
              <td><Link className="text-action" href={"/admin/orders/" + order.id}>Open</Link></td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty-state"><h3>No orders yet.</h3><p>Online and staff-entered orders will appear here when customers place them.</p></div>}
        <div className="admin-page-heading__actions">
          <Link className="button button--secondary" href="/admin/orders">View all orders</Link>
          <Link className="button button--secondary" href="/admin/notifications">View email delivery status</Link>
        </div>
      </section>
    </> : <section className="admin-settings-panel">
      <p className="eyebrow">WORKSPACE</p>
      <h2>Content and site settings</h2>
      <p>Use the navigation to manage storefront content and the modules available to your staff role.</p>
    </section>}
  </div>;
}
