import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const checkoutMigration = read("supabase/migrations/20261130214559_customer_checkout_payments_promotions.sql");
const totalConstraint = read("supabase/migrations/20261130215233_orders_discount_total_constraint.sql");
const stockAndBenefits = read("supabase/migrations/20261130215330_release_checkout_giftcards_and_vouchers.sql");
const quoteAndIssue = read("supabase/migrations/20261130215403_checkout_quote_and_gift_card_issue_hardening.sql");
const receiptWindow = read("supabase/migrations/20261130220917_checkout_proof_review_timeout_and_giftcard_recipient.sql");
const paymentSnapshots = read("supabase/migrations/20261130221504_checkout_payment_instruction_snapshots.sql");
const proofExpiry = read("supabase/migrations/20261130221809_checkout_review_expiry_proof_state.sql");
const replayTotalConstraint = read("supabase/migrations/20261201000500_orders_discount_total_constraint.sql");
const releaseHardening = read("supabase/migrations/20261201001000_release_checkout_giftcards_and_vouchers.sql");
const quoteHardening = read("supabase/migrations/20261201002000_checkout_quote_and_gift_card_issue_hardening.sql");
const countrywideDelivery = read("supabase/migrations/20261201050000_countrywide_delivery_rules.sql");

const checkoutActions = read("src/app/checkout/actions.ts");
const checkoutPage = read("src/app/checkout/page.tsx");
const checkoutForm = read("src/components/checkout-form.tsx");
const cartView = read("src/components/cart-view.tsx");
const proofUpload = read("src/components/payment-proof-upload.tsx");
const customerOrderPage = read("src/app/account/orders/[orderId]/page.tsx");
const customerOrdersPage = read("src/app/account/orders/page.tsx");
const checkoutSettingsActions = read("src/app/admin/(protected)/checkout-settings/actions.ts");
const checkoutSettingsPage = read("src/app/admin/(protected)/checkout-settings/page.tsx");
const promotionActions = read("src/app/admin/(protected)/promotions/actions.ts");
const paymentReviewPage = read("src/app/admin/(protected)/payments/page.tsx");
const permissionMap = read("src/lib/supabase/permissions.ts");
const adminNavigation = read("src/components/admin-shell.tsx");
const catalogQueries = read("src/lib/catalog/queries.ts");
const maintenanceRoute = read("src/app/api/internal/maintenance/route.ts");
const databaseTypes = read("src/lib/supabase/database.types.ts");

test("checkout data model is environment-scoped, private and starts disabled", () => {
  for (const table of [
    "checkout_settings", "delivery_zones", "checkout_payment_methods", "promotion_vouchers",
    "voucher_redemptions", "gift_cards", "gift_card_transactions", "order_payments",
    "payment_proofs", "inventory_reservations"
  ]) {
    assert.ok(checkoutMigration.includes("create table if not exists public." + table));
    assert.ok(checkoutMigration.includes("alter table public." + table + " enable row level security"));
    assert.ok(databaseTypes.includes(table + ": {"));
  }
  assert.ok(checkoutMigration.includes("deployment_environment text not null"));
  assert.ok(checkoutMigration.includes("checkout_enabled boolean default false not null"));
  assert.ok(checkoutMigration.includes("('staging','cod','Cash on Delivery',false,1)"));
  assert.ok(checkoutMigration.includes("('production','bank_transfer','Bank Transfer QR',false,3)"));
  assert.ok(checkoutMigration.includes("revoke all on table public.checkout_settings"));
  assert.ok(checkoutMigration.includes("grant all on table public.checkout_settings"));
  assert.ok(!checkoutMigration.includes("create extension if not exists pg_cron"));
});

test("server quote reads catalogue prices and validates stock, address and delivery coverage", () => {
  for (const expected of [
    "function private.checkout_calculate_quote",
    "public.customer_addresses",
    "public.delivery_zones",
    "public.product_variants",
    "public.products",
    "price_override_minor",
    "quantity_available",
    "for update"
  ]) assert.ok(checkoutMigration.includes(expected), "missing quote validation: " + expected);
  assert.ok(checkoutActions.includes("supabase.auth.getUser()"));
  assert.ok(checkoutActions.includes("checkout_preview_quote"));
  assert.ok(checkoutActions.includes("checkout_create_order"));
  assert.ok(checkoutActions.includes("p_items: parsed.items"));
  assert.ok(checkoutActions.includes("p_gift_card_hash"));
  assert.ok(checkoutForm.includes("variant_id: line.variantId"));
  assert.ok(checkoutForm.includes("useActionState<CheckoutActionState, FormData>"));
  assert.ok(checkoutForm.includes("action={formAction}"));
  assert.ok(checkoutForm.includes("Place order"));
  assert.ok(!checkoutForm.includes("Verify prices, delivery & offers"));
  assert.ok(checkoutActions.includes('from("customer_addresses")'));
});

