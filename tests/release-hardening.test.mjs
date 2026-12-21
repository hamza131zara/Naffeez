import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("patched Zod version is pinned and the release audit covers production dependencies", () => {
  const packageJson = JSON.parse(read("package.json"));
  assert.equal(packageJson.dependencies.zod, "4.6.7");
  const audit = read(".github/workflows/release-hardening-audit.yml");
  assert.match(audit, /npm audit --json/);
  assert.match(audit, /npm audit --omit=dev --json/);
  assert.match(audit, /naffeez-release-hardening-audit/);
  assert.match(audit, /contents: read/);
  assert.doesNotMatch(audit, /git push/);
});

test("Staging browser QA covers small, tablet and desktop widths with axe", () => {
  const script = read("scripts/staging-browser-qa.mjs");
  const workflow = read(".github/workflows/staging-browser-qa.yml");
  for (const width of ["320", "375", "768", "1024", "1440"]) assert.ok(script.includes(width));
  assert.match(script, /AxeBuilder/);
  assert.match(script, /wcag21aa/);
  assert.match(script, /wcag22aa/);
  assert.match(script, /horizontalOverflow/);
  assert.match(script, /pageErrors/);
  assert.match(workflow, /pull_request/);
  assert.match(workflow, /phase-4-2e-admin-inventory-media/);
});

test("database backup workflow encrypts the archive before upload and never uploads plaintext", () => {
  const workflow = read(".github/workflows/backup-staging-database.yml");
  assert.match(workflow, /supabase db dump --db-url/);
  assert.match(workflow, /--role-only/);
  assert.match(workflow, /--data-only --use-copy/);
  assert.match(workflow, /aes-256-cbc/);
  assert.match(workflow, /SHA256SUMS/);
  assert.match(workflow, /naffeez-staging-logical\.tar\.enc/);
  assert.doesNotMatch(workflow, /path:[\s\S]*?roles\.sql[\s\S]*?schema\.sql[\s\S]*?data\.sql/);
  assert.match(workflow, /NAFFEEZ_BACKUP_ENCRYPTION_PASSPHRASE/);
});

test("restore drill requires an explicit disposable target and rejects the live Staging host", () => {
  const workflow = read(".github/workflows/restore-drill-staging.yml");
  assert.match(workflow, /RESTORE-TO-DISPOSABLE-STAGING/);
  assert.match(workflow, /NAFFEEZ_RESTORE_DB_URL/);
  assert.match(workflow, /source\.hostname == target\.hostname/);
  assert.match(workflow, /tglnolhzjapcbkzdwybe/);
  assert.match(workflow, /pg_restore|psql/);
  assert.match(workflow, /--single-transaction/);
});

test("invoice/notification rollback only removes the event trigger and has a forward recovery script", () => {
  const rollback = read("supabase/operations/disable-invoice-notification-trigger.sql");
  const restore = read("supabase/operations/enable-invoice-notification-trigger.sql");
  assert.match(rollback, /drop trigger if exists order_events_invoice_notifications/);
  assert.doesNotMatch(rollback, /drop table|truncate|delete from/i);
  assert.match(restore, /create trigger order_events_invoice_notifications/);
  assert.match(restore, /private\.handle_order_event_invoice_and_notifications/);
});

test("Staging-only invoice foreign keys have supporting indexes", () => {
  const migration = read("supabase/migrations/20261221060021_index_invoice_notification_foreign_keys.sql");
  for (const name of [
    "customer_notifications_user_id_idx",
    "customer_notifications_order_id_idx",
    "notification_outbox_order_fk_idx",
    "order_invoices_order_fk_idx"
  ]) assert.ok(migration.includes(name));
});
