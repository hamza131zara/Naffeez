import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261215060136_invoices_and_transactional_notification_outbox.sql");
const pdfAccess = read("src/lib/invoices/access.ts");
const customerPage = read("src/app/account/orders/[orderId]/invoice/page.tsx");
const customerPdf = read("src/app/account/orders/[orderId]/invoice/pdf/route.ts");
const adminPage = read("src/app/admin/(protected)/orders/[orderId]/invoice/page.tsx");
const adminPdf = read("src/app/admin/(protected)/orders/[orderId]/invoice/pdf/route.ts");
const parcelPage = read("src/app/admin/(protected)/orders/[orderId]/parcel-label/page.tsx");
const parcelPdf = read("src/app/admin/(protected)/orders/[orderId]/parcel-label/pdf/route.ts");
const previewPage = read("src/app/admin/(protected)/invoices/preview/page.tsx");
const previewPdf = read("src/app/admin/(protected)/invoices/preview/pdf/route.ts");
const previewParcel = read("src/app/admin/(protected)/invoices/preview/parcel-label/page.tsx");
const paperControls = read("src/components/invoice-print-controls.tsx");
const documentPreview = read("src/components/invoice-document-preview.tsx");
const dispatch = read("src/lib/notifications/dispatch.ts");
const maintenance = read("src/app/api/internal/maintenance/route.ts");
const notificationPage = read("src/app/admin/(protected)/notifications/page.tsx");
const notificationActions = read("src/app/admin/(protected)/notifications/actions.ts");
const workflow = read(".github/workflows/naffeez-staging-maintenance.yml");
const ownerSettings = read("src/components/admin-store-settings-page.tsx");
const settingsAction = read("src/app/admin/(protected)/store-settings/actions.ts");
const adminShell = read("src/components/admin-shell.tsx");
const customerOrder = read("src/app/account/orders/[orderId]/page.tsx");
const adminOrder = read("src/app/admin/(protected)/orders/[orderId]/page.tsx");

