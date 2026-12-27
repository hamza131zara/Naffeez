import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const productActions = read("src/app/admin/(protected)/products/actions.ts");
const productPage = read("src/app/admin/(protected)/products/all/page.tsx")
  + read("src/app/admin/(protected)/products/new/page.tsx")
  + read("src/app/admin/(protected)/products/categories/page.tsx");
const productDetail = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const inventoryActions = read("src/app/admin/(protected)/inventory/actions.ts");
const inventoryPage = read("src/app/admin/(protected)/inventory/page.tsx");
const volumePage = read("src/app/admin/(protected)/inventory/volumes/page.tsx");
const volumeForm = read("src/app/admin/(protected)/inventory/volumes/volume-receipt-form.tsx");

test("product validation redirects include safe field identifiers for create and edit", () => {
  assert.match(productActions, /function productValidationFields\(error: z\.ZodError\)/);
  assert.match(productActions, /error=product&fields=/);
  assert.match(productPage, /invalidProductFields/);
  assert.match(productPage, /Product title/);
  assert.match(productPage, /Sub-category/);
  assert.match(productPage, /compare-price/);
  assert.match(productDetail, /fields\?: string/);
  assert.match(productDetail, /Product changes were not saved/);
  assert.match(productDetail, /Original price must be greater than the sale price/);
});

test("inventory errors are classified and recorded without exposing raw database text to customers", () => {
  assert.match(inventoryActions, /function classifyInventoryAdjustmentError/);
  for (const key of ["reserved", "ledger", "permission", "environment", "reason", "quantity", "variant", "service"]) {
    assert.ok(inventoryActions.includes('return "' + key + '"'), "Inventory errors should classify " + key);
  }
  assert.match(inventoryActions, /Manual stock adjustment RPC failed/);
  assert.match(inventoryActions, /code: error\.code/);
  assert.match(inventoryActions, /details: error\.details/);
  for (const key of ["invalid", "reserved", "ledger", "permission", "environment", "reason", "quantity", "variant", "service"]) {
    assert.ok(inventoryPage.includes('params.error === "' + key + '"'), "Inventory page should explain " + key);
  }
  assert.match(inventoryPage, /technical reason has been recorded in the server logs/);
});

test("new purchase receipts and physical stock corrections are clearly separated", () => {
  assert.match(inventoryPage, /Use this screen for physical stock-count corrections/);
  assert.match(inventoryPage, /Receiving a new purchase\?/);
  assert.match(inventoryPage, /Purchase volumes/);
  assert.match(inventoryPage, /actual purchase cost per unit/);
  assert.match(inventoryActions, /admin_receive_inventory_volume/);
  assert.match(volumeForm, /name="quantity"/);
  assert.match(volumeForm, /name="unitCost"/);
  assert.match(volumePage, /Receive a purchase volume/);
  assert.match(volumePage, /purchase cost/);
});