test("online order creation reserves inventory atomically and is idempotent", () => {
  for (const expected of [
    "function public.checkout_create_order",
    "p_idempotency_key",
    "insert into public.orders",
    "insert into public.order_items",
    "quantity_reserved = quantity_reserved + v_quantity",
    "insert into public.inventory_reservations",
    "stock_allocation_status"
  ]) assert.ok(checkoutMigration.includes(expected), "missing atomic order behavior: " + expected);
  assert.ok(totalConstraint.includes("discount_minor"));
  assert.ok(totalConstraint.includes("gift_card_minor"));
  assert.ok(stockAndBenefits.includes("CREATE OR REPLACE FUNCTION private.release_order_stock"));
  assert.ok(stockAndBenefits.toLowerCase().includes("create or replace function public.admin_transition_manual_order"));
  assert.ok(stockAndBenefits.includes("quantity_on_hand=quantity_on_hand-v_reservation.quantity"));
});

test("COD, Easypaisa, bank transfer and private receipts have explicit review states", () => {
  for (const expected of [
    "'cod'", "'easypaisa'", "'bank_transfer'", "'awaiting_proof'", "'proof_submitted'",
    "'verified'", "'rejected'", "'cod_due'", "'cod_collected'"
  ]) assert.ok(checkoutMigration.includes(expected), "missing payment state: " + expected);
  assert.ok(checkoutMigration.includes("('payment-proofs','payment-proofs',false,5242880"));
  assert.ok(checkoutMigration.includes("('payment-qr','payment-qr',false,2097152"));
  assert.ok(checkoutMigration.includes("Customers upload their own checkout payment proof"));
  assert.ok(checkoutMigration.includes("Customers read their own checkout payment proof"));
  assert.ok(proofUpload.includes("payment-proofs"));
  assert.ok(proofUpload.includes("5 * 1024 * 1024"));
  assert.ok(checkoutActions.includes("checkout_submit_payment_proof"));
  assert.ok(paymentReviewPage.includes("Verify transfer"));
  assert.ok(paymentReviewPage.includes("Reject & release stock"));
  assert.ok(paymentReviewPage.includes("Mark COD collected"));
});

test("receipt holds are bounded and expired receipts cannot be reviewed as pending", () => {
  assert.ok(receiptWindow.includes("proof_review_hours integer not null default 48"));
  assert.ok(receiptWindow.includes("make_interval(hours => v_settings.proof_review_hours)"));
  assert.ok(receiptWindow.includes("reservation_expires_at = v_expiry"));
  assert.ok(proofExpiry.includes("proof_status in ('submitted','verified','rejected','expired')"));
  assert.ok(proofExpiry.includes("proof_status='expired'"));
  assert.ok(proofExpiry.includes("v_order.status <> 'new'"));
  assert.ok(!catalogQueries.includes("releaseExpiredCheckoutHolds"));
  assert.ok(!catalogQueries.includes("release_expired_checkout_reservations"));
  assert.ok(maintenanceRoute.includes("if (!authorised(request))"));
  assert.ok(maintenanceRoute.includes("release_expired_checkout_reservations"));
});

test("voucher campaigns support the agreed percentages, minimum spend, dates and usage limits", () => {
  assert.ok(checkoutMigration.includes("promotion_vouchers_percent_off_check"));
  assert.ok(checkoutMigration.includes("ARRAY[5, 10, 15, 25, 30]"));
  assert.ok(checkoutMigration.includes("promotion_vouchers_voucher_category_check"));
  for (const category of ["next_purchase", "event", "gift", "other"]) {
    assert.ok(checkoutMigration.includes("'" + category + "'::text"));
  }
  for (const expected of [
    "event_name", "min_subtotal_minor", "max_discount_minor", "total_redemption_limit",
    "per_customer_redemption_limit", "first_order_only", "allowed_product_ids", "excluded_category_ids"
  ]) assert.ok(checkoutMigration.includes(expected), "missing voucher rule: " + expected);
  assert.ok(promotionActions.includes("[5, 10, 15, 25, 30]"));
  assert.ok(promotionActions.includes("min_subtotal_minor: minSubtotal"));
  assert.ok(promotionActions.includes("promotion_vouchers"));
  assert.ok(checkoutForm.includes("voucher_code"));
});

