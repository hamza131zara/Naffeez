import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/checkout-form";
import { CheckoutGuestSessionBootstrap } from "@/components/checkout-guest-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { getCheckoutReadiness } from "@/lib/checkout/readiness";

export const metadata = { title: "Secure checkout" };
export const dynamic = "force-dynamic";

export default async function CheckoutPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: checkoutSwitch }, { data: zones }, { data: configuredMethods }] = await Promise.all([
    admin.from("checkout_settings")
      .select("checkout_enabled")
      .eq("deployment_environment", environment)
      .maybeSingle(),
    admin.from("delivery_zones")
      .select("id,zone_name,is_active,shipping_fee_minor,free_shipping_min_minor,cod_enabled,prepaid_enabled")
      .eq("deployment_environment", environment),
    admin.from("checkout_payment_methods")
      .select("method_code,is_active")
      .eq("deployment_environment", environment)
  ]);
  const readiness = getCheckoutReadiness(zones || [], configuredMethods || []);

  if (checkoutSwitch?.checkout_enabled !== true || !readiness.ready) {
    return <div className="container page-section--compact">
      <div className="empty-state">
        <p className="eyebrow">NAFFEEZ · SECURE CHECKOUT</p>
        <h1>Checkout is being prepared.</h1>
        <p>Your bag is saved. Online ordering will open once the store team has completed delivery and payment settings. You do not need to create an account.</p>
        {!readiness.ready && <div className="auth-message auth-message--error" role="alert">
          <strong>Store setup still needs attention:</strong>
          <ul>{readiness.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>}
        <Link className="button button--primary" href="/cart">Return to your bag</Link>
      </div>
    </div>;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login?reason=not-configured&next=/checkout");
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return <div className="container page-section--compact checkout-page">
      <header className="page-intro">
        <p className="eyebrow">NAFFEEZ · GUEST CHECKOUT</p>
        <h1>Continue without an account</h1>
        <p>No registration, password or sign-in is required. Enter your details and place your order.</p>
        <p className="form-note">Already have a Naffeez account? <Link href="/account/login?next=/checkout">Sign in is optional.</Link></p>
      </header>
      <CheckoutGuestSessionBootstrap />
    </div>;
  }

  const [{ data: methodRows }, params] = await Promise.all([
    admin.from("checkout_payment_methods")
      .select("method_code,display_name,provider_name,account_title,account_reference,bank_name,instructions,qr_storage_path")
      .eq("deployment_environment", environment)
      .eq("is_active", true)
      .order("sort_order"),
    searchParams
  ]);

  const methods = await Promise.all((methodRows || []).map(async (method) => {
    let qrUrl: string | null = null;
    if (method.qr_storage_path) {
      const { data } = await admin.storage.from("payment-qr").createSignedUrl(method.qr_storage_path, 60 * 30);
      qrUrl = data?.signedUrl || null;
    }
    return {
      ...method,
      method_code: method.method_code as "cod" | "easypaisa" | "bank_transfer",
      qrUrl
    };
  }));

  return <div className="container page-section--compact checkout-page">
    <header className="page-intro">
      <p className="eyebrow">NAFFEEZ · SECURE CHECKOUT</p>
      <h1>Complete your order</h1>
      <p>Sign-in is optional. Enter the delivery details for this order and place it. Existing signed-in customers keep the order linked to their account.</p>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "guest-session"
        ? "We could not start secure checkout. Please refresh and try again, or contact Naffeez support."
        : params.error === "details"
          ? "Please complete your name, phone, email and delivery address before placing the order. Your order has not been submitted."
          : "We could not place that order. Your order was not confirmed. Review your details and bag, then try again."}
    </p>}
    <CheckoutForm
      methods={methods}
      idempotencyKey={randomUUID()}
    />
  </div>;
}
