import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatPKR } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { PaymentProofUpload } from "@/components/payment-proof-upload";
import { CheckoutOrderCreatedCleanup } from "@/components/checkout-order-created-cleanup";
import { verifyGuestOrderAccessToken } from "@/lib/orders/guest-order-access";
import { resendGuestOrderAccessEmail } from "../actions";

export const metadata = { title: "Order details" };

export default async function CustomerOrderDetailPage({ params, searchParams }: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ created?: string; proof?: string; error?: string; access?: string; link?: string }>;
}) {
  const { orderId } = await params;
  const messages = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: auth } = supabase ? await supabase.auth.getUser() : { data: { user: null } };

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin.from("orders")
    .select("*")
    .eq("id", orderId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!order?.user_id) notFound();

  const sessionOwnsOrder = Boolean(auth.user && auth.user.id === order.user_id);
  const tokenOwnsOrder = verifyGuestOrderAccessToken(orderId, order.user_id, messages.access);
  if (!sessionOwnsOrder && !tokenOwnsOrder) {
    redirect("/account/login?next=/account/orders/" + orderId);
  }
  const guestLinkOnly = !sessionOwnsOrder && tokenOwnsOrder;
  const viewerUserId = order.user_id;

  const [{ data: items }, { data: payment }, { data: proof }] = await Promise.all([
    admin.from("order_items").select("*").eq("order_id", orderId).order("line_number", { ascending: true }),
    admin.from("order_payments").select("*").eq("order_id", orderId).eq("deployment_environment", environment).maybeSingle(),
    guestLinkOnly
      ? Promise.resolve({ data: null })
      : admin.from("payment_proofs").select("*").eq("order_id", orderId).eq("user_id", viewerUserId).maybeSingle()
  ]);

  let qrUrl: string | null = null;
  const qrPath = payment?.qr_storage_path_snapshot || null;
  if (qrPath) {
    const signed = await admin.storage.from("payment-qr").createSignedUrl(qrPath, 60 * 30);
    qrUrl = signed.data?.signedUrl || null;
  }
  const paymentMethod = payment ? {
    display_name: payment.display_name_snapshot || payment.method_code,
    account_title: payment.account_title_snapshot,
    account_reference: payment.account_reference_snapshot,
    bank_name: payment.bank_name_snapshot,
    instructions: payment.instructions_snapshot,
    qrUrl
  } : null;

  let proofUrl: string | null = null;
  if (proof?.storage_path) {
    const signedProof = await admin.storage.from("payment-proofs").createSignedUrl(proof.storage_path, 60 * 5);
    proofUrl = signedProof.data?.signedUrl || null;
  }

  return <div className="container page-section account-page">
    {messages.created && <CheckoutOrderCreatedCleanup />}
    <header className="account-heading">
      <div>
        <p className="eyebrow">ORDER CONFIRMATION</p>
        <h1>{order.order_number}</h1>
        <p>Status: <strong>{order.status.replaceAll("_", " ")}</strong></p>
      </div>
      <div className="account-heading__actions">
        <Link className="button button--primary" href={"/account/orders/" + order.id + "/invoice" + (messages.access ? "?access=" + encodeURIComponent(messages.access) : "")}>View / print invoice</Link>
        <Link className="button button--secondary" href="/account/orders">All orders</Link>
      </div>
    </header>
    {messages.created && <p className="auth-message auth-message--success" role="status">
      Your order has been created. Review your payment instructions below.
    </p>}
    {auth.user?.is_anonymous && sessionOwnsOrder && <div className="form-note">
      This order was placed using guest checkout. No password or permanent customer account was required. You can email yourself a secure link to reopen this order on another device.
      <form action={resendGuestOrderAccessEmail} className="account-inline-form">
        <input type="hidden" name="orderId" value={order.id} />
        <button className="text-action" type="submit">Email me a secure order link</button>
      </form>
    </div>}
    {messages.link === "sent" && <p className="auth-message auth-message--success" role="status">A fresh secure order link has been emailed to your order email address.</p>}
    {messages.link === "queued" && <p className="auth-message auth-message--success" role="status">Your secure order link has been queued for email delivery.</p>}
    {messages.link === "error" && <p className="auth-message auth-message--error" role="alert">We could not resend the secure order link. Please contact Naffeez support.</p>}
    {messages.proof === "received" && <p className="auth-message auth-message--success" role="status">
      Your payment receipt has been submitted securely and is awaiting review.
    </p>}
    {messages.error && <p className="auth-message auth-message--error" role="alert">
      We could not submit that receipt. Check the payment hold and try again.
    </p>}

    <div className="customer-order-detail-grid">
      <section className="account-panel">
        <p className="eyebrow">ORDER ITEMS</p>
        <h2>Items</h2>
        {(items || []).map((item) => <div className="customer-order-item" key={item.id}>
          <div>
            <strong>{item.title_snapshot}</strong>
            <span>{[item.color_snapshot, item.size_snapshot].filter(Boolean).join(" · ") || "Selected variant"} × {item.quantity}</span>
          </div>
          <strong>{formatPKR(item.line_total_minor)}</strong>
        </div>)}
        <div className="customer-order-totals">
          <div><span>Subtotal</span><strong>{formatPKR(order.subtotal_minor)}</strong></div>
          <div><span>Delivery</span><strong>{formatPKR(order.shipping_minor)}</strong></div>
          {order.discount_minor > 0 && <div><span>Voucher discount</span><strong>−{formatPKR(order.discount_minor)}</strong></div>}
          {order.gift_card_minor > 0 && <div><span>Gift card</span><strong>−{formatPKR(order.gift_card_minor)}</strong></div>}
          <div className="customer-order-grand-total"><span>Total payable</span><strong>{formatPKR(order.total_minor)}</strong></div>
        </div>
      </section>

      <section className="account-panel">
        <p className="eyebrow">PAYMENT</p>
        <h2>{payment?.payment_status?.replaceAll("_", " ") || "Payment pending"}</h2>
        <p>Method: {paymentMethod?.display_name || payment?.method_code || "Not selected"}</p>
        {paymentMethod && payment?.method_code !== "cod" && <>
          {paymentMethod.qrUrl && <div className="checkout-qr">
            <Image src={paymentMethod.qrUrl} alt={paymentMethod.display_name + " QR code"} width={220} height={220} unoptimized />
          </div>}
          {paymentMethod.account_title && <p><strong>Account title:</strong> {paymentMethod.account_title}</p>}
          {paymentMethod.bank_name && <p><strong>Bank:</strong> {paymentMethod.bank_name}</p>}
          {paymentMethod.account_reference && <p><strong>Account / mobile:</strong> {paymentMethod.account_reference}</p>}
          {paymentMethod.instructions && <p>{paymentMethod.instructions}</p>}
        </>}
        {payment?.payment_status === "awaiting_proof" && !guestLinkOnly && auth.user && <PaymentProofUpload userId={auth.user.id} orderId={order.id} />}
        {payment?.payment_status === "proof_submitted" && <p className="auth-message auth-message--success">
          Receipt received. Naffeez will review it within the configured review window.
        </p>}
        {payment?.payment_status === "verified" && <p className="auth-message auth-message--success">Your transfer has been verified.</p>}
        {payment?.payment_status === "cod_due" && <p>Pay {formatPKR(payment.amount_due_minor)} when your parcel arrives.</p>}
        {payment?.payment_status === "cod_collected" && <p className="auth-message auth-message--success">Cash on Delivery payment has been recorded as collected.</p>}
        {payment?.payment_status === "rejected" && <p className="auth-message auth-message--error">
          The submitted receipt was rejected. {payment.review_note || "Contact Naffeez support for help."}
        </p>}
        {payment?.payment_status === "expired" && <p className="auth-message auth-message--error">
          The payment hold expired and reserved stock was released. Start a new checkout if you still want these items.
        </p>}
        {proofUrl && <p><a className="text-link" href={proofUrl} target="_blank" rel="noreferrer">View your submitted receipt ↗</a></p>}
      </section>
    </div>

    <section className="account-panel customer-order-address">
      <p className="eyebrow">DELIVERY ADDRESS</p>
      <h2>{order.customer_name_snapshot}</h2>
      <p>Phone / WhatsApp: {order.customer_phone_snapshot}</p>
      {order.customer_second_phone_snapshot && <p>Second phone: {order.customer_second_phone_snapshot}</p>}
      {order.customer_email_snapshot && <p>Email: {order.customer_email_snapshot}</p>}
      <p>{order.address_line1_snapshot}{order.address_line2_snapshot ? ", " + order.address_line2_snapshot : ""}</p>
      <p>{order.city_snapshot}{order.province_snapshot ? ", " + order.province_snapshot : ""}{order.postal_code_snapshot ? " " + order.postal_code_snapshot : ""}, Pakistan</p>
      {order.delivery_instructions_snapshot && <p>Delivery note: {order.delivery_instructions_snapshot}</p>}
    </section>
  </div>;
}
