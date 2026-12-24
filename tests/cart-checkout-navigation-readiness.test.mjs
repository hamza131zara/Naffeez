import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCheckoutReadiness } from "../src/lib/checkout/readiness.ts";
import { normalizeStoreNavigationConfig } from "../src/lib/storefront/navigation.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const cart = read("src/components/cart-view.tsx");
const checkoutPage = read("src/app/checkout/page.tsx");
const checkoutSettingsPage = read("src/app/admin/(protected)/checkout-settings/page.tsx");
const checkoutSettingsActions = read("src/app/admin/(protected)/checkout-settings/actions.ts");
const header = read("src/components/store-header.tsx");
const layout = read("src/app/layout.tsx");
const manager = read("src/components/admin-store-navigation-manager.tsx");
const storeSettings = read("src/components/admin-store-settings-page.tsx");
const storeActions = read("src/app/admin/(protected)/store-settings/actions.ts");

test("cart summary shows the merchandise estimate once and removes the obsolete sign-in requirement", () => {
  assert.equal((cart.match(/Merchandise estimate/g) || []).length, 1);
  assert.doesNotMatch(cart, /Catalogue estimate/);
  assert.match(cart, /Delivery<\/span><span>Calculated after address verification/);
  assert.match(cart, /Final total<\/span><strong>Verified at checkout/);
  assert.doesNotMatch(cart, /Sign in is required at checkout/);
  assert.match(cart, /Guest checkout is available/);
});

test("cart storage failures are visible and prevent checkout from losing the bag silently", () => {
  assert.match(cart, /window\.localStorage\.setItem/);
  assert.match(cart, /catch \{/);
  assert.match(cart, /Your browser is blocking bag storage/);
  assert.match(cart, /Checkout is paused until the bag can be saved/);
  assert.match(cart, /role="alert"/);
});

test("checkout switch and real delivery/payment readiness are checked before any guest session bootstrap", () => {
  const settingsQuery = checkoutPage.indexOf("from(\"checkout_settings\")");
  const readinessCheck = checkoutPage.indexOf("if (settings?.checkout_enabled !== true || !readiness.ready)");
  const guestBootstrap = checkoutPage.indexOf("<CheckoutGuestSessionBootstrap />");
  assert.ok(settingsQuery >= 0, "environment checkout switch must be queried");
  assert.ok(checkoutPage.includes("getCheckoutReadiness(zones || [], configuredMethods || [])"));
  assert.ok(readinessCheck > settingsQuery, "readiness must be checked after settings are loaded");
  assert.ok(guestBootstrap > readinessCheck, "guest bootstrap must follow both availability checks");
  assert.match(checkoutPage, /no guest account was created/);
  assert.match(checkoutPage, /readiness\.warnings\.map/);
});

test("AI Style Studio visibility defaults to current visible behavior for old saved records", () => {
  assert.equal(normalizeStoreNavigationConfig({ items: [] }).aiStyleStudioEnabled, true);
  assert.equal(normalizeStoreNavigationConfig({ items: [], ai_style_studio_enabled: false }).aiStyleStudioEnabled, false);
  assert.equal(normalizeStoreNavigationConfig({ items: [], ai_style_studio_enabled: true }).aiStyleStudioEnabled, true);
});

test("admin can save AI Style Studio visibility and storefront uses it for desktop and mobile", () => {
  assert.match(manager, /Show AI Style Studio in the customer navbar/);
  assert.match(manager, /name="ai_style_studio_enabled"/);
  assert.match(storeSettings, /initialAiStyleStudioEnabled=\{navigationConfig\.aiStyleStudioEnabled\}/);
  assert.match(storeActions, /ai_style_studio_enabled: aiStyleStudioEnabled\.data === "true"/);
  assert.match(layout, /aiStyleStudioEnabled=\{navigationConfig\.aiStyleStudioEnabled\}/);
  assert.equal((header.match(/aiStyleStudioEnabled && <span className="nav-coming-soon"/g) || []).length, 2);
});

test("checkout readiness accepts configured zones and rejects missing fee or unsupported payment routes", () => {
  const easypaisa = [{ method_code: "easypaisa", is_active: true }];
  const ready = getCheckoutReadiness([{
    id: "lahore",
    zone_name: "Lahore",
    is_active: true,
    shipping_fee_minor: 0,
    free_shipping_min_minor: null,
    cod_enabled: false,
    prepaid_enabled: true
  }], easypaisa);
  assert.equal(ready.ready, true);
  assert.equal(ready.activeZoneCount, 1);
  const noFee = getCheckoutReadiness([{
    id: "pakistan",
    zone_name: "All Pakistan",
    is_active: true,
    shipping_fee_minor: null,
    free_shipping_min_minor: 500001,
    cod_enabled: false,
    prepaid_enabled: true
  }], easypaisa);
  assert.equal(noFee.ready, false);
  assert.ok(noFee.warnings.some((warning) => warning.includes("delivery fee")));
  const noPayment = getCheckoutReadiness([{
    id: "lahore",
    zone_name: "Lahore",
    is_active: true,
    shipping_fee_minor: 0,
    free_shipping_min_minor: null,
    cod_enabled: true,
    prepaid_enabled: false
  }], easypaisa);
  assert.equal(noPayment.ready, false);
  assert.ok(noPayment.warnings.some((warning) => warning.includes("payment method")));
});

test("admin UI shows readiness blockers and the server action enforces the same validation", () => {
  assert.match(checkoutSettingsPage, /Checkout readiness blockers/);
  assert.match(checkoutSettingsPage, /getCheckoutReadiness\(zones, methods\)/);
  assert.match(checkoutSettingsActions, /getCheckoutReadiness\(zones \|\| \[\], methods \|\| \[\]\)/);
  assert.match(checkoutSettingsActions, /if \(!readiness\.ready\) redirect\("\/admin\/checkout-settings\?error=coverage"\)/);
});
