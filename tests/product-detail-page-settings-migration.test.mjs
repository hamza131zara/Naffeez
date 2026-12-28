import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261228170000_product_detail_page_content_key.sql", import.meta.url),
  "utf8"
);

test("product detail settings key is allowed without removing per-product display settings keys", () => {
  assert.match(migration, /'product_detail_page'::text/);
  assert.match(
    migration,
    /key\s*~\s*'\^product_display_settings:\[0-9A-Fa-f\]\{8\}-\[0-9A-Fa-f\]\{4\}-\[0-9A-Fa-f\]\{4\}-\[0-9A-Fa-f\]\{4\}-\[0-9A-Fa-f\]\{12\}\$'/
  );
});
