import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261227154206_allow_product_display_settings_content_key.sql");
const actions = read("src/app/admin/(protected)/products/actions.ts");
const detailPage = read("src/app/admin/(protected)/products/[productId]/page.tsx");

test("storefront content keeps fixed CMS keys and accepts product-specific UUID settings keys", () => {
  assert.ok(migration.includes("drop constraint if exists storefront_content_key_check"));
  assert.ok(migration.includes("'store_navigation'"));
  assert.ok(migration.includes("'homepage_experience'"));
  assert.ok(migration.includes("product_display_settings:"));
  assert.ok(migration.includes("[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}"));
});

test("product price and customer display options persist to the allowed per-product key", () => {
  assert.ok(actions.includes('key: "product_display_settings:" + productId'));
  assert.ok(actions.includes("saveProductDisplaySettings"));
  assert.ok(detailPage.includes('product_display_settings:" + productId'));
  assert.ok(detailPage.includes('queryParams.error === "display-settings"'));
});
