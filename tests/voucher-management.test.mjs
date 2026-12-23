import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const actions = read("src/app/admin/(protected)/promotions/actions.ts");
const listing = read("src/app/admin/(protected)/promotions/page.tsx");
const editor = read("src/app/admin/(protected)/promotions/[voucherId]/page.tsx");
const deleteButton = read("src/components/admin-delete-voucher-button.tsx");

test("voucher creation identifies overlapping allow and exclude selections", () => {
  assert.match(actions, /voucher-category-overlap/);
  assert.match(actions, /voucher-product-overlap/);
  assert.match(actions, /allowedCategories\.some\(\(id\) => excludedCategories\.includes\(id\)\)/);
  assert.match(actions, /allowedCategories\\.some/);
  assert.match(actions, /voucher-code-taken/);
  assert.match(listing, /A category is selected in both the allow and exclude lists/);
  assert.match(listing, /That voucher code already exists/);
});

test("voucher campaigns can be edited with all pricing, dates, scope and status settings", () => {
  assert.match(listing, /href=\{\"\/admin\/promotions\/\" \+ voucher\.id\}/);
  assert.match(listing, /Edit/);
  assert.match(editor, /updateVoucher/);
  for (const field of [
    "code", "title", "voucher_category", "event_name", "reward_type", "percent_off",
    "fixed_amount", "min_subtotal", "max_discount", "total_redemption_limit",
    "per_customer_redemption_limit", "first_order_only", "starts_at", "ends_at",
    "description", "allowed_product_ids", "excluded_product_ids",
    "allowed_category_ids", "excluded_category_ids", "is_active"
  ]) {
    assert.ok(editor.includes('name="' + field + '"'), "Edit form is missing " + field);
  }
  assert.match(editor, /defaultChecked=\{voucher\.is_active\}/);
});

test("voucher pause and activate controls remain available in the campaigns list", () => {
  assert.match(listing, /toggleVoucherStatus/);
  assert.match(listing, /voucher\.is_active \? "paused" : "active"/);
  assert.match(listing, /voucher\.is_active \? "Pause" : "Activate"/);
  assert.match(editor, /Campaign active \(uncheck to pause\)/);
});

test("unused vouchers can be deleted only after a server-side redemption check", () => {
  assert.match(listing, /deleteVoucher/);
  assert.match(listing, /used === 0/);
  assert.match(listing, /Used · keep history/);
  assert.match(actions, /confirm_delete/);
  assert.match(actions, /voucher_redemptions/);
  assert.match(actions, /count: "exact", head: true/);
  assert.match(actions, /if \(\(count \|\| 0\) > 0\) redirect\("\/admin\/promotions\?error=voucher-used-delete"\)/);
  assert.match(actions, /promotion\.voucher\.delete/);
  assert.match(deleteButton, /window\.confirm/);
  assert.match(listing, /This voucher has already been redeemed/);
});