test("gift cards are hashed, recipient-bound, ledger-backed and can be combined with one voucher", () => {
  assert.ok(checkoutMigration.includes("gift_cards_code_hash_check"));
  assert.ok(checkoutMigration.includes("code_hash ~"));
  assert.ok(checkoutMigration.includes("gift_card_transactions"));
  assert.ok(quoteAndIssue.includes("admin_issue_gift_card"));
  assert.ok(receiptWindow.includes("v_gift_card.recipient_email"));
  assert.ok(promotionActions.includes('createHash("sha256")'));
  assert.ok(promotionActions.includes("admin_issue_gift_card"));
  assert.ok(promotionActions.includes("Gift card created. Copy this code now"));
  assert.ok(stockAndBenefits.includes("refund_row.transaction_type = 'refunded'"));
  assert.ok(checkoutForm.includes("gift_card_code"));
});

test("orders preserve the payment account and QR instructions originally shown to customers", () => {
  for (const column of [
    "display_name_snapshot", "account_title_snapshot", "account_reference_snapshot",
    "bank_name_snapshot", "instructions_snapshot", "qr_storage_path_snapshot"
  ]) {
    assert.ok(paymentSnapshots.includes(column), "missing payment snapshot " + column);
    assert.ok(databaseTypes.includes(column), "missing generated type " + column);
  }
  assert.ok(paymentSnapshots.includes("for share"));
  assert.ok(paymentSnapshots.includes("instructions_snapshot"));
  assert.ok(customerOrderPage.includes("qr_storage_path_snapshot"));
  assert.ok(customerOrderPage.includes("account_title_snapshot"));
});

test("admin settings, promotions and payment review are role-gated", () => {
  assert.ok(permissionMap.includes("promotions.manage"));
  assert.ok(permissionMap.includes("payments.settings"));
  assert.ok(adminNavigation.includes("Checkout Operations"));
  assert.ok(adminNavigation.includes("/admin/checkout-settings"));
  assert.ok(adminNavigation.includes("Promotions & Gift Cards"));
  assert.ok(checkoutSettingsActions.includes('requireAdminPermission("payments.settings")'));
  assert.ok(promotionActions.includes('requireAdminPermission("promotions.manage")'));
  assert.ok(checkoutActions.includes('requireAdminPermission("payments.review")'));
  assert.ok(checkoutSettingsActions.includes("checkout_enabled"));
  assert.ok(checkoutSettingsActions.includes("proof_review_hours"));
  assert.ok(paymentReviewPage.includes('requireAdminPermission("payments.review")'));
});

test("customer order and cart pages preserve signed-in account ownership", () => {
  assert.ok(customerOrdersPage.includes("supabase.auth.getUser()"));
  assert.ok(customerOrdersPage.includes('.eq("user_id", data.user.id)'));
  assert.ok(customerOrderPage.includes("auth.user.id === order.user_id"));
  assert.ok(customerOrderPage.includes("verifyGuestOrderAccessToken"));
  assert.ok(customerOrderPage.includes("sessionOwnsOrder"));
  assert.ok(cartView.includes("Proceed to secure checkout"));
  assert.ok(cartView.includes("Sign-in is optional"));
  assert.ok(!cartView.includes("Sign in is required at checkout"));
  assert.ok(checkoutPage.includes("CheckoutGuestSessionBootstrap"));
  assert.ok(checkoutPage.includes("No registration, password or sign-in is required"));
  assert.ok(checkoutPage.includes("Continue without an account"));
  assert.ok(checkoutPage.includes("/account/login?next=/checkout"), "Existing customers retain an optional sign-in link");
  assert.ok(!checkoutPage.includes("Complete your name in"));
  assert.ok(!checkoutForm.includes("Add a delivery address first"));
  assert.doesNotMatch(checkoutPage, /if \(!auth\.user\) redirect\("\/account\/login\?next=\/checkout"\)/);
});


test("post-apply order-total hardening replaces the prior total check without touching unrelated checks", () => {
  assert.ok(replayTotalConstraint.includes("drop constraint if exists orders_total_minor_check"));
  assert.ok(replayTotalConstraint.includes("add constraint orders_total_minor_check check"));
  assert.ok(replayTotalConstraint.includes("total_minor = greatest(0,subtotal_minor+shipping_minor-discount_minor-gift_card_minor)"));
  assert.ok(!replayTotalConstraint.includes("drop constraint if exists orders_status_check"));
});

