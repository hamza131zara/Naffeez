import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261221060021_index_invoice_notification_foreign_keys.sql", import.meta.url),
  "utf8"
);

test("invoice and notification foreign keys have dedicated supporting indexes", () => {
  assert.match(migration, /customer_notifications_user_id_idx[\s\S]*?on public\.customer_notifications \(user_id\)/);
  assert.match(migration, /customer_notifications_order_id_idx[\s\S]*?on public\.customer_notifications \(order_id\)/);
  assert.match(migration, /notification_outbox_order_fk_idx[\s\S]*?on public\.notification_outbox \(order_id\)/);
  assert.match(migration, /order_invoices_order_fk_idx[\s\S]*?on public\.order_invoices \(order_id\)/);
});
