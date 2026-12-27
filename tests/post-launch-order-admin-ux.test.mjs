import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const guestAccess = read("src/lib/orders/guest-order-access.ts");
const notificationDispatch = read("src/lib/notifications/dispatch.ts");
const customerOrder = read("src/app/account/orders/[orderId]/page.tsx");
const customerOrderActions = read("src/app/account/orders/actions.ts");
const customerInvoice = read("src/app/account/orders/[orderId]/invoice/page.tsx");
const customerInvoicePdf = read("src/app/account/orders/[orderId]/invoice/pdf/route.ts");
const adminOrderActions = read("src/app/admin/(protected)/orders/actions.ts");
const adminOrder = read("src/app/admin/(protected)/orders/[orderId]/page.tsx");
const adminLayout = read("src/app/admin/(protected)/layout.tsx");
const adminShell = read("src/components/admin-shell.tsx");
const customerAccount = read("src/app/account/page.tsx");
const sizeChartLibrary = read("src/components/admin-size-chart-library.tsx");
const sizeChartActions = read("src/app/admin/(protected)/store-settings/actions.ts");
const storeSettings = read("src/components/admin-store-settings-page.tsx");
const createProductPage = read("src/app/admin/(protected)/products/all/page.tsx")
  + read("src/app/admin/(protected)/products/new/page.tsx")
  + read("src/app/admin/(protected)/products/categories/page.tsx");
const editProductPage = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const invoicePreviewPage = read("src/app/admin/(protected)/invoices/preview/page.tsx");
const invoicePreviewPdf = read("src/app/admin/(protected)/invoices/preview/pdf/route.ts");
const parcelPreviewPage = read("src/app/admin/(protected)/invoices/preview/parcel-label/page.tsx");
const parcelPreviewPdf = read("src/app/admin/(protected)/invoices/preview/parcel-label/pdf/route.ts");
const publicHeader = read("src/components/store-header.tsx");

test("guest order email access is signed, time-limited and bound to the exact order and user", () => {
  assert.match(guestAccess, /createHmac\("sha256"/);
  assert.match(guestAccess, /timingSafeEqual/);
  assert.match(guestAccess, /30 \* 24 \* 60 \* 60/);
  assert.match(guestAccess, /createGuestOrderAccessToken/);
  assert.match(guestAccess, /verifyGuestOrderAccessToken/);
  assert.match(notificationDispatch, /createGuestOrderAccessToken\(item\.order_id, order\.user_id\)/);
  assert.match(notificationDispatch, /select\("id,user_id,order_number/);
  assert.match(notificationDispatch, /customerAccessQuery/);
  assert.match(customerOrder, /verifyGuestOrderAccessToken/);
  assert.match(customerOrder, /guestLinkOnly/);
  assert.match(customerInvoice, /searchParams: Promise<\{ access\?: string \}>/);
  assert.match(customerInvoice, /accessToken=\{tokenOwnsOrder \? query\.access : undefined\}/);
  assert.match(customerInvoicePdf, /searchParams\.get\("access"\)/);
});

test("guest customers can resend their secure order link from the original browser session", () => {
  assert.match(customerOrderActions, /export async function resendGuestOrderAccessEmail/);
  assert.match(customerOrderActions, /auth\.user\.is_anonymous/);
  assert.match(customerOrderActions, /notification_outbox/);
  assert.match(customerOrderActions, /secure_order_link_resend/);
  assert.match(customerOrder, /Email me a secure order link/);
  assert.match(customerOrder, /resendGuestOrderAccessEmail/);
});

test("admins can resend a missed order notification to the explicit support inbox", () => {
  assert.match(adminOrderActions, /export async function resendAdminOrderNotification/);
  assert.match(adminOrderActions, /requireAdminPermission\("orders\.manage"\)/);
  assert.match(adminOrderActions, /SUPPORT_INBOX_EMAIL/);
  assert.match(adminOrderActions, /event_type: "admin_new_order"/);
  assert.match(adminOrderActions, /recipient_type: "admin"/);
  assert.match(adminOrderActions, /dispatchNotificationOutbox/);
  assert.match(adminOrder, /Resend order alert to Naffeez inbox/);
  assert.match(adminOrder, /notification === "sent"/);
  assert.match(notificationDispatch, /SUPPORT_INBOX_EMAIL.*NAFFEEZ_SUPER_ADMIN_EMAIL/);
});

test("admin and customer dashboards have reciprocal navigation and a live new-order count", () => {
  assert.match(customerAccount, /current_admin_membership/);
  assert.match(customerAccount, /Admin panel/);
  assert.match(adminShell, /Customer account/);
  assert.match(adminShell, /admin-nav__count/);
  assert.match(adminLayout, /status", "new"/);
  assert.match(adminLayout, /newOrderCount/);
});

test("admin form submissions preserve scroll position until a save result is rendered", () => {
  assert.match(adminShell, /naffeez-admin-scroll-position/);
  assert.match(adminShell, /window\.scrollY/);
  assert.match(adminShell, /window\.scrollTo/);
  assert.match(adminShell, /MutationObserver/);
  assert.match(adminShell, /auth-message--success/);
});

test("reusable size charts are listed by title, TOPS/BOTTOMS category and product subcategory", () => {
  assert.match(sizeChartLibrary, /Saved size charts/);
  assert.match(sizeChartLibrary, /Chart title/);
  assert.match(sizeChartLibrary, /Subcategory/);
  assert.match(sizeChartLibrary, /<details className="admin-size-chart-menu">/);
  assert.match(sizeChartLibrary, /Edit chart/);
  assert.match(sizeChartLibrary, /Remove chart/);
  assert.match(sizeChartLibrary, /custom_category_slug/);
  assert.match(sizeChartLibrary, /AdminSizeChartTable/);
  assert.match(sizeChartLibrary, /window\.confirm/);
  assert.match(sizeChartActions, /category_slug: category\.slug/);
  assert.match(sizeChartActions, /group: parent\.slug/);
  assert.match(sizeChartActions, /export async function deleteCustomSizeGuide/);
  assert.match(sizeChartActions, /assignedCount/);
  assert.match(storeSettings, /AdminSizeChartLibrary/);
  assert.match(storeSettings, /AdminSizeChartTable/);
  assert.match(createProductPage, /guide\.groupLabel/);
  assert.match(createProductPage, /guide\.categoryName/);
  assert.match(createProductPage, /guide\.title/);
  assert.match(editProductPage, /groupLabel/);
});

test("sample invoice and parcel-label template routes are retired", () => {
  assert.match(invoicePreviewPage, /redirect\("\/admin\/orders"\)/);
  assert.match(invoicePreviewPdf, /status: 410/);
  assert.match(parcelPreviewPage, /redirect\("\/admin\/orders"\)/);
  assert.match(parcelPreviewPdf, /status: 410/);
  assert.doesNotMatch(adminShell, /Invoice template preview|Parcel label preview/);
});

test("unpublished AI Style Studio placeholder is not shown in the public header", () => {
  assert.doesNotMatch(publicHeader, /AI STYLE STUDIO/);
});
