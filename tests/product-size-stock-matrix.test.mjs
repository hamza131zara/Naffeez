import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261202123000_product_size_stock_matrix.sql");
const action = read("src/app/admin/(protected)/products/actions.ts");
const adminPage = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const matrix = read("src/components/admin-product-size-matrix.tsx");
const availability = read("src/lib/catalog/availability.mjs");
const studio = read("src/components/product-studio.tsx");
const dbTypes = read("src/lib/supabase/database.types.ts");

test("the admin matrix offers S, M, L and XL with independent enable and quantity controls", () => {
  assert.match(matrix, /STANDARD_SIZES = \["S", "M", "L", "XL"\]/);
  assert.match(matrix, /checked=\{row\.enabled\}/);
  assert.match(matrix, /quantity: Number\\(row\\.quantity\\)/);
  assert.match(matrix, /name="sizes_json"/);
  assert.match(matrix, /Add another size/);
  assert.match(matrix, /One Size/);
  assert.match(matrix, /quantity\) > 0 \? "In stock" : "Sold out"/);
});

test("checked zero-stock sizes are created while unchecked sizes are omitted", () => {
  assert.match(matrix, /const selectedRows = rows\.filter\(\(row\) => row\.enabled\)/);
  assert.match(matrix, /quantity: Number\(row\.quantity\)/);
  assert.match(migration, /quantity_on_hand,\s*quantity_reserved,\s*low_stock_threshold/);
  assert.match(migration, /values \(v_variant_id, 0, 0, 0\)/);
  assert.match(migration, /v_total_quantity > 0/);
});

test("server action requires product permission and inventory permission for positive stock or stock reassignment", () => {
  assert.match(action, /requireAdminPermission\("products\.manage"\)/);
  assert.match(action, /sourceVariantId \|\| parsedSizes\.data\.some\(\(item\) => item\.quantity > 0\)/);
  assert.match(action, /requireAdminPermission\("inventory\.manage"\)/);
  assert.match(action, /admin_create_product_size_matrix/);
  assert.match(dbTypes, /admin_create_product_size_matrix:/);
});

test("database creates one size-specific variant and protects colour/size uniqueness", () => {
  assert.match(migration, /product_variants_environment_product_colour_size_key/);
  assert.match(migration, /lower\(btrim\(size_label\)\)/);
  assert.match(migration, /lower\(coalesce\(color_name, ''\)\)/);
  assert.match(migration, /insert into public\.product_variants/);
  assert.match(migration, /insert into public\.inventory_levels/);
  assert.match(migration, /size_label/);
  assert.match(migration, /color_name/);
});

test("fresh opening stock is recorded through the existing inventory-volume workflow", () => {
  assert.match(migration, /public\.admin_receive_inventory_volume\(/);
  assert.match(migration, /Opening quantities entered through the admin product size-and-stock matrix/);
  assert.match(migration, /unit_cost_minor/);
});

test("legacy stock reallocation requires an exact quantity match and no reserved balance", () => {
  assert.match(matrix, /total exactly \{sourceVariant\.availableQuantity\}/);
  assert.match(matrix, /totalQuantity === sourceVariant\.availableQuantity/);
  assert.match(migration, /v_total_quantity <> v_source_level\.quantity_on_hand/);
  assert.match(migration, /v_source_level\.quantity_reserved <> 0/);
  assert.match(migration, /v_source_volume_available <> v_source_level\.quantity_on_hand/);
  assert.match(migration, /quantity_reserved/);
});

test("legacy repack moves existing volume-cost rows, deactivates the old combined variant and does not receive duplicate stock", () => {
  assert.match(migration, /insert into public\.inventory_volume_items/);
  assert.match(migration, /source_item\.unit_cost_minor/);
  assert.match(migration, /quantity_received = quantity_received - v_take/);
  assert.match(migration, /quantity_available = quantity_available - v_take/);
  assert.match(migration, /set quantity_on_hand = 0/);
  assert.match(migration, /set is_active = false/);
  assert.match(migration, /Stock reassigned to separate size variants/);
  assert.match(migration, /inventory_volume_allocations/);
});

test("database operation is atomic, environment-scoped, role-gated and service-role only", () => {
  assert.match(migration, /security definer\s+set search_path = ''/i);
  assert.match(migration, /deployment_environment = p_environment/);
  assert.match(migration, /'super_admin', 'admin', 'content_manager'/);
  assert.match(migration, /grant execute on function public\.admin_create_product_size_matrix[\s\S]*to service_role/);
  assert.match(migration, /revoke all on function public\.admin_create_product_size_matrix[\s\S]*from public, anon, authenticated/);
});

test("public size option automatically becomes disabled and is labelled Sold out when no quantity remains", () => {
  assert.match(availability, /availableQuantity === 0 \? "Sold out"/);
  assert.match(studio, /disabled=\{soldOut\}/);
  assert.match(studio, /getVariantOptionStockLabel\(availableQuantity\)/);
  assert.match(adminPage, /sizeMatrixSources/);
});
