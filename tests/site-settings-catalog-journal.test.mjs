import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const shell = read("src/components/admin-shell.tsx");
const categoryFields = read("src/components/admin-product-category-fields.tsx");
const productAction = read("src/app/admin/(protected)/products/actions.ts");
const productsPage = read("src/app/admin/(protected)/products/page.tsx");
const shopQuery = read("src/lib/catalog/queries.ts");
const shopPage = read("src/app/shop/page.tsx");
const storeNavigation = read("src/lib/storefront/navigation.ts");
const storeHeader = read("src/components/store-header.tsx");
const rootLayout = read("src/app/layout.tsx");
const storeActions = read("src/app/admin/(protected)/store-settings/actions.ts");
const storeSettingsPage = read("src/app/admin/(protected)/store-settings/page.tsx");
const sizeChartTable = read("src/components/admin-size-chart-table.tsx");
const categoryMigration = read("supabase/migrations/20261204055539_fixed_tops_bottoms_category_tree.sql");
const journalMigration = read("supabase/migrations/20261204055641_staging_naffeez_journal_editorial_articles.sql");
const navigationMigration = read("supabase/migrations/20261214060400_allow_store_navigation_content_key.sql");
const homePage = read("src/app/page.tsx");
const footer = read("src/components/store-footer.tsx");
const css = read("src/app/globals.css");

test("admin Site Settings exposes homepage, navbar, size guides, identity, delivery and payment pages", () => {
  assert.match(shell, /label: "Site Settings"/);
  assert.match(shell, /Homepage Settings/);
  assert.match(shell, /Store Navigation/);
  assert.match(shell, /Category Size Guides/);
  assert.match(shell, /Store Identity & Contact/);
  assert.match(shell, /Delivery & Policies/);
  assert.match(shell, /COD, Bank & Easypaisa/);
  assert.match(shell, /hrefPath = item\.href\.split\("#"\)\[0\]/);
  assert.match(storeSettingsPage, /id="homepage-settings"/);
  assert.match(storeSettingsPage, /id="category-size-guides"/);
  assert.match(storeSettingsPage, /id="store-identity-contact"/);
  assert.match(storeSettingsPage, /id="delivery-policies"/);
  assert.match(storeSettingsPage, /id="payment-instructions"/);
});

test("catalogue has exactly two fixed root categories and retains current children", () => {
  assert.match(categoryMigration, /slug = 'tops'/);
  assert.match(categoryMigration, /slug = 'bottoms'/);
  assert.match(categoryMigration, /'TOPS', 'tops'/);
  assert.match(categoryMigration, /'BOTTOMS', 'bottoms'/);
  assert.match(categoryMigration, /slug = 'casual-shirts'/);
  assert.match(categoryMigration, /slug = 'dress-shirts'/);
  assert.match(categoryMigration, /slug = 'hoodies'/);
  assert.match(categoryMigration, /slug = 'seasonal-trousers'/);
  assert.match(categoryMigration, /slug = 'winter-trousers'/);
  assert.match(categoryFields, /Choose TOPS or BOTTOMS/);
  assert.match(categoryFields, /Choose a sub-category/);
  assert.match(categoryFields, /parentId/);
  assert.match(productAction, /isAllowedCatalogueSubcategory/);
  assert.match(productAction, /\["tops", "bottoms"\]/);
  assert.match(productAction, /parent_id: parsed\.data\.parentId/);
  assert.match(productAction, /if \(!before \|\| !before\.parent_id\)/);
});

test("admins can manage the visibility of sub-categories while roots remain fixed", () => {
  assert.match(productsPage, /Two fixed categories/);
  assert.match(productsPage, /Add sub-category/);
  assert.match(productsPage, /Enable|Disable/);
  assert.match(productsPage, /Fixed category · cannot be hidden/);
  assert.match(productAction, /export async function setCategoryActive/);
  assert.match(productAction, /category-root/);
});

test("customer Shop category navigation follows the two-level catalogue", () => {
  assert.match(shopQuery, /\.eq\("parent_id", category\.id\)/);
  assert.match(shopQuery, /query\.in\("category_id", categoryIds\)/);
  assert.match(shopPage, /rootCategories/);
  assert.match(shopPage, /childCategories/);
});

