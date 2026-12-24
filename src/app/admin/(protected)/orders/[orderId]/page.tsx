import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { addManualOrderInternalNote, updateManualOrderStatus } from "../actions";

export const metadata = { title: "Order details" };

const NEXT: Record<string, string[]> = {
  new: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["packed", "cancelled"],
  packed: ["ready_for_dispatch"],
  ready_for_dispatch: ["dispatched"],
  dispatched: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: []
};

export default async function AdminOrderDetailPage({ params, searchParams }: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  const { role } = await requireAdminPermission("orders.view");
  const { orderId } = await params;
  const messages = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: order }, { data: items }, { data: events }, { data: payment }, { data: proof }] = await Promise.all([
    admin.from("orders").select("*").eq("id", orderId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("order_items").select("*").eq("order_id", orderId).order("line_number", { ascending: true }),
    admin.from("order_events").select("*").eq("order_id", orderId).order("created_at", { ascending: true }),
    admin.from("order_payments").select("*").eq("order_id", orderId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("payment_proofs").select("*").eq("order_id", orderId).eq("deployment_environment", environment).maybeSingle()
  ]);
  if (!order) notFound();

  const transitions = role === "fulfillment"
    ? (NEXT[order.status] || []).filter((value) =>
        (order.status === "processing" && value === "packed") ||
        (order.status === "packed" && value === "ready_for_dispatch") ||
        (order.status === "ready_for_dispatch" && value === "dispatched") ||
        (order.status === "dispatched" && value === "delivered")
      )
    : NEXT[order.status] || [];

  const canFulfill = hasAdminPermission(role, "orders.fulfill");
  const canManage = hasAdminPermission(role, "orders.manage");
  const canViewCustomer = hasAdminPermission(role, "customers.view");

  let proofUrl: string | null = null;
  if (proof?.storage_path) {
    const signed = await admin.storage.from("payment-proofs").createSignedUrl(proof.storage_path, 60 * 5);
    proofUrl = signed.data?.signedUrl || null;
  }

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div>
        <p className="eyebrow">ORDERS / DETAIL</p>
        <h1>{order.order_number}</h1>
        <p>Created {new Date(order.created_at).toLocaleString("en-PK")} · Source: {order.source.replaceAll("_", " ")}</p>
      </div>
      <div className="admin-page-heading__actions">
        <Link className="button button--primary" href={"/admin/orders/" + order.id + "/invoice"}>Print invoice</Link>
        <Link className="button button--secondary" href={"/admin/orders/" + order.id + "/parcel-label"}>Print parcel label</Link>
        <Link className="button button--secondary" href="/admin/orders">Back to orders</Link>
      </div>
    </header>
    {messages.error && <p className="auth-message auth-message--error" role="alert">
      {messages.error === "transition"
        ? "That status transition is not allowed for your role or current order state."
        : "The requested change could not be saved (" + messages.error + ")."}
    </p>}
    {(messages.created || messages.updated) && <p className="auth-message auth-message--success" role="status">
      {messages.created ? "Manual order created." : "Order updated."}
    </p>}

    <div className="admin-order-detail-grid">
      <section className="admin-settings-panel">
        <div className="admin-panel-heading">
          <div>
            <p className="eyebrow">ORDER STATUS</p>
            <h2>{order.status.replaceAll("_", " ")}</h2>
            <p>Updated {new Date(order.status_updated_at).toLocaleString("en-PK")}</p>
          </div>
          <span className={"admin-status-pill " + (order.status === "delivered" ? "is-published" : "")}>{order.status}</span>
        </div>
        {canFulfill && transitions.length > 0 && <form action={updateManualOrderStatus} className="admin-form-grid">
          <input type="hidden" name="orderId" value={order.id} />
          <label className="admin-field">
            <span>Move to status</span>
            <select name="status" required defaultValue="">
              <option value="" disabled>Select next status</option>
              {transitions.map((status) => <option value={status} key={status}>{status.replaceAll("_", " ")}</option>)}
            </select>
          </label>
          <label className="admin-field admin-field--wide">
            <span>Transition note (optional)</span>
            <input name="note" maxLength={2000} placeholder="Reason or handover note" />
          </label>
          <button className="button button--primary" type="submit">Save status change</button>
        </form>}
        {canManage && <form action={addManualOrderInternalNote} className="admin-form-grid admin-order-note-form">
          <input type="hidden" name="orderId" value={order.id} />
          <label className="admin-field admin-field--wide">
            <span>Internal staff note</span>
            <textarea name="internalNote" rows={3} maxLength={4000} defaultValue={order.internal_note || ""} />
          </label>
          <button className="button button--secondary" type="submit">Save internal note</button>
        </form>}
        {order.internal_note && <p className="admin-order-internal-note"><strong>Internal note:</strong> {order.internal_note}</p>}
      </section>

      <section className="admin-settings-panel">
        <div className="admin-panel-heading"><div><p className="eyebrow">CUSTOMER SNAPSHOT</p><h2>{order.customer_name_snapshot}</h2></div></div>
        <dl className="admin-order-definition-list">
          <div><dt>Phone / WhatsApp</dt><dd>{order.customer_phone_snapshot}</dd></div>
          <div><dt>Second phone</dt><dd>{order.customer_second_phone_snapshot || "Not provided"}</dd></div>
          <div><dt>Email</dt><dd>{order.customer_email_snapshot || "Not provided"}</dd></div>
          <div><dt>Delivery address</dt><dd>{order.address_line1_snapshot}{order.address_line2_snapshot ? ", " + order.address_line2_snapshot : ""}</dd></div>
          <div><dt>City / area</dt><dd>{order.city_snapshot}{order.province_snapshot ? ", " + order.province_snapshot : ""}</dd></div>
          <div><dt>Postal code</dt><dd>{order.postal_code_snapshot || "Not provided"}</dd></div>
          <div><dt>Delivery instructions</dt><dd>{order.delivery_instructions_snapshot || "None"}</dd></div>
          {canViewCustomer && <div><dt>Customer record</dt><dd><Link className="text-action" href={"/admin/customers/" + order.customer_id}>Open customer history</Link></dd></div>}
        </dl>
        {order.customer_note && <p><strong>Customer note:</strong> {order.customer_note}</p>}
      </section>
    </div>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">COURIER HANDOFF</p>
          <h2>Leopards manual booking details</h2>
          <p>After confirming the order, enter these exact customer details in the Leopards merchant portal. Naffeez does not book the parcel automatically.</p>
        </div>
        <span className="admin-status-pill">Manual booking</span>
      </div>
      <dl className="admin-order-definition-list">
        <div><dt>Recipient name</dt><dd>{order.customer_name_snapshot}</dd></div>
        <div><dt>Primary phone</dt><dd><a className="text-action" href={"tel:" + order.customer_phone_snapshot}>{order.customer_phone_snapshot}</a></dd></div>
        <div><dt>Alternate phone</dt><dd>{order.customer_second_phone_snapshot || "Not provided"}</dd></div>
        <div><dt>Customer email</dt><dd>{order.customer_email_snapshot
          ? <a className="text-action" href={"mailto:" + order.customer_email_snapshot + "?subject=" + encodeURIComponent("Naffeez order " + order.order_number)}>Email customer</a>
          : "Not provided"}</dd></div>
        <div><dt>Full delivery address</dt><dd>{order.address_line1_snapshot}{order.address_line2_snapshot ? ", " + order.address_line2_snapshot : ""}, {order.city_snapshot}{order.province_snapshot ? ", " + order.province_snapshot : ""}, Pakistan</dd></div>
        <div><dt>Postal code</dt><dd>{order.postal_code_snapshot || "Not provided"}</dd></div>
        <div><dt>Delivery instructions</dt><dd>{order.delivery_instructions_snapshot || "None"}</dd></div>
        {payment?.method_code === "cod" && <div><dt>Collect on delivery</dt><dd><strong>{formatPKR(order.total_minor)}</strong> · Cash on Delivery</dd></div>}
      </dl>
      <div className="form-note">
        <strong>Manual dispatch steps:</strong>
        <ol>
          <li>Confirm the order and its payment method in Naffeez.</li>
          <li>Book the shipment in the Leopards merchant portal using the recipient, phone, email and address above.</li>
          <li>For COD, enter the order total as the collection amount only if the customer selected Cash on Delivery.</li>
          <li>After Leopards accepts the parcel and issues its tracking/CN number, mark the order as Dispatched in Naffeez. Leopards handles its own customer tracking SMS/email based on the contact details entered in its booking.</li>
        </ol>
      </div>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">ORDER ITEMS</p><h2>Items and totals</h2></div></div>
      {(items || []).length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Item snapshot</th><th>SKU</th><th>Size / colour</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead>
          <tbody>{(items || []).map((item) => <tr key={item.id}>
            <td><strong>{item.title_snapshot}</strong></td>
            <td>{item.sku_snapshot || "—"}</td>
            <td>{[item.size_snapshot, item.color_snapshot].filter(Boolean).join(" / ") || "—"}</td>
            <td>{item.quantity}</td>
            <td>{formatPKR(item.unit_price_minor)}</td>
            <td>{formatPKR(item.line_total_minor)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p>No line items.</p>}
      <dl className="admin-order-totals">
        <div><dt>Subtotal</dt><dd>{formatPKR(order.subtotal_minor)}</dd></div>
        <div><dt>Shipping</dt><dd>{formatPKR(order.shipping_minor)}</dd></div>
        {order.discount_minor > 0 && <div><dt>Voucher discount</dt><dd>−{formatPKR(order.discount_minor)}</dd></div>}
        {order.gift_card_minor > 0 && <div><dt>Gift card</dt><dd>−{formatPKR(order.gift_card_minor)}</dd></div>}
        <div><dt>Total</dt><dd>{formatPKR(order.total_minor)}</dd></div>
      </dl>
      <p className="form-note">
        Stock allocation: <strong>{order.stock_allocation_status.replaceAll("_", " ")}</strong>.
        Stock is reserved at online checkout and deducted from on-hand quantity only when the order is dispatched.
      </p>
    </section>

    {payment && <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">PAYMENT RECORD</p><h2>{payment.payment_status.replaceAll("_", " ")}</h2></div></div>
      <dl className="admin-order-definition-list">
        <div><dt>Method</dt><dd>{payment.method_code.replaceAll("_", " ")}</dd></div>
        <div><dt>Amount due</dt><dd>{formatPKR(payment.amount_due_minor)}</dd></div>
        <div><dt>Amount paid</dt><dd>{formatPKR(payment.amount_paid_minor)}</dd></div>
        {payment.customer_reference && <div><dt>Transaction reference</dt><dd>{payment.customer_reference}</dd></div>}
        {payment.review_note && <div><dt>Review note</dt><dd>{payment.review_note}</dd></div>}
        {proof && <div><dt>Receipt</dt><dd>{proof.proof_status}{proofUrl ? <> · <a className="text-action" href={proofUrl} target="_blank" rel="noreferrer">Open private receipt ↗</a></> : ""}</dd></div>}
      </dl>
      <Link className="text-action" href="/admin/payments">Open payment review queue ↗</Link>
    </section>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">ORDER HISTORY</p><h2>Status and activity timeline</h2></div></div>
      {(events || []).length ? <ol className="admin-order-timeline">
        {(events || []).map((event) => <li key={event.id}>
          <div>
            <strong>{event.event_type.replaceAll("_", " ")}</strong>
            {event.from_status && event.to_status
              ? <span>{event.from_status.replaceAll("_", " ")} → {event.to_status.replaceAll("_", " ")}</span>
              : null}
          </div>
          {event.note && <p>{event.note}</p>}
          <time>{new Date(event.created_at).toLocaleString("en-PK")}</time>
        </li>)}
      </ol> : <p>No status events recorded.</p>}
    </section>
  </div>;
}
