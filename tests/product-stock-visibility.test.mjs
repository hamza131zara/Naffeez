import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const migration = read("supabase/migrations/20261130210313_public_variant_available_quantity.sql");
const queries = read("src/lib/catalog/queries.ts");
const types = read("src/lib/catalog/types.ts");
const studio = read("src/components/product-studio.tsx");
const selector = read("src/components/product-variant-selector.tsx");
const css = read("src/app/globals.css");
const databaseTypes = read("src/lib/supabase/database.types.ts");

test("the public availability column is generated from sellable stock, not raw stock", () => {
  assert.match(migration, /quantity_available integer[\s\S]*generated always as \(quantity_on_hand - quantity_reserved\) stored/);
  assert.match(migration, /grant select \(quantity_available\)[\s\S]*to anon, authenticated/);
  assert.doesNotMatch(migration, /grant select \([^)]*quantity_on_hand/);
  assert.doesNotMatch(migration, /grant select \([^)]*quantity_reserved/);
  assert.match(databaseTypes, /quantity_available: number/);
});

test("public availability remains limited to active variants of published products and active categories", () => {
  assert.match(migration, /v\.is_active = true/);
  assert.match(migration, /p\.status = 'published'/);
  assert.match(migration, /p\.deployment_environment = v\.deployment_environment/);
  assert.match(migration, /c\.deployment_environment = p\.deployment_environment/);
  assert.match(migration, /c\.is_active = true/);
});

test("catalogue queries retrieve only the customer-safe remaining quantity", () => {
  assert.match(queries, /inventory_levels\(is_in_stock,quantity_available\)/);
  assert.match(queries, /availableQuantity/);
  assert.match(queries, /getInventoryAvailableQuantity\(variant\.inventory_levels\)/);\n  assert.match(queries, /inventory_levels\?: \{ is_in_stock: boolean; quantity_available: number \} \| \{ is_in_stock: boolean; quantity_available: number \}\[\] \| null/);
  assert.doesNotMatch(queries, /inventory_levels\(quantity_on_hand|inventory_levels\(quantity_reserved/);
});

test("product details show per-size remaining stock and visibly mark zero quantities sold out", () => {
  assert.match(studio, /getVariantOptionStockLabel\(availableQuantity\)/);
  assert.match(studio, /disabled=\{soldOut\}/);
  assert.match(studio, /All sizes in this colour are out of stock/);
  assert.match(studio, /Select a size to see the remaining stock/);
  assert.match(studio, /getStockAvailabilityLabel\(selectedVariant\.availableQuantity\)/);
  assert.match(studio, /selectedVariant\.availableQuantity <= 0/);
  assert.match(studio, /const canAdd = !addToBagDisabledReason/);
  assert.match(studio, /is-sold-out/);
});

test("alternate variant selector also reports remaining stock", () => {
  assert.match(selector, /getVariantOptionStockLabel\(availableQuantity\)/);
  assert.match(selector, /getStockAvailabilityLabel\(selected\.availableQuantity\)/);
  assert.match(selector, /variant\.availableQuantity === 0/);
});

test("stock labels remain visible and accessible in responsive Product Studio controls", () => {
  assert.match(css, /\.product-size-options \.variant-option__stock/);
  assert.match(css, /\.product-color-swatch\.is-sold-out::after/);
  assert.match(studio, /aria-labelledby=\{\"product-size-\" \+ \(variant\?\.id \?\? value\) \+ \" product-stock-\" \+ \(variant\?\.id \?\? value\)\}/);\n  assert.match(studio, /className=\"variant-option__stock\"/);
});
