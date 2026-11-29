import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const migration = read("supabase/migrations/20261129173000_website_control_center.sql");
const contentQuery = read("src/lib/storefront/content.ts");
const storeSettingsPage = read("src/app/admin/(protected)/store-settings/page.tsx");
const storeSettingsActions = read("src/app/admin/(protected)/store-settings/actions.ts");
const productActions = read("src/app/admin/(protected)/products/actions.ts");
const productPage = read("src/app/admin/(protected)/products/page.tsx");
const productDetail = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const inventoryActions = read("src/app/admin/(protected)/inventory/actions.ts");
const inventoryPage = read("src/app/admin/(protected)/inventory/page.tsx");
const collectionsActions = read("src/app/admin/(protected)/collections/actions.ts");
const journalActions = read("src/app/admin/(protected)/journal/actions.ts");
const journalQueries = read("src/lib/journal/queries.ts");
const journalPage = read("src/app/journal/page.tsx");
const journalDetail = read("src/app/journal/[slug]/page.tsx");
const adminShell = read("src/components/admin-shell.tsx");
const css = read("src/app/globals.css");
const homepage = read("src/app/page.tsx");
const footer = read("src/components/store-footer.tsx");

test("Website Control Center migration creates RLS-protected published-only public content tables", () => {
  assert.match(migration, /create table public\.storefront_content/);
  assert.match(migration, /create table public\.journal_articles/);
  assert.match(migration, /alter table public\.storefront_content enable row level security/);
  assert.match(migration, /alter table public\.journal_articles enable row level security/);
  assert.match(migration, /using \(is_published = true\)/);
  assert.match(migration, /status = 'published' and published_at is not null and published_at <= now\(\)/);
  assert.match(migration, /revoke all on table public\.storefront_content, public\.journal_articles/);
  assert.match(migration, /grant select on table public\.storefront_content, public\.journal_articles\s+to anon, authenticated/);
  assert.match(migration, /grant select, insert, update, delete on table public\.storefront_content, public\.journal_articles\s+to service_role/);
});

test("private owner settings are read/written only for an active Super Admin", () => {
  assert.match(migration, /function public\.admin_get_private_store_settings/);
  assert.match(migration, /function public\.admin_upsert_private_store_setting/);
  assert.match(migration, /membership\.role = 'super_admin'/);
  assert.match(migration, /p_key not in \('store_profile', 'delivery_policies', 'payment_instructions'\)/);
  assert.match(migration, /revoke all on function public\.admin_get_private_store_settings\(uuid\)\s+from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.admin_get_private_store_settings\(uuid\)\s+to service_role/);
  assert.match(storeSettingsActions, /requireAdminPermission\("store_settings\.manage"\)/);
  assert.match(storeSettingsPage, /role === "super_admin"/);
  assert.match(storeSettingsActions, /admin_upsert_private_store_setting/);
});

test("public storefront settings are loaded only when published and URLs are HTTPS", () => {
  assert.match(contentQuery, /\.eq\("is_published", true\)/);
  assert.match(contentQuery, /parsed\.protocol === "https:"/);
  assert.match(storeSettingsActions, /requireAdminPermission\("storefront\.manage"\)/);
  assert.match(storeSettingsActions, /saveAnnouncement/);
  assert.match(storeSettingsActions, /saveHomepageCampaign/);
  assert.match(storeSettingsActions, /saveSocialLinks/);
  assert.match(storeSettingsActions, /saveHomepageSections/);
  assert.match(homepage, /getPublishedStorefrontContent\("homepage_campaign"/);
  assert.match(homepage, /getPublishedStorefrontContent\("homepage_sections"/);
  assert.match(footer, /getPublishedStorefrontContent\("social_links"/);
  assert.match(footer, /Object\.hasOwn\(SOCIAL_META, platform\)/);
});

test("catalog write actions use explicit permissions, validate product fields and media uploads", () => {
  assert.match(productActions, /requireAdminPermission\("products\.manage"\)/);
  assert.match(productActions, /z\.coerce\.number\(\)\.finite\(\)\.min\(0\)/);
  assert.match(productActions, /published_at: parsed\.data\.status === "published"/);
  assert.match(productActions, /image\/jpeg/);
  assert.match(productActions, /file\.size > 8 \* 1024 \* 1024/);
  assert.match(productActions, /randomUUID\(\)/);
  assert.match(productActions, /recordAdminAudit/);
  assert.ok(productActions.includes('from("inventory_movements")'));
  assert.match(productPage, /Create product/);
  assert.match(productDetail, /createProductVariant/);
  assert.match(productDetail, /uploadProductMedia/);
});

test("inventory adjustments use a transactional RPC and cannot reduce stock below reserved quantity", () => {
  assert.match(migration, /function public\.admin_set_variant_inventory/);
  assert.match(migration, /for update/);
  assert.match(migration, /p_quantity_on_hand < v_before\.quantity_reserved/);
  assert.match(migration, /insert into public\.inventory_movements/);
  assert.match(migration, /insert into private\.audit_events/);
  assert.match(migration, /grant execute on function public\.admin_set_variant_inventory\(uuid, uuid, integer, integer, text\)\s+to service_role/);
  assert.match(inventoryActions, /requireAdminPermission\("inventory\.manage"\)/);
  assert.match(inventoryActions, /admin_set_variant_inventory/);
  assert.match(inventoryPage, /New on-hand quantity/);
  assert.match(inventoryPage, /Low stock/);
});

test("collection actions and Journal CMS are protected and audited", () => {
  assert.match(collectionsActions, /requireAdminPermission\("collections\.manage"\)/);
  assert.match(collectionsActions, /recordAdminAudit/);
  assert.match(journalActions, /requireAdminPermission\("journal\.manage"\)/);
  assert.match(journalActions, /file\.size > 8 \* 1024 \* 1024/);
  assert.match(journalActions, /recordAdminAudit/);
  assert.match(journalActions, /status: parsed\.data\.status/);
});

test("only published Journal articles are public, with content rendered as React text", () => {
  assert.match(journalQueries, /\.eq\("status", "published"\)/);
  assert.match(journalQueries, /published_at/);
  assert.match(journalPage, /getPublishedJournalArticles/);
  assert.match(journalDetail, /getPublishedJournalArticle/);
  assert.match(journalDetail, /renderArticleBody/);
  assert.doesNotMatch(journalDetail, /dangerouslySetInnerHTML/);
  assert.match(homepage, /getPublishedJournalArticles\(3\)/);
});

test("admin navigation exposes Phase 4.2B modules with role-aware menu items", () => {
  assert.match(adminShell, /usePathname/);
  assert.match(adminShell, /Products/);
  assert.match(adminShell, /Inventory/);
  assert.match(adminShell, /Collections/);
  assert.match(adminShell, /Journal & Pages/);
  assert.match(adminShell, /Store Settings/);
  assert.match(adminShell, /CONTENT_ROLES/);
  assert.match(adminShell, /INVENTORY_ROLES/);
});

test("new admin and Journal screens have responsive themed styles", () => {
  assert.match(css, /\.admin-settings-panel/);
  assert.match(css, /\.admin-form-grid/);
  assert.match(css, /\.admin-table-wrap/);
  assert.match(css, /\.admin-inventory-card/);
  assert.match(css, /\.journal-articles-grid/);
  assert.match(css, /\.journal-article-page__body/);
  assert.match(css, /@media \(max-width: 680px\)/);
});
