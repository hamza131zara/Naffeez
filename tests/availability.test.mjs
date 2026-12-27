import { test } from "vitest";
import assert from "node:assert/strict";
import {
  getAvailableQuantity,
  getStockAvailabilityLabel,
  getVariantOptionStockLabel,
  isVariantSoldOut
} from "../src/lib/catalog/availability.mjs";

test("available quantity subtracts reservations", () => {
  assert.equal(getAvailableQuantity(8, 3), 5);
});

test("fully reserved stock is unavailable", () => {
  assert.equal(getAvailableQuantity(4, 4), 0);
  assert.equal(isVariantSoldOut(getAvailableQuantity(4, 4)), true);
});

test("negative or inconsistent inventory is rejected", () => {
  assert.throws(() => getAvailableQuantity(-1, 0), RangeError);
  assert.throws(() => getAvailableQuantity(2, 3), RangeError);
});

test("fractional inventory is rejected", () => {
  assert.throws(() => getAvailableQuantity(2.5, 0), TypeError);
});

test("unknown stock is not falsely labelled sold out by the low-level predicate", () => {
  assert.equal(isVariantSoldOut(null), false);
});

test("customer-facing stock copy states exact remaining quantity", () => {
  assert.equal(getStockAvailabilityLabel(5), "5 left in stock");
  assert.equal(getStockAvailabilityLabel(1), "1 left in stock");
  assert.equal(getStockAvailabilityLabel(0), "Out of stock");
});

test("size option copy distinguishes a positive quantity from out of stock", () => {
  assert.equal(getVariantOptionStockLabel(3), "3 left");
  assert.equal(getVariantOptionStockLabel(0), "Out of stock");
});

test("customer-facing stock labels reject invalid quantities", () => {
  assert.throws(() => getStockAvailabilityLabel(-1), RangeError);
  assert.throws(() => getVariantOptionStockLabel(1.5), RangeError);
});
