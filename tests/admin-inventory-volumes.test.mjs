import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const migration = read("supabase/migrations/20261201191759_inventory_volumes_costing_and_product_media.sql");
const lazyMigration = read("supabase/migrations/20261201191803_inventory_volume_lazy_opening_balances.sql");
const manualMigration = read("supabase/migrations/20261201191806_manual_sales_inventory_allocation.sql");
const adjustmentMigration = read("supabase/migrations/20261201191810_inventory_adjustment_legacy_balance.sql");
const workflow = read(".github/workflows/ci.yml");
const checkoutMigration = read("supabase/migrations/20261130214559_customer_checkout_payments_promotions.sql");
const productActions = read("src/app/admin/(protected)/products/actions.ts");
const mediaImporter = read("src/lib/media/import.ts");
const productPage = read("src/app/admin/(protected)/products/all/page.tsx")
  + read("src/app/admin/(protected)/products/new/page.tsx")
  + read("src/app/admin/(protected)/products/categories/page.tsx");
const productDetail = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const productSizeMatrix = read("src/components/admin-product-size-matrix.tsx");
const inventoryActions = read("src/app/admin/(protected)/inventory/actions.ts");
const inventoryPage = read("src/app/admin/(protected)/inventory/page.tsx");
const volumePage = read("src/app/admin/(protected)/inventory/volumes/page.tsx");
const volumeForm = read("src/app/admin/(protected)/inventory/volumes/volume-receipt-form.tsx");
const reportPage = read("src/app/admin/(protected)/inventory/reports/page.tsx");
const adminShell = read("src/components/admin-shell.tsx");
const css = read("src/app/globals.css");
const databaseTypes = read("src/lib/supabase/database.types.ts");
const nextConfig = read("next.config.ts");

test("purchase volumes and allocations are environment-scoped and server-only", () => {
  assert.match(migration, /create table if not exists public\.inventory_volumes/);
  assert.match(migration, /create table if not exists public\.inventory_volume_items/);
  assert.match(migration, /create table if not exists public\.inventory_volume_allocations/);
  for (const table of ["inventory_volumes", "inventory_volume_items", "inventory_volume_allocations"]) {
    assert.match(migration, new RegExp("alter table public\\." + table + " enable row level security"));
  }
  assert.match(migration, /revoke all on table public\.inventory_volumes, public\.inventory_volume_items, public\.inventory_volume_allocations[\s\S]*from public, anon, authenticated/);
  assert.match(migration, /grant all on table public\.inventory_volumes, public\.inventory_volume_items, public\.inventory_volume_allocations[\s\S]*to service_role/);
  assert.match(migration, /unique \(deployment_environment, volume_code\)/);
  assert.match(migration, /unique \(volume_id, variant_id\)/);
});

test("volume stock is conserved across available, reserved, dispatched and written-off units", () => {
  assert.match(migration, /quantity_available \+ quantity_reserved \+ quantity_sold \+ quantity_written_off = quantity_received/);
  assert.match(migration, /order by volume\.received_on asc, volume\.created_at asc, volume_item\.id asc/);
  assert.match(migration, /allocation_status = 'reserved'/);
  assert.match(migration, /new\.reservation_status = 'released'/);
  assert.match(migration, /new\.reservation_status = 'deducted'/);
  assert.match(migration, /quantity_sold = quantity_sold \+ v_allocation\.quantity/);
});

test("missing historic acquisition costs stay explicitly unknown", () => {
  assert.match(migration, /unit_cost_minor bigint null/);
  assert.match(migration, /cost_is_complete boolean not null default false/);
  assert.match(migration, /cost_of_goods_minor = case[\s\S]*then v_cost_summary\.total_cost_minor[\s\S]*else null/);
  assert.match(migration, /Opening Staging stock — cost not recorded/);
  assert.match(lazyMigration, /Uncosted opening balance/);
  assert.match(reportPage, /Not fully costed/);
  assert.match(reportPage, /Unknown purchase costs are never estimated/);
});

test("voucher discounts are allocated to eligible order items and free delivery is excluded", () => {
  assert.match(migration, /reward_type = 'free_delivery'/);
  assert.match(migration, /allowed_product_ids/);
  assert.match(migration, /excluded_product_ids/);
  assert.match(migration, /allowed_category_ids/);
  assert.match(migration, /excluded_category_ids/);
  assert.match(migration, /voucher_discount_minor = v_share/);
  assert.match(reportPage, /No voucher/);
  assert.match(reportPage, /VOUCHER PERFORMANCE/);
  assert.match(reportPage, /voucher\.percent_off \+ "% off · "/);
});

