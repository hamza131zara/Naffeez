import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/checkout-form";
import { CheckoutGuestSessionBootstrap } from "@/components/checkout-guest-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { canStartCheckout, getCheckoutReadiness } from "@/lib/checkout/readiness";

export const metadata = { title: "Secure checkout" };
export const dynamic = "force-dynamic";

export default async function CheckoutPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Check the environment's operational switch before creating a guest session.
  // Disabled checkout must not provision an anonymous Supabase user.
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: settings }, { data: zones }, { data: configuredMethods }] = await Promise.all([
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
  const hasConfiguredRoute = canStartCheckout(zones || [], configuredMethods || []);

  if (settings?.checkout_enabled !== true || !hasConfiguredRoute) {
    return <div className="container page-section--compact">
      <div className="empty-state">
        <p className="eyebrow">NAFFEEZ · SECURE CHECKOUT</p>
        <h1>Checkout is being prepared.</h1>
        <p>Your bag is saved. Online ordering opens for delivery areas with a configured delivery fee and an available payment method. You do not need to register or sign in.</p>
        {!hasConfiguredRoute && <div className="auth-message auth-message--error" role="alert">
          <strong>Checkout setup needs attention:</strong>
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
        <p>No sign-up, password or sign-in is required. We are preparing your secure checkout session.</p>
        <p className="form-note">Already have a Naffeez account? <Link href="/account/login?next=/checkout">Sign in</Link>. You can also continue without an account.</p>
      </header>
      <CheckoutGuestSessionBootstrap />
    </div>;
  }

  const guestMode = auth.user.is_anonymous === true;
  const [{ data: addresses }, { data: profile }, { data: methodRows }, params] = await Promise.all([
    supabase.from("customer_addresses")
      .select("id,label,recipient_name,phone,address_line1,address_line2,city,province,postal_code")
      .eq("user_id", auth.user.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("customer_profiles")
      .select("full_name")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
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
      <p>{guestMode
        ? "No account needed. Enter your delivery details and place your order."
        : "Your saved details are ready. Prices, stock, delivery and offers are confirmed by the server."}</p>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "guest-session"
        ? "We could not prepare guest checkout. Please refresh and try again, or contact Naffeez support."
        : params.error === "details"
          ? "Please complete your name, phone and delivery address before placing the order. Your order has not been submitted."
          : params.error === "proof-required"
            ? "For prepaid orders, attach a clear screenshot of your completed transfer before placing the order. JPG, PNG or PDF files up to 5 MB are accepted."
            : "We could not place that order. Your order was not confirmed. Verify your details, bag and payment selection, then try again."}
    </p>}
    {!guestMode && !profile?.full_name && <p className="auth-message auth-message--error">
      Complete your name in <Link href="/account">account settings</Link> before checkout.
    </p>}
    <CheckoutForm
      addresses={addresses || []}
      methods={methods}
      idempotencyKey={randomUUID()}
      guestMode={guestMode}
    />
  </div>;
}
