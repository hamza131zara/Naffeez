import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const guestSession = read("src/components/checkout-guest-session.tsx");
const checkoutPage = read("src/app/checkout/page.tsx");
const checkoutReadiness = read("src/lib/checkout/readiness.ts");
const checkoutForm = read("src/components/checkout-form.tsx");
const checkoutActions = read("src/app/checkout/actions.ts");
const migration = read("supabase/migrations/20261223154507_guest_checkout_delivery_details.sql");
const databaseTypes = read("src/lib/supabase/database.types.ts");
const customerOrder = read("src/app/account/orders/[orderId]/page.tsx");
const adminOrder = read("src/app/admin/(protected)/orders/[orderId]/page.tsx");
const adminOrders = read("src/app/admin/(protected)/orders/page.tsx");
const paymentProof = read("src/components/payment-proof-upload.tsx");
const invoicePreview = read("src/components/invoice-document-preview.tsx");
const notificationDispatch = read("src/lib/notifications/dispatch.ts");

test("checkout silently creates an anonymous session instead of redirecting to sign-up or login", () => {
  assert.match(guestSession, /signInAnonymously\(\)/);
  assert.match(guestSession, /router\.refresh\(\)/);
  assert.match(checkoutPage, /CheckoutGuestSessionBootstrap/);
  assert.match(checkoutPage, /No registration, password or sign-in is required/);
  assert.doesNotMatch(checkoutPage, /redirect\("\/account\/login\?next=\/checkout"\)/);
});

