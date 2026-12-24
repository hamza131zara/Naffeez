
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261130200854_operational_order_management.sql");
const manualInventory = read("supabase/migrations/20261201191806_manual_sales_inventory_allocation.sql");
const manualStockLifecycle = read("supabase/migrations/20261224100000_manual_order_stock_lifecycle.sql");
const adminUpdates = read("supabase/migrations/20261130201322_operational_order_atomic_admin_updates.sql");
const databaseTypes = read("src/lib/supabase/database.types.ts");
const actions = read("src/app/admin/(protected)/orders/actions.ts");
const ordersPage = read("src/app/admin/(protected)/orders/page.tsx");
const newOrderPage = read("src/app/admin/(protected)/orders/new/page.tsx");
const orderDetail = read("src/app/admin/(protected)/orders/[orderId]/page.tsx");
const customerPage = read("src/app/admin/(protected)/customers/page.tsx");
const customerDetail = read("src/app/admin/(protected)/customers/[customerId]/page.tsx");
const shell = read("src/components/admin-shell.tsx");
const dashboard = read("src/app/admin/(protected)/page.tsx");

test("manual order schema is environment-scoped, private and RLS protected", () => {
  for (const table of ["customers", "orders", "order_items", "order_events"]) {
    assert.match(migration, new RegExp("create table public\\." + table));
    assert.match(migration, new RegExp("alter table public\\." + table + " enable row level security"));
  }
  assert.match(migration, /deployment_environment text not null/);
  assert.match(migration, /revoke all on table public\.customers, public\.orders, public\.order_items, public\.order_events/);
  assert.match(migration, /grant all on table public\.customers, public\.orders, public\.order_items, public\.order_events\s+to service_role/);
  assert.match(migration, /orders_environment_idempotency_unique/);
  assert.match(migration, /customers_environment_phone_unique/);
  assert.match(databaseTypes, /customers: \{/);
  assert.match(databaseTypes, /orders: \{/);
  assert.match(databaseTypes, /order_items: \{/);
  assert.match(databaseTypes, /order_events: \{/);
});

test("manual catalog orders reserve stock atomically and label custom-only lines as untracked", () => {
  assert.match(manualInventory, /quantity_reserved\s*=\s*quantity_reserved\s*\+\s*v_quantity/i);
  assert.match(manualInventory, /quantity_available\s*>=\s*v_quantity/i);
  assert.match(manualInventory, /insert into public\.inventory_reservations/i);
  assert.match(manualInventory, /stock_allocation_status=case when v_tracked_items>0 then 'reserved' else 'not_applied' end/i);
  assert.match(manualInventory, /'reserved'/);
});

test("manual order cancellation and return release reserved stock; dispatch deducts it exactly once", () => {
  assert.match(manualStockLifecycle, /perform private\.release_order_stock\(p_order_id\)/);
  assert.match(manualStockLifecycle, /p_target_status in \('cancelled','returned'\)/);
  assert.match(manualStockLifecycle, /quantity_on_hand=quantity_on_hand-v_reservation\.quantity/i);
  assert.match(manualStockLifecycle, /quantity_reserved=pg_catalog\.greatest\(0,quantity_reserved-v_reservation\.quantity\)/i);
  assert.match(manualStockLifecycle, /insert into public\.inventory_movements/i);
  assert.match(manualStockLifecycle, /reservation_status='deducted'/);
  assert.match(manualStockLifecycle, /stock_allocation_status='deducted'/);
});

test("manual order RPC validates staff role, source, customer, items and environment", () => {
  assert.match(migration, /function public\.admin_create_manual_order/);
  assert.match(migration, /v_role is null or v_role not in \('super_admin', 'admin'\)/);
  assert.match(migration, /p_environment not in \('production', 'staging'\)/);
  assert.match(migration, /p_source not in \('whatsapp', 'phone', 'social', 'in_person', 'other'\)/);
  assert.match(migration, /A manual order submission key is required/);
  assert.match(migration, /on conflict \(deployment_environment, phone_normalized\) do update/);
  assert.match(migration, /stock_allocation_status/);
  assert.match(migration, /'not_applied'/);
  assert.match(migration, /p_items.*jsonb/i);
  assert.match(migration, /line_total_minor/);
});

test("order lifecycle is a locked, audited and role-limited state transition", () => {
  assert.match(migration, /function public\.admin_transition_manual_order/);
  assert.match(migration, /for update/);
  for (const status of ["new", "confirmed", "processing", "packed", "ready_for_dispatch", "dispatched", "delivered", "cancelled", "returned"]) {
    assert.ok(migration.includes("'" + status + "'"), "missing order status " + status);
  }
  assert.match(migration, /v_role = 'fulfillment'/);
  assert.match(migration, /order\.status_change/);
  assert.match(migration, /insert into public\.order_events/);
});

test("admin note and customer corrections are atomic with audit events", () => {
  assert.match(adminUpdates, /function public\.admin_update_manual_order_note/);
  assert.match(adminUpdates, /function public\.admin_update_manual_customer/);
  assert.match(adminUpdates, /insert into private\.audit_events/);
  assert.match(adminUpdates, /insert into public\.order_events/);
  assert.match(adminUpdates, /from public\.orders order_row[\s\S]*for update/);
});

test("manual order server action computes catalogue price from server-side product and variant records", () => {
  assert.match(actions, /requireAdminPermission\("orders\.create"\)/);
  assert.match(actions, /getDeploymentEnvironment\(\)/);
  assert.match(actions, /from\("products"\)/);
  assert.match(actions, /from\("product_variants"\)/);
  assert.match(actions, /variant\?\.price_override_minor \?\? product\.base_price_minor/);
  assert.match(actions, /admin_create_manual_order/);
  assert.match(actions, /p_idempotency_key/);
  assert.match(actions, /p_environment/);
  assert.doesNotMatch(actions, /from\("inventory_levels"\)|from\("inventory_movements"\)/);
});

test("orders and customers admin routes have role gates and environment filters", () => {
  assert.match(ordersPage, /requireAdminPermission\("orders\.view"\)/);
  assert.match(ordersPage, /deployment_environment", environment/);
  assert.match(newOrderPage, /requireAdminPermission\("orders\.create"\)/);
  assert.match(orderDetail, /requireAdminPermission\("orders\.view"\)/);
  assert.match(orderDetail, /deployment_environment", environment/);
  assert.match(customerPage, /requireAdminPermission\("customers\.view"\)/);
  assert.match(customerPage, /deployment_environment", environment/);
  assert.match(customerDetail, /requireAdminPermission\("customers\.view"\)/);
  assert.match(customerDetail, /order history/i);
});

test("admin navigation exposes Orders and Customers only to authorized operational roles", () => {
  assert.match(shell, /label: "Orders",[\s\S]*items:/);
  assert.match(shell, /label: "All orders", href: "\/admin\/orders", roles: ORDER_ROLES/);
  assert.match(shell, /label: "Customers", href: "\/admin\/customers", roles: ORDER_ROLES/);
  assert.match(shell, /const ORDER_ROLES: AdminRole\[\] = \["super_admin", "admin", "fulfillment"\]/);
  assert.match(dashboard, /In progress/);
  assert.match(dashboard, /Operational Order Management/);
});
