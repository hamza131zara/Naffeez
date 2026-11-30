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

const checkoutActions = read("src/app/checkout/actions.ts");
const checkoutPage = read("src/app/checkout/page.tsx");
const checkoutForm = read("src/components/checkout-form.tsx");
const cartView = read("src/components/cart-view.tsx");
const proofUpload = read("src/components/payment-proof-upload.tsx");
const customerOrderPage = read("src/app/account/orders/[orderId]/page.tsx");
const customerOrdersPage = read("src/app/account/orders/page.tsx");
const checkoutSettingsActions = read("src/app/admin/(protected)/checkout-settings/actions.ts");
const promotionActions = read("src/app/admin/(protected)/promotions/actions.ts");
const paymentReviewPage = read("src/app/admin/(protected)/payments/page.tsx");
const permissionMap = read("src/lib/supabase/permissions.ts");
const adminNavigation = read("src/components/admin-shell.tsx");
const catalogQueries = read("src/lib/catalog/queries.ts");
const databaseTypes = read("src/lib/supabase/database.types.ts");

test("checkout data model is environment-scoped, private and starts disabled", () => {
  for (const table of [
    "checkout_settings", "delivery_zones", "checkout_payment_methods", "promotion_vouchers",
    "voucher_redemptions", "gift_cards", "gift_card_transactions", "order_payments",
    "payment_proofs", "inventory_reservations"
  ]) {
    assert.match(checkoutMigration, new RegExp("create table if not exists public\\\\." + table));
    assert.match(checkoutMigration, new RegExp("alter table public\\\\." + table + " enable row level security"));
    assert.match(databaseTypes, new RegExp(table + ": \\\\{"));
  }
  assert.match(checkoutMigration, /deployment_environment text not null/);
  assert.match(checkoutMigration, /checkout_enabled boolean default false not null/);
  assert.match(checkoutMigration, /'staging','cod','Cash on Delivery',false/);
  assert.match(checkoutMigration, /'production','bank_transfer','Bank Transfer QR',false/);
  assert.match(checkoutMigration, /revoke all on table public\\.checkout_settings/);
  assert.match(checkoutMigration, /to service_role/);
  assert.doesNotMatch(checkoutMigration, /create extension if not exists pg_cron/i);
});

test("server quote reads catalogue prices and validates stock, address and delivery coverage", () => {
  assert.match(checkoutMigration, /function private\\.checkout_calculate_quote/);
  assert.match(checkoutMigration, /public\\.customer_addresses/);
  assert.match(checkoutMigration, /public\\.delivery_zones/);
  assert.match(checkoutMigration, /public\\.product_variants/);
  assert.match(checkoutMigration, /public\\.products/);
  assert.match(checkoutMigration, /price_override_minor/);
  assert.match(checkoutMigration, /quantity_available/);
  assert.match(checkoutMigration, /for update/);
  assert.match(checkoutActions, /supabase\\.auth\\.getUser\\(\\)/);
  assert.match(checkoutActions, /checkout_preview_quote/);
  assert.match(checkoutActions, /checkout_create_order/);
  assert.match(checkoutActions, /p_items: parsed\\.items/);
  assert.match(checkoutActions, /p_gift_card_hash/);
  assert.match(checkoutForm, /variant_id: line\\.variantId/);
  assert.match(checkoutForm, /Verify prices, delivery & offers/);
  assert.match(checkoutForm, /Place order/);
  assert.match(checkoutPage, /customer_addresses/);
});

test("online order creation reserves inventory atomically and is idempotent", () => {
  assert.match(checkoutMigration, /function public\\.checkout_create_order/);
  assert.match(checkoutMigration, /p_idempotency_key/);
  assert.match(checkoutMigration, /insert into public\\.orders/);
  assert.match(checkoutMigration, /insert into public\\.order_items/);
  assert.match(checkoutMigration, /quantity_reserved = quantity_reserved \\+ v_quantity/);
  assert.match(checkoutMigration, /insert into public\\.inventory_reservations/);
  assert.match(checkoutMigration, /stock_allocation_status/);
  assert.match(totalConstraint, /discount_minor/);
  assert.match(totalConstraint, /gift_card_minor/);
  assert.match(stockAndBenefits, /function private\\.release_order_stock/);
  assert.match(stockAndBenefits, /function public\\.admin_transition_manual_order/);
  assert.match(stockAndBenefits, /quantity_on_hand=quantity_on_hand-v_reservation\\.quantity/);
});