test("cancellation, return and expiry hardening release stock and restore one-time benefits safely", () => {
  for (const expected of [
    "CREATE OR REPLACE FUNCTION private.release_order_stock",
    "reservation.reservation_status = 'reserved'",
    "delete from public.voucher_redemptions where order_id = p_order_id",
    "transaction_row.transaction_type = 'redeemed'",
    "refund_row.transaction_type = 'refunded'",
    "for update of order_row skip locked",
    "payment.payment_status in ('awaiting_proof','proof_submitted','cod_due')",
    "p_target_status in ('cancelled','returned')",
    "v_role not in ('super_admin','admin','fulfillment')",
    "v_role='fulfillment'"
  ]) assert.ok(releaseHardening.includes(expected), "missing release safeguard: " + expected);
  assert.ok(releaseHardening.toUpperCase().includes("SET SEARCH_PATH TO ''"));
});

test("quote hardening sweeps expired reservations and gift-card issuance validates inputs", () => {
  assert.ok(quoteHardening.includes("perform public.release_expired_checkout_reservations(p_environment)"));
  assert.ok(quoteHardening.includes("private.checkout_calculate_quote"));
  assert.ok(quoteHardening.includes("p_code_hash !~ '^[a-f0-9]{64}$'"));
  assert.ok(quoteHardening.includes("p_code_suffix !~ '^[A-Z0-9]{4}$'"));
  assert.ok(quoteHardening.includes("p_balance_minor < 100"));
  assert.ok(quoteHardening.includes("recipient_email"));
  assert.ok(quoteHardening.includes("Promotion management permission is required"));
  assert.ok(quoteHardening.includes("gift_card_transactions"));
  assert.ok(quoteHardening.includes("private.audit_events"));
  assert.ok(quoteHardening.toUpperCase().includes("SET SEARCH_PATH TO ''"));
});


test("later expiry hardening preserves the submitted-receipt review timeout", () => {
  assert.ok(releaseHardening.includes("payment.payment_status in ('awaiting_proof','proof_submitted','cod_due')"));
  assert.ok(releaseHardening.includes("payment_status in ('awaiting_proof','proof_submitted','cod_due')"));
  assert.ok(releaseHardening.includes("update public.payment_proofs"));
  assert.ok(releaseHardening.includes("set proof_status='expired'"));
  assert.ok(releaseHardening.includes("where order_id=v_order.id and proof_status='submitted'"));
  assert.ok(releaseHardening.includes("where order_id=p_order_id and proof_status='submitted'"));
});


test("Lahore free delivery and countrywide free shipping threshold are supported with admin-managed fees", () => {
  assert.ok(countrywideDelivery.includes("add column if not exists is_countrywide boolean not null default false"));
  assert.ok(countrywideDelivery.includes("alter column shipping_fee_minor drop not null"));
  assert.ok(countrywideDelivery.includes("zone.is_countrywide = true"));
  assert.ok(countrywideDelivery.includes("case when zone.is_countrywide then 1 else 0 end"));
  assert.ok(countrywideDelivery.includes("Delivery fee for this address has not been configured yet"));
  assert.ok(countrywideDelivery.includes("v_subtotal >= v_zone.free_shipping_min_minor"));
  assert.ok(checkoutSettingsActions.includes('const isCountrywide = checked(formData, "is_countrywide")'));
  assert.ok(checkoutSettingsActions.includes("shipping_fee_minor: fee"));
  assert.ok(checkoutSettingsPage.includes("All Pakistan fallback coverage"));
  assert.ok(checkoutSettingsPage.includes("defaultChecked={zone.is_countrywide}"));
});


test("Admins may manage delivery fees without receiving payment-account or checkout-toggle privileges", () => {
  const adminRole = permissionMap.split("  admin: [")[1]?.split("  fulfillment:")[0] || "";
  const superAdminRole = permissionMap.split("  super_admin: [")[1]?.split("  admin:")[0] || "";
  assert.ok(permissionMap.includes('"delivery.settings"'));
  assert.ok(adminRole.includes('"delivery.settings"'));
  assert.ok(superAdminRole.includes('"delivery.settings"'));
  assert.ok(!adminRole.includes('"payments.settings"'));
  assert.ok(checkoutSettingsActions.includes('requireAdminPermission("delivery.settings")'));
  assert.ok(checkoutSettingsActions.includes('requireAdminPermission("payments.settings")'));
  assert.ok(checkoutSettingsPage.includes('hasAdminPermission(access.role, "payments.settings")'));
  assert.ok(checkoutSettingsPage.includes("{canManagePayments && <section"));
  assert.ok(adminNavigation.includes('href: "/admin/checkout-settings", roles: ADMIN_ROLES'));
});
