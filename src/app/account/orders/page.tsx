import Link from "next/link";
import { redirect } from "next/navigation";
import { formatPKR } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export const metadata = { title: "Your orders" };

export default async function CustomerOrdersPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login?reason=not-configured");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/account/login?next=/account/orders");

  const guestMode = data.user.is_anonymous === true;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: orders, error: orderError } = await admin.from("orders")
    .select("id,order_number,status,total_minor,created_at")
    .eq("deployment_environment", environment)
    .eq("user_id", data.user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  const ids = (orders || []).map((order) => order.id);
  const { data: payments } = ids.length
    ? await admin.from("order_payments").select("order_id,payment_status,method_code")
      .eq("deployment_environment", environment).in("order_id", ids)
    : { data: [] };
  const paymentByOrder = new Map((payments || []).map((payment) => [payment.order_id, payment]));

  return <div className="container page-section account-page">
    <div className="account-heading">
      <div>
        <p className="eyebrow">{guestMode ? "GUEST CHECKOUT" : "YOUR NAFFEEZ ACCOUNT"}</p>
        <h1>{guestMode ? "Your guest order history" : "Your orders"}</h1>
        <p>Track order status and payment reviews.</p>
        {guestMode && <p className="form-note">Guest orders stay linked to this secure browser session.</p>}
      </div>
      {!guestMode && <Link className="button button--secondary" href="/account">Account settings</Link>}
    </div>
    {orderError && <p className="auth-message auth-message--error" role="alert">We could not load your orders. Please refresh the page.</p>}
    {(orders || []).length ? <div className="customer-order-list">
      {(orders || []).map((order) => {
        const payment = paymentByOrder.get(order.id);
        return <article className="customer-order-card" key={order.id}>
          <div className="customer-order-card__heading">
            <div>
              <p className="eyebrow">{order.order_number}</p>
              <h2>{order.status.replaceAll("_", " ")}</h2>
              <span>{new Date(order.created_at).toLocaleDateString("en-PK")}</span>
            </div>
            <strong>{formatPKR(order.total_minor)}</strong>
          </div>
          <p className="customer-order-card__payment">
            Payment: {payment?.payment_status?.replaceAll("_", " ") || "Not recorded"}
            {payment?.method_code ? " · " + payment.method_code.replaceAll("_", " ") : ""}
          </p>
          <Link className="text-action" href={"/account/orders/" + order.id}>View order details ↗</Link>
        </article>;
      })}
    </div> : <div className="empty-state">
      <h2>No online orders yet.</h2>
      <p>Your orders will appear here after you complete checkout.</p>
      <Link className="button button--primary" href="/shop">Explore Naffeez</Link>
    </div>}
  </div>;
}
