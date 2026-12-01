import Link from "next/link";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatPKR } from "@/lib/format";
import { reviewCheckoutPayment } from "@/app/checkout/actions";

export const metadata = { title: "Payment Review" };

export default async function AdminPaymentsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  await requireAdminPermission("payments.review");
  const environment = await getDeploymentEnvironment();
  const params = await searchParams;
  const admin = createSupabaseAdminClient();

  const { data: payments, error } = await admin.from("order_payments").select("*")
    .eq("deployment_environment", environment)
    .order("created_at", { ascending: false })
    .limit(200);

  const orderIds = [...new Set((payments || []).map((payment) => payment.order_id))];
  const [{ data: orders }, { data: proofs }] = await Promise.all([
    orderIds.length
      ? admin.from("orders").select("id,order_number,customer_name_snapshot,customer_phone_snapshot,status")
        .in("id", orderIds).eq("deployment_environment", environment)
      : { data: [] },
    orderIds.length
      ? admin.from("payment_proofs").select("id,order_id,storage_path,proof_status,customer_reference,rejection_reason,created_at")
        .in("order_id", orderIds).eq("deployment_environment", environment)
      : { data: [] }
  ]);

  const orderById = new Map((orders || []).map((order) => [order.id, order]));
  const proofByOrder = new Map((proofs || []).map((proof) => [proof.order_id, proof]));
  const rows = await Promise.all((payments || []).map(async (payment) => {
    const proof = proofByOrder.get(payment.order_id) || null;
    let proofUrl: string | null = null;
    if (proof?.storage_path) {
      const { data } = await admin.storage.from("payment-proofs").createSignedUrl(proof.storage_path, 60 * 5);
      proofUrl = data?.signedUrl || null;
    }
    return { payment, order: orderById.get(payment.order_id) || null, proof, proofUrl };
  }));

  const waiting = rows.filter((row) => row.payment.payment_status === "proof_submitted").length;

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div>
        <p className="eyebrow">PHASE 4.2D · PAYMENTS</p>
        <h1>Payment review</h1>
        <p>Review private Easypaisa/bank receipts and record Cash on Delivery collections in {environment}.</p>
      </div>
      <span className="admin-status-pill">{waiting} receipts awaiting review</span>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">
      The payment review could not be completed ({params.error}).
    </p>}
    {params.updated && <p className="auth-message auth-message--success" role="status">Payment status updated.</p>}
    {error && <p className="auth-message auth-message--error">Payment records could not be loaded.</p>}

    <section className="admin-settings-panel">
      {(rows || []).length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Order / customer</th><th>Method</th><th>Amount due</th><th>Payment status</th><th>Receipt / reference</th><th>Review</th></tr></thead>
          <tbody>{rows.map(({ payment, order, proof, proofUrl }) => <tr key={payment.id}>
            <td>
              <strong><Link href={"/admin/orders/" + payment.order_id}>{order?.order_number || "Order"}</Link></strong>
              <small>{order?.customer_name_snapshot || "Customer"} · {order?.customer_phone_snapshot || "No phone"}</small>
            </td>
            <td>{payment.method_code.replaceAll("_", " ")}</td>
            <td>{formatPKR(payment.amount_due_minor)}</td>
            <td><span className="admin-status-pill">{payment.payment_status.replaceAll("_", " ")}</span></td>
            <td>{proof ? <>
              <strong>{proof.proof_status}</strong>
              <small>{proof.customer_reference || "No reference supplied"}</small>
              {proofUrl && <a className="text-action" href={proofUrl} target="_blank" rel="noreferrer">Open private receipt ↗</a>}
              {proof.rejection_reason && <small>{proof.rejection_reason}</small>}
            </> : payment.payment_status === "cod_due" ? "Cash on delivery" : "No receipt submitted"}</td>
            <td>{payment.payment_status === "proof_submitted" ? <div className="admin-payment-review-actions">
              <form action={reviewCheckoutPayment}>
                <input type="hidden" name="payment_id" value={payment.id} />
                <input type="hidden" name="decision" value="verified" />
                <button className="button button--primary" type="submit">Verify transfer</button>
              </form>
              <form action={reviewCheckoutPayment}>
                <input type="hidden" name="payment_id" value={payment.id} />
                <input type="hidden" name="decision" value="rejected" />
                <label className="admin-field">
                  <span>Rejection reason</span>
                  <input name="reason" minLength={3} maxLength={1000} required />
                </label>
                <button className="button button--secondary" type="submit">Reject & release stock</button>
              </form>
            </div> : payment.payment_status === "cod_due" ? <form action={reviewCheckoutPayment}>
              <input type="hidden" name="payment_id" value={payment.id} />
              <input type="hidden" name="decision" value="cod_collected" />
              <button className="button button--secondary" type="submit">Mark COD collected</button>
            </form> : <span className="form-note">No action required</span>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-state">
        <h2>No checkout payments yet.</h2>
        <p>Customer orders and submitted QR/bank receipts will appear here after checkout is enabled.</p>
      </div>}
    </section>
    <p className="form-note">
      Verify only after checking the transfer in the actual Easypaisa or bank account.
      Rejecting a submitted QR receipt cancels the pending order and releases reserved stock and gift-card value.
      COD collection is an administrative record, not a bank integration.
    </p>
  </div>;
}
