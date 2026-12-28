import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("product detail content migration preserves per-product display-settings keys", () => {
  const migration = read("supabase/migrations/20261228125109_product_detail_page_content_key.sql");
  assert.match(migration, /'product_detail_page'::text/);
  assert.match(migration, /key ~ '\^product_display_settings:\[0-9A-Fa-f\]\{8\}-\[0-9A-Fa-f\]\{4\}-\[0-9A-Fa-f\]\{4\}-\[0-9A-Fa-f\]\{4\}-\[0-9A-Fa-f\]\{12\}\$'/);
});