test("COD, Easypaisa, bank transfer and private receipts have explicit review states", () => {
  assert.match(checkoutMigration, /method_code in \\('cod', 'easypaisa', 'bank_transfer'\\)/);
  assert.match(checkoutMigration, /'awaiting_proof', 'proof_submitted', 'verified', 'rejected'/);
  assert.match(checkoutMigration, /'cod_due', 'cod_collected'/);
  assert.match(checkoutMigration, /values\\s*\\('payment-proofs','payment-proofs',false,5242880/);
  assert.match(checkoutMigration, /values\\s*\\('payment-qr','payment-qr',false,2097152/);
  assert.match(checkoutMigration, /Customers upload their own checkout payment proof/);
  assert.match(checkoutMigration, /Customers read their own checkout payment proof/);
  assert.match(proofUpload, /payment-proofs/);
  assert.match(proofUpload, /5 \\* 1024 \\* 1024/);
  assert.match(checkoutActions, /checkout_submit_payment_proof/);
  assert.match(paymentReviewPage, /Verify transfer/);
  assert.match(paymentReviewPage, /Reject & release stock/);
  assert.match(paymentReviewPage, /Mark COD collected/);
});

test("receipt holds are bounded and expired receipts cannot be reviewed as pending", () => {
  assert.match(receiptWindow, /proof_review_hours integer not null default 48/);
  assert.match(receiptWindow, /make_interval\\(hours => v_settings\\.proof_review_hours\\)/);
  assert.match(receiptWindow, /reservation_expires_at = v_expiry/);
  assert.match(proofExpiry, /proof_status in \\('submitted','verified','rejected','expired'\\)/);
  assert.match(proofExpiry, /proof_status='expired'/);
  assert.match(proofExpiry, /v_order\\.status <> 'new'/);
  assert.match(catalogQueries, /releaseExpiredCheckoutHolds/);
  assert.match(catalogQueries, /release_expired_checkout_reservations/);
});

test("voucher campaigns support the agreed percentages, minimum spend, dates and usage limits", () => {
  assert.match(checkoutMigration, /percent_off integer null check \\(percent_off is null or percent_off in \\(5, 10, 15, 25, 30\\)\\)/);
  assert.match(checkoutMigration, /voucher_category in \\('next_purchase', 'event', 'gift', 'other'\\)/);
  assert.match(checkoutMigration, /event_name/);
  assert.match(checkoutMigration, /min_subtotal_minor/);
  assert.match(checkoutMigration, /max_discount_minor/);
  assert.match(checkoutMigration, /total_redemption_limit/);
  assert.match(checkoutMigration, /per_customer_redemption_limit/);
  assert.match(checkoutMigration, /first_order_only/);
  assert.match(checkoutMigration, /allowed_product_ids/);
  assert.match(checkoutMigration, /excluded_category_ids/);
  assert.match(promotionActions, /\\[5, 10, 15, 25, 30\\]/);
  assert.match(promotionActions, /min_subtotal_minor: minSubtotal/);
  assert.match(promotionActions, /promotion_vouchers/);
  assert.match(checkoutForm, /voucher_code/);
});

test("gift cards are hashed, recipient-bound, ledger-backed and can be combined with one voucher", () => {
  assert.match(checkoutMigration, /code_hash text not null check \\(code_hash ~ '\\^\\[a-f0-9\\]\\{64\\}\\$'\\)/);
  assert.match(checkoutMigration, /gift_card_transactions/);
  assert.match(quoteAndIssue, /admin_issue_gift_card/);
  assert.match(receiptWindow, /v_gift_card\\.recipient_email/);
  assert.match(promotionActions, /createHash\\("sha256"\\)/);
  assert.match(promotionActions, /admin_issue_gift_card/);
  assert.match(promotionActions, /Gift card created\\. Copy this code now/);
  assert.match(stockAndBenefits, /transaction_type\\s*=\\s*'refunded'/);
  assert.match(checkoutForm, /gift_card_code/);
});

test("orders preserve the payment account and QR instructions originally shown to customers", () => {
  for (const column of [
    "display_name_snapshot", "account_title_snapshot", "account_reference_snapshot",
    "bank_name_snapshot", "instructions_snapshot", "qr_storage_path_snapshot"
  ]) {
    assert.ok(paymentSnapshots.includes(column), "missing payment snapshot " + column);
    assert.ok(databaseTypes.includes(column), "missing generated type " + column);
  }
  assert.match(paymentSnapshots, /for share/);
  assert.match(paymentSnapshots, /instructions_snapshot/);
  assert.match(customerOrderPage, /qr_storage_path_snapshot/);
  assert.match(customerOrderPage, /account_title_snapshot/);
});

test("admin settings, promotions and payment review are role-gated", () => {
  assert.match(permissionMap, /promotions\\.manage/);
  assert.match(permissionMap, /payments\\.settings/);
  assert.match(adminNavigation, /Checkout Settings/);
  assert.match(adminNavigation, /Promotions & Gift Cards/);
  assert.match(checkoutSettingsActions, /requireAdminPermission\\("payments\\.settings"\\)/);
  assert.match(promotionActions, /requireAdminPermission\\("promotions\\.manage"\\)/);
  assert.match(checkoutActions, /requireAdminPermission\\("payments\\.review"\\)/);
  assert.match(checkoutSettingsActions, /checkout_enabled/);
  assert.match(checkoutSettingsActions, /proof_review_hours/);
  assert.match(paymentReviewPage, /requireAdminPermission\\("payments\\.review"\\)/);
});

test("customer order and cart pages preserve signed-in account ownership", () => {
  assert.match(customerOrdersPage, /supabase\\.auth\\.getUser\\(\\)/);
  assert.match(customerOrdersPage, /\\.eq\\("user_id", data\\.user\\.id\\)/);
  assert.match(customerOrderPage, /\\.eq\\("user_id", auth\\.user\\.id\\)/);
  assert.match(cartView, /Proceed to secure checkout/);
  assert.match(checkoutPage, /account\\/login\\?next=\\/checkout/);
});
