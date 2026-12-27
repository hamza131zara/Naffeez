import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const checkoutPage = read("src/app/checkout/page.tsx");
const cartView = read("src/components/cart-view.tsx");

test("the main-branch checkout remains explicitly gated until delivery and payment rules are approved", () => {
  assert.match(checkoutPage, /Checkout setup is not complete yet/);
  assert.match(checkoutPage, /confirmed delivery areas, delivery charges, COD coverage, stock reservation rules and approved QR payment instructions/);
  assert.match(checkoutPage, /href="\/cart"/);
});

test("the main-branch cart is a local preview and cannot submit a customer order", () => {
  assert.match(cartView, /window\.localStorage/);
  assert.match(cartView, /This is a local guest cart/);
  assert.match(cartView, /Checkout setup pending/);
  assert.match(cartView, /type="button" disabled/);
  assert.doesNotMatch(cartView, /checkout_create_order|createGuestOrder|createOrder/);
});