test("manual order status transitions release on cancellation and deduct on dispatch", () => {
  const start = checkoutMigration.indexOf("CREATE OR REPLACE FUNCTION public.admin_transition_manual_order");
  const transition = checkoutMigration.slice(start, checkoutMigration.indexOf("CREATE OR REPLACE FUNCTION public.admin_issue_gift_card", start));
  assert.ok(start >= 0);
  assert.match(transition, /perform private\.release_order_stock\(p_order_id\)/);
  assert.match(transition, /p_target_status='dispatched' and v_order\.stock_allocation_status='reserved'/);
  assert.match(transition, /quantity_on_hand=quantity_on_hand-v_reservation\.quantity/);
  assert.match(transition, /reservation_status='deducted'/);
  assert.match(transition, /stock_allocation_status='deducted'/);
});

test("manual catalog orders reserve stock and enter the same FIFO allocation ledger", () => {
  assert.match(manualMigration, /quantity_reserved=quantity_reserved\+v_quantity/);
  assert.match(manualMigration, /insert into public\.inventory_reservations/);
  assert.match(manualMigration, /'reserved',null/);
  assert.match(manualMigration, /stock_allocation_status=case when v_tracked_items>0 then 'reserved' else 'not_applied' end/);
  assert.match(manualMigration, /Insufficient available stock/);
  assert.match(manualMigration, /Custom non-catalog lines[\s\S]*remain untracked/);
});

test("legacy inventory can be adjusted before its first FIFO reservation", () => {
  assert.match(adjustmentMigration, /v_previous_available integer := 0/);
  assert.match(adjustmentMigration, /v_tracked_available/);
  assert.match(adjustmentMigration, /Legacy stock adopted before an inventory reduction/);
  assert.match(adjustmentMigration, /quantity_written_off = quantity_written_off \+ v_take/);
  assert.match(adjustmentMigration, /Purchase-volume available stock exceeds the inventory control total/);
});

test("CI covers Phase 4.2E and Phase 4.2F staging pull request bases and branch pushes", () => {
  assert.match(workflow, /pull_request:[\s\S]*phase-4-2d-checkout-payments-promotions[\s\S]*phase-4-2e-admin-inventory-media/);
  assert.match(workflow, /phase-4-2e-\*/);
  assert.match(workflow, /phase-4-2f-\*/);
});

test("product gallery accepts image and video uploads with server-side signature and size validation", () => {
  assert.match(productDetail, /name="files"[^>]*multiple/);
  assert.match(productDetail, /video\/mp4,video\/webm/);
  assert.match(productActions, /formData\.getAll\("files"\)/);
  assert.match(productActions, /MEDIA_BATCH_LIMIT = 10/);
  assert.match(productActions, /MEDIA_IMAGE_LIMIT_BYTES = 8 \* 1024 \* 1024/);
  assert.match(productActions, /MEDIA_VIDEO_LIMIT_BYTES = 25 \* 1024 \* 1024/);
  assert.match(productDetail, /Google Drive files are shared as Anyone with the link/);
  assert.match(productDetail, /40 MB total per batch/);
  assert.match(productDetail, /Pixabay\/Pexels page exposing a downloadable file/);
  assert.match(productActions, /MEDIA_BATCH_LIMIT_BYTES = 40 \* 1024 \* 1024/);
  assert.match(productActions, /detectMediaFile/);
  assert.match(mediaImporter, /image\/jpeg/);
  assert.match(mediaImporter, /video\/mp4/);
  assert.match(productActions, /media_type: image\.mediaType/);
  assert.match(productActions, /admin\.storage\.from\("product-media"\)\.upload/);
  assert.match(nextConfig, /bodySizeLimit: "50mb"/);
});

test("Google Drive, direct HTTPS and Pixabay/Pexels media imports are copied to private product storage", () => {
  assert.match(productDetail, /FROM GOOGLE DRIVE OR PUBLIC URL/);
  assert.match(productDetail, /Anyone with the link/);
  assert.match(productDetail, /Pixabay, Pexels and direct media URLs/);
  assert.match(productActions, /export async function importProductMediaFromUrls/);
  assert.match(mediaImporter, /googleDriveDownloadUrl/);
  assert.match(mediaImporter, /drive\.google\.com/);
  assert.match(mediaImporter, /resolveProviderPageMediaUrl/);
  assert.match(mediaImporter, /cdn\.pixabay\.com/);
  assert.match(mediaImporter, /videos\.pexels\.com/);
  assert.match(mediaImporter, /redirects must remain on HTTPS/);
  assert.match(productActions, /admin\.storage\.from\("product-media"\)\.upload/);
  assert.match(productActions, /MEDIA_BATCH_LIMIT/);
  assert.match(productActions, /importPublicMediaUrl/);
});

