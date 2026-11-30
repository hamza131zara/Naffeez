import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { updateManualCustomer } from "../../orders/actions";

export const metadata = { title: "Customer record" };

export default async function AdminCustomerDetailPage({ params, searchParams }: {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  const { role } = await requireAdminPermission("customers.view");
  const { customerId } = await params;
  const messages = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) notFound();
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: customer }, { data: orders }] = await Promise.all([
    admin.from("customers").select("*").eq("id", customerId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("orders").select("id,order_number,status,source,total_minor,created_at").eq("customer_id", customerId).eq("deployment_environment", environment).order("created_at", { ascending: false }).limit(100)
  ]);
  if (!customer) notFound();
  const canManage = hasAdminPermission(role, "customers.manage");

  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">CUSTOMER DIRECTORY / RECORD</p><h1>{customer.full_name}</h1>
      <p>{customer.phone}{customer.email ? " · " + customer.email : ""}</p></div>
      <Link className="button button--secondary" href="/admin/customers">Back to customers</Link></header>
    {messages.error && <p className="auth-message auth-message--error" role="alert">Customer changes could not be saved ({messages.error}).</p>}
    {messages.updated && <p className="auth-message auth-message--success" role="status">Customer record updated.</p>}
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">CUSTOMER DETAILS</p><h2>Contact record</h2>
        <p>Edits affect the customer directory only. Existing order recipient/contact snapshots remain unchanged.</p></div></div>
      {canManage ? <form action={updateManualCustomer} className="admin-form-grid">
        <input type="hidden" name="customerId" value={customer.id} />
        <label className="admin-field"><span>Full name</span><input name="full_name" required minLength={2} maxLength={120} defaultValue={customer.full_name} /></label>
        <label className="admin-field"><span>Mobile / WhatsApp</span><input name="phone" required minLength={7} maxLength={24} defaultValue={customer.phone} /></label>
        <label className="admin-field"><span>Email</span><input name="email" type="email" maxLength={254} defaultValue={customer.email || ""} /></label>
        <label className="admin-field admin-field--wide"><span>Internal staff note</span><textarea name="internal_note" rows={3} maxLength={2000} defaultValue={customer.internal_note || ""} /></label>
        <button className="button button--primary" type="submit">Save customer record</button>
      </form> : <dl className="admin-order-definition-list">
        <div><dt>Name</dt><dd>{customer.full_name}</dd></div><div><dt>Mobile / WhatsApp</dt><dd>{customer.phone}</dd></div>
        <div><dt>Email</dt><dd>{customer.email || "Not provided"}</dd></div><div><dt>Internal note</dt><dd>{customer.internal_note || "None"}</dd></div>
      </dl>}
    </section>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">ORDER HISTORY</p><h2>{(orders || []).length} orders</h2></div></div>
      {(orders || []).length ? <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>Order</th><th>Source</th><th>Status</th><th>Total</th><th>Created</th><th></th></tr></thead>
        <tbody>{(orders || []).map((order) => <tr key={order.id}>
          <td><strong>{order.order_number}</strong></td><td>{order.source.replaceAll("_", " ")}</td>
          <td><span className="admin-status-pill">{order.status.replaceAll("_", " ")}</span></td>
          <td>{formatPKR(order.total_minor)}</td><td>{new Date(order.created_at).toLocaleDateString("en-PK")}</td>
          <td><Link className="text-action" href={"/admin/orders/" + order.id}>Open order</Link></td>
        </tr>)}</tbody>
      </table></div> : <div className="empty-state"><p>This customer has no orders yet.</p></div>}
      {canManage && <Link className="button button--secondary" href={"/admin/orders/new"}>Create another order</Link>}
    </section>
  </div>;
}