test("invoice numbering and immutable order snapshot are allocated server-side and idempotently", () => {
  assert.match(migration, /create table if not exists public\.invoice_number_sequences/);
  assert.match(migration, /create table if not exists public\.order_invoices/);
  assert.match(migration, /unique \(deployment_environment, order_id\)/);
  assert.match(migration, /order_invoices_immutable/);
  assert.match(migration, /Invoice snapshots are immutable/);
  assert.match(migration, /revoke all on public\.order_invoices from service_role/);
  assert.match(migration, /grant select on public\.order_invoices to service_role/);
  assert.match(migration, /unique \(deployment_environment, invoice_number\)/);
  assert.match(migration, /for update/);
  assert.match(migration, /ensure_order_invoice_snapshot/);
  assert.match(migration, /seller_details_complete/);
  assert.match(migration, /order_items item/);
  assert.match(migration, /payment_status/);
  assert.match(migration, /on conflict \(deployment_environment, order_id\) do nothing/);
  assert.match(pdfAccess, /user_id", userId/);
  assert.match(pdfAccess, /ensure_order_invoice_snapshot/);
});

test("PDF renderer supports approved presets, custom dimensions, orientation, margin and scaling", async () => {
  const renderer = await import("../src/lib/invoices/pdf.mjs");
  for (const format of ["A4", "A5", "LETTER", "THERMAL80", "THERMAL58", "LABEL4X6"]) {
    const settings = renderer.getPdfPageSettings({ format }, format === "LABEL4X6" ? "parcel" : "invoice");
    assert.ok(settings.width > 0 && settings.height > 0, "invalid preset " + format);
  }
  const custom = renderer.getPdfPageSettings({
    format: "CUSTOM", width: 4, height: 6, unit: "in", orientation: "portrait", margin: 5, scale: 100
  });
  assert.equal(Math.round(custom.width), 288);
  assert.equal(Math.round(custom.height), 432);
  assert.equal(Math.round(custom.margin), 14);
  const landscape = renderer.getPdfPageSettings({ format: "A4", orientation: "landscape" });
  assert.ok(landscape.width > landscape.height);
  assert.equal(renderer.getPdfPageSettings({ format: "CUSTOM", width: 5, height: 5, unit: "mm" }).width < 300, true);
});

test("invoice PDF is a real PDF document and labels have their own 4x6 layout", async () => {
  const renderer = await import("../src/lib/invoices/pdf.mjs");
  const snapshot = {
    schema_version: 1, invoice_number: "NAF-STG-2026-000001",
    issued_at: "2026-12-15T00:00:00.000Z", currency: "PKR", preview_only: true,
    seller: { name: "Naffeez" }, seller_details_complete: false,
    buyer: { name: "Example recipient", address_line1: "Example address", city: "Example city", country: "Pakistan" },
    order: { order_number: "NF-STG-PREVIEW" },
    items: [{ title: "Sample item", sku: "SAMPLE", quantity: 1, unit_price_minor: 100000, line_total_minor: 100000 }],
    totals: { subtotal_minor: 100000, shipping_minor: 0, discount_minor: 0, gift_card_minor: 0, total_minor: 100000 }
  };
  const invoice = renderer.buildInvoicePdf(snapshot, "preview_only", { format: "A4" });
  assert.ok(invoice.subarray(0, 8).toString("ascii").includes("%PDF-1.4"));
  const text = invoice.toString("ascii");
  assert.match(text, /STAGING PREVIEW - NOT A VALID INVOICE/);
  assert.match(text, /NF-STG-PREVIEW/);
  const label = renderer.buildParcelLabelPdf(snapshot, { format: "LABEL4X6" });
  assert.ok(label.subarray(0, 8).toString("ascii").includes("%PDF-1.4"));
  assert.match(label.toString("ascii"), /NOT FOR SHIPPING/);
});

test("customer invoice routes require account ownership or a signed guest token and use private no-store PDFs", () => {
  assert.match(customerPage, /auth\.getUser\(\)/);
  assert.match(customerPage, /verifyGuestOrderAccessToken/);
  assert.match(customerPage, /loadInvoiceForCustomer\(orderId, order\.user_id/);
  assert.match(customerPdf, /verifyGuestOrderAccessToken/);
  assert.match(customerPdf, /loadInvoiceForCustomer\(orderId, order\.user_id/);
  assert.match(customerPdf, /Cache-Control.*private, no-store/);
  assert.match(customerPdf, /Content-Type.*application\/pdf/);
});

test("Admin invoice and parcel-label routes enforce explicit permissions", () => {
  assert.match(adminPage, /requireAdminPermission\("invoices\.manage"\)/);
  assert.match(adminPdf, /requireAdminPermission\("invoices\.manage"\)/);
  assert.match(parcelPage, /requireAdminPermission\("dispatch\.manage"\)/);
  assert.match(parcelPdf, /requireAdminPermission\("dispatch\.manage"\)/);
  assert.match(parcelPage, /immutable order snapshot/);
});

test("sample invoice and parcel-label template routes are retired instead of exposed in admin", () => {
  assert.match(previewPage, /requireAdminPermission\("invoices\.manage"\)/);
  assert.match(previewPage, /redirect\("\/admin\/orders"\)/);
  assert.match(previewPdf, /requireAdminPermission\("invoices\.manage"\)/);
  assert.match(previewPdf, /status: 410/);
  assert.match(previewParcel, /requireAdminPermission\("dispatch\.manage"\)/);
  assert.match(previewParcel, /redirect\("\/admin\/orders"\)/);
  assert.match(documentPreview, /NOT A VALID INVOICE/);
  assert.match(paperControls, /CUSTOM/);
  assert.match(paperControls, /THERMAL80/);
  assert.match(paperControls, /THERMAL58/);
  assert.match(paperControls, /LABEL4X6/);
});

test("order-created and payment events create a deduplicated private notification outbox", () => {
  assert.match(migration, /create table if not exists public\.notification_outbox/);
  assert.match(migration, /unique \(deployment_environment, dedupe_key\)/);
  assert.match(migration, /for update skip locked/);
  assert.match(migration, /order_created/);
  assert.match(migration, /payment_proof_submitted/);
  assert.match(migration, /payment_verified/);
  assert.match(migration, /payment_rejected/);
  assert.match(migration, /admin_new_order/);
  assert.match(migration, /order_status/);
  assert.match(migration, /order_events_invoice_notifications/);
  assert.match(migration, /revoke all on public\.notification_outbox from public, anon, authenticated/);
});

test("transactional email dispatcher uses Resend, retries failures, and never sends promotional campaigns", () => {
  assert.match(dispatch, /RESEND_API_KEY/);
  assert.match(dispatch, /RESEND_FROM_EMAIL/);
  assert.match(dispatch, /api\.resend\.com\/emails/);
  assert.match(dispatch, /status: "retry"/);
  assert.match(dispatch, /status: "blocked"/);
  assert.match(dispatch, /exponential|Math\.pow/);
  assert.doesNotMatch(dispatch, /marketing_campaign|marketing_opt_in|sendMarketing/i);
  assert.match(dispatch, /invoice_ready/);
  assert.match(dispatch, /payment_proof_received/);
});

test("maintenance endpoint is authenticated, cleans expired reservations and dispatches notifications", () => {
  assert.match(maintenance, /CRON_SECRET/);
  assert.match(maintenance, /timingSafeEqual/);
  assert.match(maintenance, /release_expired_checkout_reservations/);
  assert.match(maintenance, /dispatchNotificationOutbox/);
  assert.match(workflow, /cron: "\*\/15 \* \* \* \*"/);
  assert.match(workflow, /NAFFEEZ_STAGING_CRON_SECRET/);
  assert.match(workflow, /naffeez-staging\.onrender\.com\/api\/internal\/maintenance/);
});

test("in-app notifications are linked to authenticated customers, deduplicated and user-scoped", () => {
  assert.match(migration, /create table if not exists public\.customer_notifications/);
  assert.match(migration, /references auth\.users\(id\) on delete cascade/);
  assert.match(migration, /unique \(deployment_environment, dedupe_key\)/);
  assert.match(migration, /enqueue_customer_notification/);
  assert.match(migration, /'order_received'/);
  assert.match(migration, /'payment_proof_received'/);
  assert.match(migration, /'order_status'/);
  const customerPage = read("src/app/account/notifications/page.tsx");
  const customerAction = read("src/app/account/notifications/actions.ts");
  assert.match(customerPage, /auth\.getUser\(\)/);
  assert.match(customerPage, /\.eq\("user_id", auth\.user\.id\)/);
  assert.match(customerAction, /\.eq\("user_id", data\.user\.id\)/);
  assert.match(customerAction, /markCustomerNotificationRead/);
});

test("Admin has an outbox review/retry page and orders link to invoices and parcel labels", () => {
  assert.match(adminShell, /Notifications & Email/);
  const permissions = read("src/lib/supabase/permissions.ts");
  const adminPermissions = permissions.slice(permissions.indexOf("admin: ["), permissions.indexOf("fulfillment: ["));
  const contentManagerPermissions = permissions.slice(permissions.indexOf("content_manager: ["));
  assert.ok(adminPermissions.includes('"notifications.manage"'));
  assert.ok(!contentManagerPermissions.includes('"notifications.manage"'));
  assert.match(adminShell, /Notifications & Email[^\n]*roles: ADMIN_ROLES/);
  assert.match(notificationPage, /notifications\.manage/);
  assert.match(notificationActions, /retryNotification/);
  assert.match(customerOrder, /View \/ print invoice/);
  assert.match(adminOrder, /Print invoice/);
  assert.match(adminOrder, /Print parcel label/);
});

test("invoice seller legal fields remain owner controlled and are saved to private store profile", () => {
  assert.match(ownerSettings, /Legal business name/);
  assert.match(ownerSettings, /Business registration number/);
  assert.match(ownerSettings, /Tax registration number/);
  assert.match(settingsAction, /legal_business_name/);
  assert.match(settingsAction, /business_registration_number/);
  assert.match(settingsAction, /tax_registration_number/);
  assert.match(settingsAction, /invoice_prefix/);
  assert.match(migration, /private\.store_settings/);


test("invoice and transactional notification event automation is enabled for both Staging and Production", () => {
  const migration = read("supabase/migrations/20261222120629_enable_production_invoice_notification_events.sql");
  assert.ok(migration.includes("create or replace function private.handle_order_event_invoice_and_notifications"));
  assert.ok(!migration.includes("deployment_environment <> 'staging'"));
  assert.ok(migration.includes("ensure_order_invoice_snapshot(v_order.deployment_environment, v_order.id)"));
  assert.ok(migration.includes("private.enqueue_customer_notification("));
  assert.ok(migration.includes("private.enqueue_order_notification("));
  for (const event of [
    "order_created",
    "payment_proof_submitted",
    "payment_verified",
    "payment_rejected",
    "status_changed"
  ]) {
    assert.ok(migration.includes(event), "event handler must support " + event);
  }
});
});