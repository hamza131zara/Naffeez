import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CART_QUANTITY,
  addCartLine,
  isSingleVariantSizeLabel,
  parseCartLines
} from "../src/lib/cart/cart-helpers.mjs";

const line = (overrides = {}) => ({
  productId: "product-1",
  slug: "blue-shirt",
  title: "Blue Shirt",
  variantId: "variant-size-m",
  sizeLabel: "M",
  colorName: "Royal Blue",
  unitPriceMinor: 250000,
  quantity: 1,
  image: null,
  ...overrides
});

test("cart parser safely rejects malformed JSON and invalid line values", () => {
  assert.deepEqual(parseCartLines("{bad json"), []);
  assert.deepEqual(parseCartLines(JSON.stringify([{ ...line(), quantity: 11 }])), [{ ...line(), quantity: 10 }]);
  assert.deepEqual(parseCartLines(JSON.stringify([line()])), [line()]);
});

test("adding a new variant stores exactly one unit", () => {
  const result = addCartLine([], line({ quantity: 99 }), 8);
  assert.equal(result.status, "added");
  assert.equal(result.lines.length, 1);
  assert.equal(result.lines[0].quantity, 1);
});

test("adding the same variant increments only that variant", () => {
  const first = addCartLine([], line(), 8);
  const second = addCartLine(first.lines, line(), 8);
  assert.equal(second.status, "added");
  assert.equal(second.lines.length, 1);
  assert.equal(second.lines[0].quantity, 2);
});

test("cart quantity cannot exceed the checkout limit of ten", () => {
  assert.equal(MAX_CART_QUANTITY, 10);
  const lines = [line({ quantity: 10 })];
  const result = addCartLine(lines, line(), 20);
  assert.equal(result.status, "max-quantity");
  assert.equal(result.lines[0].quantity, 10);
});

test("cart quantity cannot exceed available stock", () => {
  const lines = [line({ quantity: 2 })];
  const result = addCartLine(lines, line(), 2);
  assert.equal(result.status, "stock-limit");
  assert.equal(result.lines[0].quantity, 2);
});

test("out-of-stock variants cannot be added", () => {
  const result = addCartLine([], line(), 0);
  assert.equal(result.status, "out-of-stock");
  assert.deepEqual(result.lines, []);
});

test("size label validator allows one size and rejects combined size lists", () => {
  assert.equal(isSingleVariantSizeLabel("M"), true);
  assert.equal(isSingleVariantSizeLabel("One Size"), true);
  assert.equal(isSingleVariantSizeLabel("S, M, L, XL"), false);
  assert.equal(isSingleVariantSizeLabel("S; M; L"), false);
  assert.equal(isSingleVariantSizeLabel(""), false);
});
