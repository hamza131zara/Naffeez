import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const guestSession = read("src/components/checkout-guest-session.tsx");
const checkoutPage = read("src/app/checkout/page.tsx");
const checkoutForm = read("src/components/checkout-form.tsx");
const checkoutActions = read("src/app/checkout/actions.ts");
const migration = read("supabase/migrations/20261223154507_guest_checkout_delivery_details.sql");
const databaseTypes = read("src/lib/supabase/database.types.ts");
const customerOrder = read("src/app/account/orders/[orderId]/page.tsx");
const adminOrder = read("src/app/admin/(protected)/orders/[orderId]/page.tsx");
const adminOrders = read("src/app/admin/(protected)/orders/page.tsx");
const paymentProof = read("src/components/payment-proof-upload.tsx");

test("checkout silently creates an anonymous session instead of redirecting to sign-up or login", () => {
  assert.match(guestSession, /signInAnonymously\(\)/);
  assert.match(guestSession, /router\.refresh\(\)/);
  assert.match(checkoutPage, /CheckoutGuestSessionBootstrap/);
  assert.match(checkoutPage, /auth\.user\.is_anonymous/);
  assert.doesNotMatch(checkoutPage, /redirect\("\/account\/login\?next=\/checkout"\)/);
});

test("guest checkout collects required delivery details and optional contact information", () => {
  for (const field of [
    "recipientName", "phone", "secondPhone", "email", "addressLine1",
    "addressLine2", "city", "province", "postalCode", "note"
  ]) {
    assert.ok(checkoutForm.includes(field), "Missing guest checkout field " + field);
  }
  assert.match(checkoutForm, /Second phone <small>\(optional\)<\/small>/);
  assert.match(checkoutForm, /Email <small>\(optional\)<\/small>/);
  assert.match(checkoutForm, /Delivery note <small>\(optional\)<\/small>/);
  assert.match(checkoutActions, /guestCheckoutDetailsSchema/);
  assert.match(checkoutActions, /phonePattern/);
  assert.match(checkoutActions, /resolveCheckoutAddress/);
  assert.match(checkoutActions, /parsed\.guestDetails && user\.is_anonymous !== true/);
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
  assert.match(customerOrder, /auth\.user\.is_anonymous/);
  assert.match(adminOrder, /Second phone/);
  assert.match(adminOrder, /customer_second_phone_snapshot/);
  assert.match(adminOrders, /customer_second_phone_snapshot/);
});

test("guest orders keep the existing payment proof flow bound to the temporary customer session", () => {
  assert.match(paymentProof, /userId \+ "\/" \+ orderId/);
  assert.match(paymentProof, /submitCheckoutPaymentProof/);
  assert.match(checkoutActions, /checkout_submit_payment_proof/);
});

test("prepaid customers attach their screenshot during order submission while COD stays one-step", () => {
  assert.match(checkoutForm, /payment_proof_file/);
  assert.match(checkoutForm, /accept="image\/jpeg,image\/png,application\/pdf"/);
  assert.match(checkoutForm, /Attach your payment screenshot/);
  assert.match(checkoutForm, /Place order & submit receipt/);
  assert.match(checkoutForm, /proofRequired && !paymentProofFile/);
  assert.match(checkoutActions, /checkout_preview_quote/);
  assert.match(checkoutActions, /proofRequired && !isSupportedProof/);
  assert.match(checkoutActions, /payment\.payment_status === "awaiting_proof"/);
  assert.match(checkoutActions, /\.from\("payment-proofs"\)\.upload/);
  assert.match(checkoutActions, /checkout_submit_payment_proof/);
  assert.match(checkoutActions, /proof=received/);
  assert.match(checkoutForm, /method_code !== "cod"/);
});

test("receipt uploads are private, size-limited and have a post-order fallback only for upload failures", () => {
  assert.match(checkoutActions, /5 \* 1024 \* 1024/);
  assert.match(checkoutActions, /image\/jpeg/);
  assert.match(checkoutActions, /image\/png/);
  assert.match(checkoutActions, /application\/pdf/);
  assert.match(checkoutActions, /\.storage\.from\("payment-proofs"\)\.remove/);
  assert.match(paymentProof, /Upload this secure upload only if the original receipt upload needs to be completed or replaced/);
});

test("guest checkout errors do not expose Supabase Auth setup instructions to customers", () => {
  assert.doesNotMatch(guestSession, /Allow anonymous sign-ins/);
  assert.match(guestSession, /We could not prepare guest checkout right now/);
  assert.match(checkoutPage, /proof-required/);
});

