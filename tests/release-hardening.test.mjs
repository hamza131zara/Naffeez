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
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /Run it after Render reports the new Staging deployment as live/);
  assert.doesNotMatch(workflow, /pull_request:/);
  assert.doesNotMatch(workflow, /push:/);
});

test("Supabase Storage backup and restore helpers preserve bucket metadata and guard object paths", () => {
  const backup = read("scripts/backup-supabase-storage.mjs");
  const restore = read("scripts/restore-supabase-storage.mjs");
  const backupWorkflow = read(".github/workflows/backup-staging-database.yml");
  const restoreWorkflow = read(".github/workflows/restore-drill-staging.yml");
  assert.match(backup, /storage\.listBuckets/);
  assert.match(backup, /\.list\(prefix/);
  assert.match(backup, /\.download\(objectPath/);
  assert.match(backup, /maximumTotalBytes/);
  assert.match(backup, /maximumObjects/);
  assert.match(backup, /path traversal/i);
  assert.match(restore, /storage\.createBucket/);
  assert.match(restore, /storage\.updateBucket/);
  assert.match(restore, /upsert: true/);
  assert.match(restore, /tglnolhzjapcbkzdwybe/);
  assert.match(restore, /Path traversal/);
  assert.match(backupWorkflow, /NAFFEEZ_STAGING_SUPABASE_SERVICE_KEY/);
  assert.match(backupWorkflow, /backup\/storage-manifest\.json/);
  assert.match(restoreWorkflow, /NAFFEEZ_RESTORE_SUPABASE_SERVICE_KEY/);
  assert.match(restoreWorkflow, /restore-supabase-storage\.mjs/);
});

test("database backup workflow encrypts the archive before upload and never uploads plaintext", () => {
  const workflow = read(".github/workflows/backup-staging-database.yml");
  assert.match(workflow, /supabase db dump --remote=/);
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
  assert.ok(workflow.includes("restore-default-privileges.sql"));
  assert.match(workflow, /ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated/);
  assert.match(workflow, /ALTER DEFAULT PRIVILEGES IN SCHEMA private REVOKE ALL ON FUNCTIONS FROM anon, authenticated/);
  assert.ok(workflow.indexOf("--file /backup/restore-default-privileges.sql") < workflow.indexOf("--file /backup/schema.sql"));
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


test("untrusted customer and admin collections have explicit upper bounds", () => {
  const chat = read("src/app/api/support/chat/route.ts");
  const checkout = read("src/app/checkout/actions.ts");
  const orders = read("src/app/admin/(protected)/orders/actions.ts");
  const products = read("src/app/admin/(protected)/products/actions.ts");
  const promotions = read("src/app/admin/(protected)/promotions/actions.ts");
  const inventory = read("src/app/admin/(protected)/inventory/actions.ts");
  const settings = read("src/app/admin/(protected)/store-settings/actions.ts");

  assert.match(chat, /history:\s*z\.array/);
  assert.match(chat, /\.max\(8\)\.optional\(\)\.default\(\[\]\)/);
  assert.match(checkout, /\.min\(1\)\.max\(20\)\.safeParse\(raw\)/);
  assert.match(orders, /\.min\(1\)\.max\(50\)\.safeParse\(rawLines\)/);
  assert.match(products, /\.min\(1\)\.max\(20\)/);
  assert.match(promotions, /\.max\(100\)\.safeParse\(entries\)/);
  assert.match(inventory, /variantIds\.length > 100/);
  assert.match(settings, /\.min\(1\)\.max\(12\)\.safeParse\(slides\)/);
  assert.match(settings, /cards: z\.array\(homepageCardSchema\)\.max\(10\)/);
  assert.match(settings, /tickerItems: z\.array\(homepageTickerItemSchema\)\.max\(12\)/);
});


test("reservation expiry cleanup is isolated to the guarded maintenance endpoint", () => {
  const catalog = read("src/lib/catalog/queries.ts");
  const maintenance = read("src/app/api/internal/maintenance/route.ts");
  const workflow = read(".github/workflows/naffeez-staging-maintenance.yml");

  assert.doesNotMatch(catalog, /release_expired_checkout_reservations|releaseExpiredCheckoutHolds/);
  assert.match(maintenance, /if \(!authorised\(request\)\)/);
  assert.match(maintenance, /rpc\("release_expired_checkout_reservations"/);
  assert.ok(workflow.includes("cron: \"*/15 * * * *\""));
  assert.match(workflow, /NAFFEEZ_STAGING_CRON_SECRET/);
  assert.match(workflow, /naffeez-staging\.onrender\.com\/api\/internal\/maintenance/);
});


test("public storefront controls and managed homepage text meet accessible naming and contrast rules", () => {
  const supportChat = read("src/components/support-chat-widget.tsx");
  const header = read("src/components/store-header.tsx");
  const styles = read("src/app/globals.css");
  const homepage = read("src/app/page.tsx");
  const experience = read("src/lib/storefront/homepage-experience.ts");

  const launcher = supportChat.split("\n").find((line) => line.includes('className="support-chat-launcher"')) ?? "";
  assert.ok(launcher.includes('aria-controls="naffeez-support-panel"'));
  assert.ok(launcher.includes("aria-expanded={open}"));
  assert.ok(!launcher.includes("aria-label="));
  assert.ok(supportChat.includes('<span>{open ? "Close" : "Ask Naffeez"}</span>'));
  assert.ok(header.includes('<aside className="announcement-bar"'));
  assert.ok(styles.includes("--text-secondary: #555555"));
  assert.ok(styles.includes("--text-muted: #626262"));
  assert.ok(experience.includes("function readableColor(candidate: string, background: string, minimum = 4.5)"));
  assert.ok(experience.includes("textColorLight = readableColor"));
  assert.ok(experience.includes("textColorDark = readableColor"));
  assert.ok(homepage.includes('"--homepage-text-light": block.textColorLight'));
  assert.ok(homepage.includes('"--homepage-text-dark": block.textColorDark'));
});


test("Staging and CI restore the exact audited lockfile and install it with npm ci", () => {
  const helper = read("scripts/prepare-lockfile.mjs");
  const packageJson = JSON.parse(read("package.json"));
  const ci = read(".github/workflows/ci.yml");
  const audit = read(".github/workflows/release-hardening-audit.yml");

  assert.equal(packageJson.scripts.preinstall, "node scripts/prepare-lockfile.mjs --prepare-only");
  assert.equal(packageJson.scripts.prebuild, "node scripts/prepare-lockfile.mjs");
  assert.match(helper, /brotliDecompressSync/);
  assert.match(helper, /createHash\("sha256"\)/);
  assert.match(helper, /manifest\\.sha256/);
  assert.match(helper, /manifest\\.partLengths/);
  assert.equal(packageJson.dependencies.sharp, "0.35.6");
  const payloadManifest = JSON.parse(read("lockfile-payload/manifest.json"));
  assert.equal(payloadManifest.formatVersion, 1);
  assert.match(payloadManifest.sha256, /^[a-f0-9]{64}$/);
  assert.ok(payloadManifest.partLengths.length > 0);
  const payloadParts = payloadManifest.partLengths.map((_, index) =>
    read("lockfile-payload/part-" + String(index).padStart(2, "0") + ".b64").trim()
  );
  assert.deepEqual(payloadParts.map((part) => part.length), payloadManifest.partLengths);
  assert.match(helper, /lockfileVersion !== 3/);
  assert.match(helper, /node_modules\/zod/);
  assert.ok(helper.includes('spawnSync(npm, ["ci", "--no-audit", "--no-fund"]'));
  assert.match(helper, /NAFFEEZ_SKIP_LOCK_INSTALL/);
  assert.match(helper, /process\.argv\[2\] !== "--prepare-only"/);
  assert.match(ci, /Restore audited package lock/);
  assert.match(ci, /npm ci --no-audit --no-fund/);
  assert.match(audit, /Restore audited package lock/);
  assert.match(audit, /npm ci --no-audit --no-fund/);
  assert.match(audit, /npm audit --omit=dev --json/);
});