test("product season and audience are separate inventory filters", () => {
  assert.match(migration, /add column if not exists audience text not null default 'men'/);
  assert.match(productPage, /name="season"/);
  assert.match(productPage, /name="audience"/);
  assert.match(productDetail, /name="audience"/);
  assert.match(inventoryPage, /params\.season/);
  assert.match(inventoryPage, /params\.audience/);
  assert.match(inventoryPage, /name="q"/);
  assert.match(databaseTypes, /audience: string/);
});

test("purchase volume screen records quantity and actual per-unit acquisition cost", () => {
  assert.match(volumeForm, /name="volumeCode"/);
  assert.match(volumeForm, /name="variantId"/);
  assert.match(volumeForm, /name="quantity"/);
  assert.match(volumeForm, /name="unitCost"/);
  assert.match(inventoryActions, /admin_receive_inventory_volume/);
  assert.match(inventoryActions, /Math\.round\(item\.data\.unitCost \* 100\)/);
  assert.match(volumePage, /Purchase investment/);
  assert.match(volumePage, /FIFO sales history/);
});

test("inventory sales reporting splits dispatched units by voucher and calculates gross product margin", () => {
  assert.match(reportPage, /Gross merchandise sales/);
  assert.match(reportPage, /Voucher discounts on products/);
  assert.match(reportPage, /Sales split by voucher/);
  assert.match(reportPage, /Gross profit before operating costs/);
  assert.match(reportPage, /dispatched or delivered/);
  assert.match(reportPage, /delivery, packaging, tax and operating expenses/);
});

test("admin sidebar groups remain role-filtered and mobile responsive", () => {
  assert.match(adminShell, /label: "Orders"[\s\S]*items:/);
  assert.match(adminShell, /label: "Products"[\s\S]*items:/);
  assert.match(adminShell, /label: "Inventory"[\s\S]*Receive stock[\s\S]*Sales & profit/);
  assert.match(adminShell, /<details className="admin-nav__group"/);
  assert.match(adminShell, /item\.roles\.includes\(role\)/);
  assert.match(css, /admin-nav__group-summary/);
  assert.match(css, /@media \(max-width: 680px\)[\s\S]*admin-nav \{/);
});


test("purchase receiving uses a product size-by-colour matrix and adds quantities to existing SKUs", () => {
  assert.ok(volumePage.includes("size × colour intersection"));
  assert.ok(volumeForm.includes("Receive {formatNumber(totalUnits)} pieces into inventory"));
  assert.ok(volumeForm.includes("Existing stock is reference only"));
  assert.ok(volumeForm.includes("quantityOnHand"));
  assert.ok(volumeForm.includes("quantityReserved"));
  assert.ok(volumeForm.includes('name="variantId"'));
  assert.ok(volumeForm.includes('name="quantity"'));
  assert.ok(volumeForm.includes('name="unitCost"'));
  assert.ok(volumeForm.includes("Default purchase cost per piece"));
  assert.ok(volumeForm.includes("different cost in a cell"));
  assert.ok(inventoryActions.includes("admin_receive_inventory_volume"));
  assert.ok(inventoryActions.includes("unit_cost_minor: Math.round(item.data.unitCost * 100)"));
});

test("purchase receiving and stock corrections accept all PostgreSQL UUID bit patterns", () => {
  assert.ok(inventoryActions.includes("isPostgresUuid"));
  assert.ok(inventoryActions.includes('variantId: z.string().refine(isPostgresUuid'));
  assert.ok(!inventoryActions.includes("z.string().uuid()"));
});

test("stock receiving can be opened from a product and every restocking link uses the receive workflow", () => {
  assert.ok(productDetail.includes("/admin/inventory/volumes?productId="));
  assert.ok(inventoryPage.includes("Receive stock"));
  assert.ok(inventoryPage.includes("For new purchases, use Receive stock"));
  assert.ok(productDetail.includes("Gallery media:"));
  assert.ok(productDetail.includes("!entry.variant_id"));
  assert.ok(productSizeMatrix.includes("Use Receive stock to add pieces"));
  assert.ok(adminShell.includes('{ label: "Receive stock"'));
  assert.ok(!adminShell.includes('{ label: "Purchase volumes"'));
});

test("generated Supabase types describe new inventory entities and RPC", () => {
  assert.match(databaseTypes, /inventory_volumes: \{/);
  assert.match(databaseTypes, /inventory_volume_items: \{/);
  assert.match(databaseTypes, /inventory_volume_allocations: \{/);
  assert.match(databaseTypes, /admin_receive_inventory_volume: \{/);
  assert.match(databaseTypes, /voucher_discount_minor: number/);
  assert.match(databaseTypes, /cost_of_goods_minor: number \| null/);
  assert.match(databaseTypes, /referencedRelation: "inventory_volumes"/);
  assert.match(databaseTypes, /referencedRelation: "inventory_volume_items"/);
});
