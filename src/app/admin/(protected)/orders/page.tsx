import Link from "next/link";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission, hasAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export const metadata = { title: "Orders" };

const STATUSES = ["new", "confirmed", "processing", "packed", "ready_for_dispatch", "dispatched", "delivered", "cancelled", "returned"];
const SOURCES = ["whatsapp", "phone", "social", "in_person", "other"];

export default async function AdminOrdersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; source?: string; from?: string; to?: string; page?: string; error?: string }>;
}) {
  const { role } = await requireAdminPermission("orders.view");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const pageNumber = Math.max(0, Math.min(999, Number.parseInt(params.page || "0", 10) || 0));
  const rawSearch = (params.q || "").replace(/[^a-zA-Z0-9 +\-]/g, "").trim().slice(0, 60);
  const status = STATUSES.includes(params.status || "") ? params.status! : "";
  const source = SOURCES.includes(params.source || "") ? params.source! : "";
  const dateValue = (value?: string) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  const fromDate = dateValue(params.from);
  const toDate = dateValue(params.to);
  let query = admin.from("orders")
    .select("id,order_number,customer_name_snapshot,customer_phone_snapshot,customer_second_phone_snapshot,status,source,total_minor,created_at,order_items(id)", { count: "exact" })
    .eq("deployment_environment", environment)
    .order("created_at", { ascending: false })
    .range(pageNumber * 50, pageNumber * 50 + 49);
  if (status) query = query.eq("status", status);
  if (source) query = query.eq("source", source);
  if (fromDate) query = query.gte("created_at", fromDate + "T00:00:00.000Z");
  if (toDate) query = query.lt("created_at", new Date(Date.parse(toDate + "T00:00:00.000Z") + 86400000).toISOString());
  if (rawSearch) {
    const pattern = "%" + rawSearch + "%";
    query = query.or("order_number.ilike." + pattern + ",customer_name_snapshot.ilike." + pattern + ",customer_phone_snapshot.ilike." + pattern + ",customer_second_phone_snapshot.ilike." + pattern);
  }
  const { data: orders, error, count } = await query;
  const { data: newOrders } = await admin.from("orders")
    .select("id,order_number,customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,city_snapshot,postal_code_snapshot,total_minor,created_at")
    .eq("deployment_environment", environment)
    .eq("status", "new")
    .order("created_at", { ascending: true })
    .limit(20);
  const newOrderIds = (newOrders || []).map((order) => order.id);
  const { data: newOrderPayments } = newOrderIds.length
    ? await admin.from("order_payments")
        .select("order_id,method_code,payment_status")
        .eq("deployment_environment", environment)
        .in("order_id", newOrderIds)
    : { data: [] };
  const paymentByOrder = new Map((newOrderPayments || []).map((payment) => [payment.order_id, payment]));
  const canCreate = hasAdminPermission(role, "orders.create");
  const totalPages = Math.max(1, Math.ceil((count || 0) / 50));

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">PHASE 4.2C · OPERATIONAL ORDER MANAGEMENT</p><h1>Orders</h1>
        <p>Record existing orders, track fulfilment and keep an auditable order timeline.</p></div>
      {canCreate && <Link className="button button--primary" href="/admin/orders/new">Create manual order</Link>}
    </header>

    {params.error && <p className="auth-message auth-message--error" role="alert">The requested order operation could not be completed ({params.error}).</p>}
    {error && <p className="auth-message auth-message--error" role="alert">Orders could not be loaded. Check the database connection and try again.</p>}

    {(newOrders || []).length > 0 && <section className="admin-settings-panel" aria-labelledby="new-orders-heading">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">ACTION REQUIRED</p>
          <h2 id="new-orders-heading">New orders awaiting confirmation</h2>
          <p>{newOrders!.length} new order{newOrders!.length === 1 ? "" : "s"} need a manual review. Confirm customer details and payment, then prepare the parcel.</p>
        </div>
        <span className="admin-status-pill">{newOrders!.length} new</span>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Order / customer</th><th>Contact</th><th>Delivery</th><th>Payment</th><th>Total</th><th>Received</th><th>Action</th></tr></thead>
          <tbody>{newOrders!.map((order) => {
            const payment = paymentByOrder.get(order.id);
            const subject = "Naffeez order " + order.order_number;
            const body = "Hello " + order.customer_name_snapshot + ",\n\nThank you for your order " + order.order_number + ". We are reviewing the details and will contact you with any update.\n\nNaffeez";
            return <tr key={order.id}>
              <td><strong>{order.order_number}</strong><small>{order.customer_name_snapshot}</small></td>
              <td><a className="text-action" href={"tel:" + order.customer_phone_snapshot}>{order.customer_phone_snapshot}</a>
                {order.customer_email_snapshot && <small><a className="text-action" href={"mailto:" + order.customer_email_snapshot + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body)}>Email customer</a></small>}
              </td>
              <td>{order.city_snapshot}{order.postal_code_snapshot ? " · " + order.postal_code_snapshot : ""}</td>
              <td>{payment?.method_code?.replaceAll("_", " ") || "—"}<small>{payment?.payment_status?.replaceAll("_", " ") || "—"}</small></td>
              <td>{formatPKR(order.total_minor)}</td>
              <td>{new Date(order.created_at).toLocaleString("en-PK")}</td>
              <td><Link className="text-action" href={"/admin/orders/" + order.id}>Review order ↗</Link></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>}

    <section className="admin-metric-grid">
      <div><span>Matching orders</span><strong>{count || 0}</strong></div>
      <div><span>Page</span><strong>{pageNumber + 1} / {totalPages}</strong></div>
      <div><span>Environment</span><strong>{environment}</strong></div>
    </section>

    <section className="admin-settings-panel">
      <form method="get" className="admin-form-grid admin-order-filter">
        <label className="admin-field"><span>Search order / customer / phone</span><input name="q" defaultValue={params.q || ""} maxLength={60} placeholder="NF-STG…, name or mobile number" /></label>
        <label className="admin-field"><span>Status</span><select name="status" defaultValue={status}><option value="">All statuses</option>{STATUSES.map((value) => <option value={value} key={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
        <label className="admin-field"><span>Source</span><select name="source" defaultValue={source}><option value="">All sources</option>{SOURCES.map((value) => <option value={value} key={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
        <label className="admin-field"><span>From date</span><input name="from" type="date" defaultValue={fromDate} /></label>
        <label className="admin-field"><span>To date</span><input name="to" type="date" defaultValue={toDate} /></label>
        <button className="button button--secondary" type="submit">Apply filters</button>
      </form>
      {(orders || []).length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Order</th><th>Customer</th><th>Source</th><th>Items</th><th>Total</th><th>Status</th><th>Created</th><th></th></tr></thead>
          <tbody>{(orders || []).map((order) => (
            <tr key={order.id}>
              <td><strong>{order.order_number}</strong></td>
              <td><strong>{order.customer_name_snapshot}</strong><small>{order.customer_phone_snapshot}</small>{order.customer_second_phone_snapshot && <small>Alt: {order.customer_second_phone_snapshot}</small>}</td>
              <td>{order.source.replaceAll("_", " ")}</td>
              <td>{order.order_items.length}</td>
              <td>{formatPKR(order.total_minor)}</td>
              <td><span className={"admin-status-pill " + (["delivered"].includes(order.status) ? "is-published" : "")}>{order.status.replaceAll("_", " ")}</span></td>
              <td>{new Date(order.created_at).toLocaleDateString("en-PK")}</td>
              <td><Link className="text-action" href={"/admin/orders/" + order.id}>Open</Link></td>
            </tr>
          ))}</tbody>
        </table>
      </div> : <div className="empty-state"><h2>No orders found.</h2><p>Manual orders from WhatsApp, phone, social and in-person sales will appear here.</p>{canCreate && <Link className="button button--secondary" href="/admin/orders/new">Create the first order</Link>}</div>}
      <div className="admin-pagination">
        {pageNumber > 0 && <Link className="button button--secondary" href={"/admin/orders?" + new URLSearchParams({ q: rawSearch, status, source, from: fromDate, to: toDate, page: String(pageNumber - 1) })}>Previous</Link>}
        {pageNumber + 1 < totalPages && <Link className="button button--secondary" href={"/admin/orders?" + new URLSearchParams({ q: rawSearch, status, source, from: fromDate, to: toDate, page: String(pageNumber + 1) })}>Next</Link>}
      </div>
    </section>
    <p className="form-note">Online orders appear here automatically. Review payment, contact the customer when needed, prepare the parcel and book delivery manually with the courier. Update the order status after the courier accepts the parcel.</p>
  </div>;
}