test("guest checkout requires the customer contact and delivery details needed for the order", () => {
  for (const field of [
    "recipientName", "phone", "secondPhone", "email", "addressLine1",
    "addressLine2", "city", "province", "postalCode", "note"
  ]) {
    assert.ok(checkoutForm.includes(field), "Missing guest checkout field " + field);
  }
  assert.match(checkoutForm, /<span>Email address<\/span>/);
  assert.match(checkoutForm, /type="email"[\s\S]*required/);
  assert.match(checkoutForm, /<span>Postal code<\/span>/);
  assert.match(checkoutForm, /pattern="\[0-9\]\{5\}"/);
  assert.match(checkoutActions, /email: z\.string\(\)\.trim\(\)\.email\(\)\.max\(254\)/);
  assert.match(checkoutActions, /postalCode: z\.string\(\)\.trim\(\)\.regex\(\/\^\\d\{5\}\$\//);
  assert.match(checkoutActions, /guestCheckoutDetailsSchema/);
  assert.match(checkoutActions, /phonePattern/);
  assert.match(checkoutActions, /resolveCheckoutAddress/);
  assert.doesNotMatch(checkoutActions, /parsed\.guestDetails && user\.is_anonymous !== true/);
  assert.match(checkoutActions, /second_phone: details\.secondPhone/);
  assert.match(checkoutActions, /contact_email: details\.email/);
});

test("guest checkout uses the existing server-authoritative quote and order transaction", () => {
  assert.match(checkoutActions, /checkout_preview_quote/);
  assert.match(checkoutActions, /checkout_create_order/);
  assert.match(checkoutActions, /p_address_id: resolvedAddressId/);
  assert.match(migration, /quantity_reserved = quantity_reserved \+ v_quantity/);
  assert.match(migration, /inventory_reservations/);
  assert.match(migration, /order_payments/);
  assert.match(migration, /payment_method_selected/);
  assert.match(migration, /voucher_redemptions/);
  assert.match(migration, /gift_card_transactions/);
});

test("guest sessions are not linked as permanent customer accounts and duplicate phone numbers are reused safely", () => {
  assert.match(migration, /auth_user\.is_anonymous/);
  assert.match(migration, /if v_is_anonymous then/);
  assert.match(migration, /linked_user_id, full_name, phone, second_phone/);
  assert.match(migration, /on conflict \(deployment_environment, phone_normalized\) do nothing/);
  assert.match(migration, /customer\.phone_normalized/);
  assert.match(migration, /customer_second_phone_snapshot/);
  assert.match(databaseTypes, /customer_second_phone_snapshot: string \| null/);
  assert.match(databaseTypes, /second_phone: string \| null/);
  assert.match(databaseTypes, /contact_email: string \| null/);
});

test("voucher customer limits are preserved across separate guest sessions using phone identity", () => {
  assert.match(migration, /prior_order\.customer_phone_snapshot/);
  assert.match(migration, /first_order_only/);
  assert.match(migration, /per_customer_redemption_limit/);
  assert.match(migration, /v_address\.contact_email/);
});

test("customer and admin order details display the alternate phone and guest delivery note", () => {
  assert.match(customerOrder, /customer_second_phone_snapshot/);
  assert.match(customerOrder, /delivery_instructions_snapshot/);
  assert.match(customerOrder, /auth\.user\?\.is_anonymous/);
  assert.match(adminOrder, /Second phone/);
  assert.match(adminOrder, /customer_second_phone_snapshot/);
  assert.match(adminOrders, /customer_second_phone_snapshot/);
});

test("guest orders keep the existing payment proof flow bound to the temporary customer session", () => {
  assert.match(paymentProof, /userId \+ "\/" \+ orderId/);
  assert.match(paymentProof, /submitCheckoutPaymentProof/);
  assert.match(checkoutActions, /checkout_submit_payment_proof/);
});


test("checkout availability and delivery readiness are checked before preparing a guest session", () => {
  const settingsGate = checkoutPage.indexOf("if (checkoutSwitch?.checkout_enabled !== true || !readiness.ready)");
  const guestBootstrap = checkoutPage.indexOf("<CheckoutGuestSessionBootstrap />");
  assert.ok(settingsGate >= 0);
  assert.ok(guestBootstrap > settingsGate);
  assert.match(checkoutPage, /getCheckoutReadiness/);
});

test("guest checkout is one details form with COD first and required email and postal code", () => {
  assert.match(checkoutForm, /methods\.find\(\(method\) => method\.method_code === "cod"\)/);
  assert.match(checkoutForm, /const orderedMethods = useMemo/);
  assert.match(checkoutForm, /orderedMethods\.map/);
  assert.match(checkoutForm, /Email address/);
  assert.match(checkoutForm, /required maxLength=\{254\}/);
  assert.match(checkoutForm, /Postal code/);
  assert.match(checkoutForm, /pattern="\[0-9\]\{5\}"/);
  assert.match(checkoutForm, /Place order/);
  assert.doesNotMatch(checkoutForm, /VERIFY ORDER|Verify prices, delivery/);
  assert.match(checkoutActions, /dispatchOrderEmails\(environment\)/);
  assert.match(checkoutActions, /email: z\.string\(\)\.trim\(\)\.email\(\)\.max\(254\)/);
  assert.match(checkoutActions, /postalCode: z\.string\(\)\.trim\(\)\.regex\(\/\^\\d\{5\}\$\//);
});

test("admin orders highlights new online orders and links directly to the invoice", () => {
  assert.match(adminOrders, /New orders awaiting confirmation/);
  assert.match(adminOrders, /customer_email_snapshot/);
  assert.match(adminOrders, /paymentByOrder/);
  assert.match(adminOrders, /\/invoice/);
  assert.match(invoicePreview, /Download PDF/);
  assert.match(invoicePreview, /download=1/);
});

test("admin order emails use the Super Admin address when no support inbox is configured", () => {
  assert.match(notificationDispatch, /SUPPORT_INBOX_EMAIL.*NAFFEEZ_SUPER_ADMIN_EMAIL/);
});


test("signed-in and guest customers use the same delivery form without saved-address or profile blockers", () => {
  assert.match(checkoutPage, /Sign-in is optional/);
  assert.match(checkoutPage, /Existing signed-in customers keep the order linked to their account/);
  assert.match(checkoutForm, /No account is required/);
  assert.doesNotMatch(checkoutForm, /Add a delivery address first|Choose a saved address/);
  assert.doesNotMatch(checkoutPage, /Complete your name in/);
  assert.doesNotMatch(checkoutActions, /parsed\.guestDetails && user\.is_anonymous !== true/);
  assert.match(checkoutActions, /insert\(\{ \.\.\.address, user_id: userId \}\)/);
});


test("checkout validation and order errors preserve entered details instead of redirecting and clearing the form", () => {
  assert.match(checkoutForm, /useActionState<CheckoutActionState, FormData>/);
  assert.match(checkoutForm, /action=\{formAction\}/);
  assert.match(checkoutForm, /checkoutState\.status === "error"/);
  assert.match(checkoutForm, /isPending \? "Placing order/);
  assert.match(checkoutActions, /type CheckoutParseResult/);
  assert.match(checkoutActions, /Please check these fields:/);
  assert.match(checkoutActions, /Your entries have been kept/);
  const orderAction = checkoutActions.slice(
    checkoutActions.indexOf("export async function createCustomerCheckoutOrder"),
    checkoutActions.indexOf("export async function submitCheckoutPaymentProof")
  );
  assert.match(orderAction, /if \(!parseResult\.ok\) return \{ status: "error", message: parseResult\.message \}/);
  assert.match(orderAction, /return \{ status: "error", message: publicCheckoutError\(error\.message\) \}/);
  assert.doesNotMatch(orderAction, /redirect\("\/checkout\?error=(details|checkout)"\)/);
});


test("checkout accepts canonical PostgreSQL UUID variant IDs regardless of the RFC version nibble", () => {
  const productionMediumVariantId = "c87314c2-22d3-b3a5-4ec8-8fe097a2a624";
  const postgresUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  assert.match(productionMediumVariantId, postgresUuidPattern);
  assert.match(checkoutActions, /const postgresUuid = z\.string\(\)\.regex\(/);
  assert.match(checkoutActions, /variant_id: postgresUuid\.transform\(/);
  assert.match(checkoutActions, /new Set\(parsed\.data\.map\(\(item\) => item\.variant_id\.toLowerCase\(\)\)\)/);
  assert.match(checkoutActions, /const uuid = z\.string\(\)\.uuid\(\)/);
});

test("incomplete delivery and payment settings block guest checkout before session creation", () => {
  const readinessGate = checkoutPage.indexOf("if (checkoutSwitch?.checkout_enabled !== true || !readiness.ready)");
  const authClient = checkoutPage.indexOf("const supabase = await createSupabaseServerClient()");
  assert.ok(readinessGate >= 0, "checkout readiness gate is required");
  assert.ok(authClient >= 0, "server auth client is required after checkout readiness");
  assert.ok(readinessGate < authClient, "delivery readiness must be checked before guest session creation");
  assert.match(checkoutPage, /getCheckoutReadiness/);
  assert.match(checkoutPage, /Your bag is saved/);
  assert.match(checkoutPage, /You do not need to create an account/);
  assert.match(checkoutReadiness, /shipping_fee_minor === null/);
  assert.match(checkoutReadiness, /codAvailable/);
  assert.match(checkoutReadiness, /prepaidAvailable/);
});
