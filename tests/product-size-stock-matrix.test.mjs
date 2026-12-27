import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261202123319_product_size_stock_matrix.sql");
const taxonomyMigration = read("supabase/migrations/20261203142847_product_taxonomy_size_guide_assignment.sql");
const action = read("src/app/admin/(protected)/products/actions.ts");
const adminPage = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const listingPage = read("src/app/admin/(protected)/products/all/page.tsx")
  + read("src/app/admin/(protected)/products/new/page.tsx")
  + read("src/app/admin/(protected)/products/categories/page.tsx");
const matrix = read("src/components/admin-product-size-matrix.tsx");
const categoryFields = read("src/components/admin-product-category-fields.tsx");
const availability = read("src/lib/catalog/availability.mjs");
const studio = read("src/components/product-studio.tsx");
const catalog = read("src/lib/catalog/queries.ts");
const shopPage = read("src/app/shop/page.tsx");
const mediaImporter = read("src/components/admin-product-media-url-importer.tsx");
const dbTypes = read("src/lib/supabase/database.types.ts");

test("the colour matrix supports S/M/L/XL, custom sizes and independent quantities per colour", () => {
  assert.match(matrix, /STANDARD_SIZES = \["S", "M", "L", "XL"\]/);
  assert.match(matrix, /newColorDraft/);
  assert.match(matrix, /Enter one colour at a time/);
  assert.match(matrix, /Add another size/);
  assert.match(matrix, /checked=\{Boolean\(existing\) \|\| row\.enabled\}/);
  assert.match(matrix, /quantity: Number\(row\.quantity\)/);
  assert.match(matrix, /name="sizes_json"/);
  assert.match(matrix, /quantity\) > 0 \? "In stock" : "Sold out"/);
});

test("saved variants are shown by colour and existing colour/size combinations cannot be submitted twice", () => {
  assert.match(matrix, /SAVED VARIANTS/);
  assert.match(matrix, /Current colour stock/);
  assert.match(matrix, /matchingExisting/);
  assert.match(matrix, /disabled=\{Boolean\(existing\)\}/);
  assert.match(matrix, /Already exists/);
  assert.match(action, /A variant already exists for size/i);
  assert.match(action, /error=variant-exists/);
  assert.match(adminPage, /queryParams\.error === "variant-exists"/);
});

test("per-colour stock panels submit one colour's sizes and exact quantities without mixing colours", () => {
  assert.match(matrix, /name="colorName"/);
  assert.match(matrix, /name="colorCode"/);
  assert.match(matrix, /name="skuPrefix"/);
  assert.match(matrix, /name="priceOverride"/);
  assert.match(matrix, /color\.rows\.filter\(\(row\) => row\.enabled/);
  assert.match(matrix, /sourceTotalMatches = !source \|\| totalQuantity === source\.availableQuantity/);
  assert.match(matrix, /sourceVariantId/);
});

test("legacy combined-size stock reassignment remains exact and does not duplicate stock", () => {
  assert.match(matrix, /total exactly \{source\.availableQuantity\}/);
  assert.match(migration, /v_total_quantity <> v_source_level\.quantity_on_hand/);
  assert.match(migration, /v_source_level\.quantity_reserved <> 0/);
  assert.match(migration, /v_source_volume_available <> v_source_level\.quantity_on_hand/);
  assert.match(migration, /insert into public\.inventory_volume_items/);
  assert.match(migration, /source_item\.unit_cost_minor/);
  assert.match(migration, /set is_active = false/);
});

test("server action enforces product and inventory permissions for positive opening stock", () => {
  assert.match(action, /requireAdminPermission\("products\.manage"\)/);
  assert.match(action, /requireAdminPermission\("inventory\.manage"\)/);
  assert.match(action, /admin_create_product_size_matrix/);
  assert.match(dbTypes, /admin_create_product_size_matrix:/);
  assert.match(migration, /grant execute on function public\.admin_create_product_size_matrix[\s\S]*to service_role/);
  assert.match(migration, /revoke all on function public\.admin_create_product_size_matrix[\s\S]*from public, anon, authenticated/);
});

test("new products support parent category, sub-category, type and enabled size-chart assignment", () => {
  assert.match(taxonomyMigration, /add column if not exists product_type/);
  assert.match(taxonomyMigration, /add column if not exists size_guide_slug/);
  assert.match(categoryFields, /name="categoryId"/);
  assert.match(categoryFields, /parentId/);
  assert.match(action, /parent_id: parsed\.data\.parentId/);
  assert.match(action, /parentId: z\.string\(\)\.uuid\(\)/);
  assert.match(action, /product_type: parsed\.data\.productType/);
  assert.match(action, /size_guide_slug: parsed\.data\.sizeGuideSlug \|\| null/);
  assert.match(action, /hasEnabledSizeGuide/);
  assert.match(listingPage, /name="productType"/);
  assert.match(listingPage, /name="sizeGuideSlug"/);
  assert.match(adminPage, /name="sizeGuideSlug"/);
});

test("product edit page displays existing saved stock and explains missing variant availability", () => {
  assert.match(adminPage, /existingVariants/);
  assert.match(adminPage, /No colour\/size variants exist for this product/);
  assert.match(adminPage, /quantity_on_hand - stock\.quantity_reserved/);
});

test("each colour gallery is attached to a variant and uploads validate the variant belongs to the product", () => {
  assert.match(action, /variant_id: variantId/);
  assert.match(action, /\.eq\("product_id", productId\).*\.eq\("deployment_environment", environment\)/s);
  assert.match(action, /variantId: variantId \|\| null/);
  assert.match(adminPage, /name="variantId"/);
  assert.match(adminPage, /setProductMediaGalleryColour/);
  assert.match(adminPage, /mediaId" value="all-shared"/);
  assert.match(action, /setProductMediaGalleryColour/);
  assert.match(mediaImporter, /name="variantId"/);
  assert.match(mediaImporter, /Gallery colour/);
});

test("customer product gallery includes shared media plus all media assigned to the selected colour's sizes only", () => {
  assert.match(studio, /selectedColorVariantIds = new Set\(colorVariants\.map/);
  assert.match(studio, /media\.variantId\) && selectedColorVariantIds\.has/);
  assert.match(studio, /const galleryImages = \[\.\.\.sharedGallery, \.\.\.colourSpecificGallery\]/);
  assert.match(catalog, /variant_id/);
});

test("parent category shop filters include products stored under active sub-categories", () => {
  assert.match(catalog, /select\("id,parent_id"\)/);
  assert.match(catalog, /\.eq\("parent_id", category\.id\)/);
  assert.match(catalog, /query\.in\("category_id", categoryIds\)/);
  assert.match(shopPage, /getActiveCategories/);
  assert.match(shopPage, /item\.parentId === category\.id/);
});

test("sold-out variants remain disabled and the customer sees an explicit Sold out label", () => {
  assert.match(availability, /availableQuantity === 0 \? "Sold out"/);
  assert.match(studio, /disabled=\{soldOut\}/);
  assert.match(studio, /getVariantOptionStockLabel\(availableQuantity\)/);
});