test("store navbar is configurable and saved settings render on desktop and mobile", () => {
  assert.match(storeNavigation, /DEFAULT_STORE_NAVIGATION/);
  assert.match(storeNavigation, /normalizeStoreNavigation/);
  assert.match(storeNavigation, /href\.startsWith\("\/"\)/);
  assert.match(storeActions, /saveStoreNavigation/);
  assert.match(storeActions, /"store_navigation"/);
  assert.match(storeSettingsPage, /AdminStoreNavigationManager/);
  assert.match(storeHeader, /visibleNavigation\.map/);
  assert.match(rootLayout, /getPublishedStorefrontContent\("store_navigation"/);
  assert.match(rootLayout, /navigationItems=\{navigationItems\}/);
});

test("store identity, delivery policy and payment forms remain owner-only", () => {
  assert.match(storeSettingsPage, /savePrivateStoreProfile/);
  assert.match(storeSettingsPage, /savePrivateDeliveryPolicies/);
  assert.match(storeSettingsPage, /savePrivatePaymentInstructions/);
  assert.match(storeSettingsPage, /isSuperAdmin \? <>/);
  assert.match(storeActions, /admin_upsert_private_store_setting_for_environment/);
});

test("category size charts preserve the existing chart editor and support new named reusable charts", () => {
  assert.match(sizeChartTable, /addColumn/);
  assert.match(sizeChartTable, /addSizeRow/);
  assert.match(sizeChartTable, /templateHeaders/);
  assert.match(storeSettingsPage, /REUSABLE CHART LIBRARY/);
  assert.match(storeSettingsPage, /Create a reusable chart/);
  assert.match(storeSettingsPage, /Save reusable chart/);
  assert.match(storeActions, /export async function saveCustomSizeGuide/);
  assert.match(storeActions, /custom: true/);
  assert.match(storeActions, /previousGuides/);
  assert.match(productsPage, /enabledSizeGuides/);
  assert.match(productAction, /hasEnabledSizeGuide/);
  assert.match(storeActions, /\.not\("parent_id", "is", null\)/);
});

test("Journal migration seeds five detailed, published, Staging-only editorial posts", () => {
  assert.match(journalMigration, /deployment_environment = 'staging'/);
  assert.match(journalMigration, /'Naffeez Editorial', 'published'/);
  assert.match(journalMigration, /where not exists/);
  for (const slug of [
    "build-a-versatile-everyday-wardrobe",
    "the-shirt-fit-checklist",
    "how-to-choose-trousers-fit-rise-length",
    "a-practical-guide-to-layering",
    "a-simple-guide-to-caring-for-clothes"
  ]) assert.ok(journalMigration.includes(slug), "missing article " + slug);
  assert.match(journalMigration, /## Start with the days you actually dress for/);
  assert.match(journalMigration, /## 1\. Shoulder placement/);
  assert.match(journalMigration, /## Understand the rise/);
  assert.match(journalMigration, /## Add the middle layer/);
  assert.match(journalMigration, /## Read the care label/);
});


test("store navigation is allowed by the storefront content key constraint", () => {
  assert.match(navigationMigration, /drop constraint if exists storefront_content_key_check/i);
  assert.match(navigationMigration, /'store_navigation'/);
  assert.match(navigationMigration, /add constraint storefront_content_key_check/i);
});

test("homepage highlights ticker follows the About/community video section", () => {
  const community = homePage.indexOf("homeBlocks.community.enabled");
  const ticker = homePage.indexOf("homeBlocks.ticker.enabled");
  const perks = homePage.indexOf("homeBlocks.perksIntro.enabled");
  assert.ok(community >= 0 && ticker > community && perks > ticker);
});

test("social icons have no misplaced hover caption and support links have a five-pixel gap", () => {
  assert.doesNotMatch(footer, /title=\\{social\\.label\\}/);
  assert.doesNotMatch(footer, /<span>\\{social\\.label\\}<\\/span>/);
  assert.match(css, /\\.footer-support-link:not\\(\\.footer-support-link--whatsapp\\) \\{ margin-top: 5px; \\}/);
  assert.match(css, /\\.footer-social-card__link > span \\{ display: none !important; \\}/);
});
