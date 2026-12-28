import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const migration = read("supabase/migrations/20261129173756_website_control_center.sql");
const isolationMigration = read("supabase/migrations/20261129180237_staging_environment_isolation.sql");
const experienceMigration = read("supabase/migrations/20261130025210_product_compare_price_homepage_experience.sql");
const contentQuery = read("src/lib/storefront/content.ts");
const pageQuery = read("src/lib/storefront/pages.ts");
const deployment = read("src/lib/deployment/environment.ts");
const storePageRenderer = read("src/components/store-page-renderer.tsx");
const storeSettingsPage = read("src/components/admin-store-settings-page.tsx");
const storeSettingsActions = read("src/app/admin/(protected)/store-settings/actions.ts");
const productActions = read("src/app/admin/(protected)/products/actions.ts");
const mediaImporter = read("src/lib/media/import.ts");
const productPage = read("src/app/admin/(protected)/products/all/page.tsx")
  + read("src/app/admin/(protected)/products/new/page.tsx")
  + read("src/app/admin/(protected)/products/categories/page.tsx");
const productDetail = read("src/app/admin/(protected)/products/[productId]/page.tsx");
const inventoryActions = read("src/app/admin/(protected)/inventory/actions.ts");
const inventoryPage = read("src/app/admin/(protected)/inventory/page.tsx");
const collectionsActions = read("src/app/admin/(protected)/collections/actions.ts");
const journalActions = read("src/app/admin/(protected)/journal/actions.ts");
const journalQueries = read("src/lib/journal/queries.ts");
const journalPage = read("src/app/journal/page.tsx");
const journalDetail = read("src/app/journal/[slug]/page.tsx");
const storePagesActions = read("src/app/admin/(protected)/journal/pages-actions.ts");
const storePagesEditor = read("src/app/admin/(protected)/journal/pages/[pageId]/page.tsx");
const adminJournalPage = read("src/app/admin/(protected)/journal/page.tsx");
const permissions = read("src/lib/supabase/permissions.ts");
const adminShell = read("src/components/admin-shell.tsx");
const databaseTypes = read("src/lib/supabase/database.types.ts");
const nextConfig = read("next.config.ts");
const css = read("src/app/globals.css");
const homepage = read("src/app/page.tsx");
const footer = read("src/components/store-footer.tsx");

test("Website Control Center schema exposes published-only public content and Journal", () => {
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

test("private settings RPCs require an active Super Admin and are server-role only", () => {
  assert.match(migration, /function public\.admin_get_private_store_settings/);
  assert.match(migration, /function public\.admin_upsert_private_store_setting/);
  assert.match(migration, /membership\.role = 'super_admin'/);
  assert.match(migration, /p_key not in \('store_profile', 'delivery_policies', 'payment_instructions'\)/);
  assert.match(storeSettingsActions, /requireAdminPermission\("store_settings\.manage"\)/);
  assert.match(storeSettingsPage, /role === "super_admin"/);
  assert.match(storeSettingsActions, /admin_upsert_private_store_setting_for_environment/);
  assert.match(storeSettingsPage, /admin_get_private_store_settings_for_environment/);
});

test("public storefront settings load only published content and validate HTTPS destinations", () => {
  assert.match(contentQuery, /\.eq\("is_published", true\)/);
  assert.match(contentQuery, /\.eq\("deployment_environment", environment\)/);
  assert.match(contentQuery, /parsed\.protocol !== "https:"/);
  assert.match(contentQuery, /stockMediaDomains/);
  assert.match(contentQuery, /isStockMedia/);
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

test("Staging and Production have distinct data keys and environment-aware private settings", () => {
  for (const table of ["categories", "products", "product_variants", "collections", "collection_products", "storefront_content", "journal_articles"]) {
    assert.match(isolationMigration, new RegExp("alter table public\\." + table + "\\s+add column deployment_environment"));
  }
  assert.match(isolationMigration, /alter table private\.store_settings\s+add column deployment_environment/);
  assert.match(isolationMigration, /primary key \(key, deployment_environment\)/);
  assert.match(isolationMigration, /function public\.admin_get_private_store_settings_for_environment/);
  assert.match(isolationMigration, /function public\.admin_upsert_private_store_setting_for_environment/);
  assert.match(isolationMigration, /function public\.admin_set_variant_inventory_for_environment/);
  assert.match(isolationMigration, /revoke execute on function public\.admin_set_variant_inventory\(/);
  assert.match(deployment, /NAFFEEZ_DEPLOYMENT_ENV/);
  assert.match(deployment, /x-forwarded-host/);
  assert.match(deployment, /host\.includes\("staging"\)/);
  assert.match(databaseTypes, /deployment_environment: string/);
});

test("product create/edit/variant/media mutations are permission-gated and environment-scoped", () => {
  assert.match(productActions, /requireAdminPermission\("products\.manage"\)/);
  assert.match(productActions, /z\.coerce\.number\(\)\.finite\(\)\.min\(0\)/);
  assert.match(productActions, /deployment_environment: environment/);
  assert.match(productActions, /category-environment/);
  assert.match(productActions, /bytes\.length > limit/);
  assert.match(productActions, /MEDIA_IMAGE_LIMIT_BYTES/);
  assert.match(productActions, /MEDIA_VIDEO_LIMIT_BYTES/);
  assert.match(mediaImporter, /detectMediaFile/);
  assert.match(productActions, /randomUUID\(\)/);
  assert.match(productActions, /recordAdminAudit/);
  assert.ok(productActions.includes('from("inventory_movements")'));
  assert.match(productPage, /Create product/);
  assert.match(productPage, /getDeploymentEnvironment/);
  assert.match(productDetail, /getDeploymentEnvironment/);
  assert.match(productDetail, /AdminProductSizeMatrix/);
  assert.match(productActions, /createProductSizeMatrix/);
  assert.match(productActions, /admin_create_product_size_matrix/);
  assert.match(productDetail, /uploadProductMedia/);
});

test("inventory adjustment is an environment-scoped transaction and respects reservations", () => {
  assert.match(isolationMigration, /function public\.admin_set_variant_inventory_for_environment/);
  assert.match(isolationMigration, /for update/);
  assert.match(isolationMigration, /p_quantity_on_hand < v_before\.quantity_reserved/);
  assert.match(isolationMigration, /insert into public\.inventory_movements/);
  assert.match(isolationMigration, /insert into private\.audit_events/);
  assert.match(isolationMigration, /variant\.deployment_environment/);
  assert.match(inventoryActions, /requireAdminPermission\("inventory\.manage"\)/);
  assert.match(inventoryActions, /admin_set_variant_inventory_for_environment/);
  assert.match(inventoryActions, /p_environment: environment/);
  assert.match(inventoryPage, /New on-hand quantity/);
  assert.match(inventoryPage, /Low stock/);
});

test("collections and Journal mutations are permission-gated and environment-scoped", () => {
  assert.match(collectionsActions, /requireAdminPermission\("collections\.manage"\)/);
  assert.match(collectionsActions, /deployment_environment: environment/);
  assert.match(collectionsActions, /recordAdminAudit/);
  assert.match(journalActions, /requireAdminPermission\("journal\.manage"\)/);
  assert.match(journalActions, /deployment_environment: environment/);
  assert.match(productActions, /bytes\.length > limit/);
  assert.match(productActions, /MEDIA_IMAGE_LIMIT_BYTES/);
  assert.match(productActions, /MEDIA_VIDEO_LIMIT_BYTES/);
  assert.match(mediaImporter, /detectMediaFile/);
  assert.match(journalActions, /recordAdminAudit/);
  assert.match(journalQueries, /\.eq\("deployment_environment", environment\)/);
});

test("Store Pages CMS edits the six existing routes and public routes show only published environment content", () => {
  assert.match(isolationMigration, /create table public\.store_pages/);
  assert.match(isolationMigration, /alter table public\.store_pages enable row level security/);
  assert.match(isolationMigration, /status = 'published' and published_at is not null and published_at <= now\(\)/);
  assert.match(pageQuery, /\.eq\("deployment_environment", environment\)/);
  assert.match(pageQuery, /\.eq\("status", "published"\)/);
  assert.match(storePagesActions, /requireAdminPermission\("pages\.manage"\)/);
  assert.match(storePagesActions, /deployment_environment: environment/);
  assert.match(storePagesActions, /recordAdminAudit/);
  assert.match(storePagesEditor, /updateStorePage/);
  assert.match(adminJournalPage, /createStorePage/);
  assert.match(adminJournalPage, /Manage website pages/);
  assert.match(storePageRenderer, /renderMarkdown/);
  assert.doesNotMatch(storePageRenderer, /dangerouslySetInnerHTML/);
  for (const path of ["about", "shipping-returns", "faqs", "size-guide", "privacy", "terms"]) {
    const source = read("src/app/" + path + "/page.tsx");
    assert.match(source, /getPublishedStorePage/);
    assert.match(source, /StorePageRenderer/);
  }
});

test("published Journal pages render content without injecting HTML", () => {
  assert.match(journalQueries, /\.eq\("status", "published"\)/);
  assert.match(journalQueries, /published_at/);
  assert.match(journalPage, /getPublishedJournalArticles/);
  assert.match(journalDetail, /getPublishedJournalArticle/);
  assert.match(journalDetail, /renderArticleBody/);
  assert.doesNotMatch(journalDetail, /dangerouslySetInnerHTML/);
  assert.match(homepage, /getPublishedJournalArticles\(3\)/);
});

test("admin navigation includes Phase 4.2B sections and content permissions", () => {
  assert.match(adminShell, /usePathname/);
  for (const label of ["Products", "Inventory", "Collections", "Journal & Pages", "Site Settings", "Store Navigation", "Category Size Guides"]) {
    assert.ok(adminShell.includes(label), "Missing admin nav label: " + label);
  }
  assert.match(permissions, /"pages\.manage"/);
  assert.match(permissions, /content_manager: \[/);
});

test("admin media upload size is configured and CMS screens are responsive", () => {
  assert.match(nextConfig, /bodySizeLimit: "50mb"/);
  assert.match(nextConfig, /pathname: "\/storage\/v1\/object\/\*\*"/);
  assert.match(css, /\.admin-settings-panel/);
  assert.match(css, /\.admin-form-grid/);
  assert.match(css, /\.admin-table-wrap/);
  assert.match(css, /\.admin-inventory-card/);
  assert.match(css, /\.journal-articles-grid/);
  assert.match(css, /\.journal-article-page__body/);
  assert.match(css, /\.store-page__body/);
  assert.match(css, /@media \(max-width: 680px\)/);
});

test("homepage hero supports expandable campaigns, visibility controls and full-screen centered media", () => {
  const carousel = read("src/components/hero-campaign-carousel.tsx");
  const manager = read("src/components/admin-hero-campaign-manager.tsx");
  const productCard = read("src/components/product-card.tsx");
  const productCarousel = read("src/components/product-carousel.tsx");
  assert.ok(storeSettingsPage.includes("Expandable hero campaign manager"));
  assert.ok(storeSettingsPage.includes("AdminHeroCampaignManager"));
  assert.ok(storeSettingsActions.includes("z.array(campaignSlideSchema).min(1).max(12)"));
  assert.ok(storeSettingsActions.includes("slide_ids"));
  assert.ok(!storeSettingsActions.includes("campaign-none-enabled"), "all campaigns may be saved disabled");
  assert.ok(manager.includes("Temporarily hide this campaign"));
  assert.ok(manager.includes("Its text, buttons and media remain saved"));
  assert.ok(manager.includes('aria-label={"Delete campaign " + (index + 1)}'));
  assert.ok(manager.includes('onChange={(enabled) => setSlides'));
  assert.ok(storeSettingsPage.includes("Uncheck “Publish the enabled campaign slides”"));
  assert.ok(storeSettingsPage.includes("when all are disabled, the homepage uses the default hero fallback"));
  assert.ok(manager.includes("+ Add campaign"));
  assert.ok(manager.includes("current.length >= 12"));
  for (const flag of ["show_eyebrow", "show_headline", "show_subheading", "show_primary_cta", "show_secondary_cta", "show_media_note"]) {
    assert.ok(manager.includes(flag), "manager exposes " + flag);
  }
  assert.ok(storeSettingsActions.includes("optionalDirectVideoUrl"));
  assert.ok(homepage.includes("rawCampaignSlides.slice(0, 12)"));
  assert.ok(homepage.includes("safePublicVideoUrl(slide.hero_video_url)"));
  for (const flag of ["showEyebrow", "showHeadline", "showSubheading", "showPrimaryCta", "showSecondaryCta", "showMediaNote"]) {
    assert.ok(carousel.includes(flag), "carousel reads " + flag);
  }
  assert.ok(carousel.includes("onEnded={advanceToNext}"));
  assert.ok(carousel.includes("Choose a campaign"));
  assert.ok(!carousel.includes("campaign-carousel__count"));
  assert.ok(carousel.includes("textHighlights"));
  assert.ok(carousel.includes("letterSpacing"));
  assert.ok(manager.includes("letter_spacing_headline"));
  assert.ok(manager.includes("letter_spacing_media_note"));
  assert.ok(manager.includes("text_highlights"));
  assert.ok(manager.includes("hero_overlay_opacity"));
  assert.ok(!carousel.includes("Previous campaign"));
  assert.ok(!carousel.includes("Next campaign"));
  assert.ok(!carousel.includes("Pause campaign carousel"));
  assert.ok(!carousel.includes("Play campaign carousel"));
  assert.ok(css.includes("height: 100vh;"));
  assert.ok(css.includes("align-items: center;"));
  assert.ok(css.includes("justify-content: center;"));
  assert.ok(css.includes("object-fit: cover;"));
  assert.ok(css.includes("product-carousel__track"));
  assert.ok(css.includes("bottom: 20px"));
  assert.ok(css.includes("quick-view__image-control"));
  assert.ok(productCard.includes("quickViewIndex"));
  assert.ok(productCard.includes("createPortal"));
  assert.ok(productCard.includes("document.body"));
  assert.ok(productCard.includes("compareAtPrice"));
  assert.ok(productCarousel.includes("Previous products"));
  assert.ok(productCarousel.includes("Next products"));
  assert.ok(productCarousel.includes("handleTouchEnd"));
  assert.ok(read("src/components/product-gallery.tsx").includes("product-lightbox__filmstrip"));
  assert.ok(read("src/components/category-size-guide-drawer.tsx").includes("size-guide-units"));
  assert.ok(read("src/components/product-studio.tsx").includes("product-detail-accordion"));
  assert.ok(productActions.includes("compareAtPrice"));
  assert.ok(productPage.includes("compare_at_price_minor"));
  assert.ok(!productCard.includes('aria-label="Toggle wishlist"'));
  assert.ok(homepage.includes("category-tile__image"));
  assert.ok(homepage.includes("ProductCarousel"));
  assert.ok(homepage.includes("homepage_experience"));
  assert.match(experienceMigration, /compare_at_price_minor bigint/);
  assert.match(experienceMigration, /homepage_experience/);
  assert.ok(homepage.includes("homepage-community"));
  assert.ok(homepage.includes("homepage-perks"));
  assert.ok(homepage.includes("homepage-spotlight"));
  assert.ok(homepage.includes("homepage-editorial-strip"));
  assert.ok(storeSettingsPage.includes("About Naffeez video and narration"));
  assert.ok(storeSettingsPage.includes("Category size guides"));
  assert.ok(storeSettingsPage.includes("saveCategorySizeGuides"));
  assert.ok(storeSettingsActions.includes("saveCategorySizeGuides"));
  assert.ok(storeSettingsActions.includes("category_size_guides"));
  assert.ok(read("src/components/category-size-guide-drawer.tsx").includes("size-guide-drawer"));
  assert.ok(read("src/components/product-recommendations.tsx").includes("getRelatedProducts"));
  assert.ok(read("src/components/product-recommendations.tsx").includes("categories: Category[]"));
  assert.ok(read("src/app/products/[slug]/page.tsx").includes("categories={categories}"));
});


test("homepage experience is section-editable with per-element visibility, spacing, alignment and backgrounds", () => {
  const homepageBlocks = read("src/lib/storefront/homepage-experience.ts");
  const editor = read("src/components/admin-homepage-experience-manager.tsx");
  const homeActions = read("src/app/admin/(protected)/store-settings/actions.ts");
  const homeSettings = read("src/components/admin-store-settings-page.tsx");
  for (const id of ["benefits", "categories", "selectedPieces", "community", "perksIntro", "voucherBanner", "giftFeature", "spotlights", "productStudio", "editorialLeft", "editorialRight", "journal"]) {
    assert.ok(homepageBlocks.includes('"'+id+'"'), "Homepage block missing: " + id);
  }
  for (const field of ["showEyebrow", "showTitle", "showBody", "showCta", "showMedia", "showFinePrint", "textAlign", "backgroundEnabled", "backgroundScope", "backgroundColor", "textColor", "marginTopPx", "marginBottomPx"]) {
    assert.ok(editor.includes(field), "Section editor is missing " + field);
    assert.ok(homepageBlocks.includes(field), "Homepage settings model is missing " + field);
  }
  assert.ok(editor.includes('type="color"'));
  assert.ok(editor.includes("homepage_blocks_json"));
  assert.ok(homeActions.includes("homepage_blocks_json"));
  assert.ok(homeActions.includes("HOMEPAGE_BLOCK_IDS"));
  assert.ok(homeSettings.includes("AdminHomepageExperienceManager"));
  assert.ok(homeSettings.includes("About Naffeez video and narration"));
  assert.ok(editor.includes('"selectedPieces"'));
  assert.ok(homepage.includes("showMedia={homeBlocks.selectedPieces.showMedia}"));
  assert.ok(read("src/components/product-carousel.tsx").includes("showMedia={showMedia}"));
  assert.ok(read("src/components/product-card.tsx").includes('showMedia && <div className="product-card__media"'));
});

test("voucher and gift sections match the full-width banner plus equal-column editorial feature layout", () => {
  assert.ok(homepage.includes("homepage-voucher-banner"));
  assert.ok(homepage.includes("homepage-gift-feature"));
  assert.ok(css.includes("min-height: 72vh"));
  assert.ok(css.includes("grid-template-columns: repeat(2, minmax(0, 1fr))"));
  assert.ok(css.includes("background: transparent; color: var(--text)"));
  assert.ok(css.includes("homepage-voucher-banner__cta"));
  assert.ok(css.includes("homepage-gift-feature__media"));
  assert.ok(css.includes("--section-space: clamp(32px"));
});

test("product-detail recommendations are category-scoped and adapt to the number of matching items", () => {
  const recommendations = read("src/components/product-recommendations.tsx");
  const featureCarousel = read("src/components/product-feature-carousel.tsx");
  const relevance = read("src/lib/catalog/recommendations.mjs");
  const settings = read("src/lib/storefront/product-detail-settings.ts");
  assert.ok(recommendations.includes("getRelatedProducts("));
  assert.ok(recommendations.includes("recommendations.length >= 4"));
  assert.ok(recommendations.includes("recommendations.length < 2"));
  assert.ok(recommendations.includes("product-recommendations__grid"));
  assert.ok(settings.includes('recommendationsScope: "subcategory"'));
  assert.ok(relevance.includes('scope === "subcategory"'));
  assert.ok(relevance.includes('scope === "main-category"'));
  assert.ok(relevance.includes("sameCategory"));
  assert.ok(relevance.includes("sameFamily"));
  assert.ok(relevance.includes("product.id !== currentProduct.id"));
  assert.ok(recommendations.includes("ProductFeatureCarousel"));
  assert.ok(recommendations.includes("naffeez-wishlist"));
  assert.ok(recommendations.includes("naffeez-recently-viewed"));
  assert.ok(featureCarousel.includes("setInterval"));
  assert.ok(featureCarousel.includes("}, 3000)"));
  assert.ok(featureCarousel.includes("onPointerEnter"));
  assert.ok(featureCarousel.includes("product-feature-carousel__item"));
  assert.ok(css.includes("grid-template-columns: repeat(5, minmax(0,1fr))"));
  assert.ok(css.includes("transform: scale(1.08)"));
  assert.ok(css.includes("margin-bottom: 20px"));
  assert.ok(css.includes(".site-footer { margin-top: 20px; }"));
});


test("homepage typography and CTA palettes are independently manageable and theme-aware", () => {
  const model = read("src/lib/storefront/homepage-experience.ts");
  const editor = read("src/components/admin-homepage-experience-manager.tsx");
  const page = read("src/app/page.tsx");
  const cssText = read("src/app/globals.css");
  for (const field of ["eyebrowFontSize", "titleFontSize", "bodyFontSize", "ctaFontSize", "textColorLight", "textColorDark", "buttonBgLight", "buttonTextLight", "buttonBgDark", "buttonTextDark"]) {
    assert.ok(model.includes(field), "homepage model missing " + field);
    assert.ok(editor.includes(field), "homepage editor missing " + field);
  }
  assert.ok(page.includes("--homepage-font-title"));
  assert.ok(page.includes("--homepage-button-bg-dark"));
  assert.ok(cssText.includes(':root[data-theme="dark"] .homepage-managed-section'));
  assert.ok(cssText.includes("var(--homepage-theme-button-bg)"));
  assert.ok(cssText.includes("var(--homepage-theme-button-text)"));
});

test("hero campaign titles, paragraphs and calls to action have admin font-size controls", () => {
  const manager = read("src/components/admin-hero-campaign-manager.tsx");
  const action = read("src/app/admin/(protected)/store-settings/actions.ts");
  const page = read("src/app/page.tsx");
  const carousel = read("src/components/hero-campaign-carousel.tsx");
  const adminSettings = read("src/components/admin-store-settings-page.tsx");
  for (const key of ["font_size_eyebrow", "font_size_headline", "font_size_subheading", "font_size_cta"]) {
    assert.ok(manager.includes(key));
    assert.ok(action.includes(key));
    assert.ok(page.includes(key));
    assert.ok(storeSettingsPage.includes(key));
  }
  assert.ok(carousel.includes("--hero-font-headline"));
  assert.ok(css.includes("var(--hero-font-headline"));
});

test("homepage ticker is editable, bordered and links between Studio and editorial content", () => {
  const model = read("src/lib/storefront/homepage-experience.ts");
  const editor = read("src/components/admin-homepage-experience-manager.tsx");
  assert.ok(model.includes('"ticker"'));
  assert.ok(editor.includes("tickerItems"));
  assert.ok(homepage.includes("homepage-ticker"));
  assert.ok(homepage.includes("tickerItems.map"));
  assert.ok(css.includes(".homepage-ticker__track"));
  assert.ok(css.includes("border-top: 1px solid var(--border-strong)"));
  assert.ok(css.includes("@keyframes naffeez-ticker-left"));
});

test("customer review and customer-photo carousels use separate opposite-direction marquees", () => {
  const model = read("src/lib/storefront/homepage-experience.ts");
  const editor = read("src/components/admin-homepage-experience-manager.tsx");
  const action = read("src/app/admin/(protected)/store-settings/actions.ts");
  assert.ok(model.includes('"reviews"'));
  assert.ok(model.includes('"customerGallery"'));
  assert.ok(editor.includes("Customer review cards"));
  assert.ok(editor.includes("Customer wearing images"));
  assert.ok(editor.includes("genuine customer feedback"));
  assert.ok(editor.includes("with the customer's permission"));
  assert.ok(action.includes("homepageCardSchema"));
  assert.ok(homepage.includes("homepage-marquee--reviews"));
  assert.ok(homepage.includes("homepage-marquee--photos"));
  assert.ok(css.includes("@keyframes naffeez-marquee-left"));
  assert.ok(css.includes("@keyframes naffeez-marquee-right"));
  assert.ok(css.includes("animation-duration:38s"));
  assert.ok(css.includes("animation-duration:32s"));
});

test("WhatsApp support sits above Customer Support and social icons receive responsive motion states", () => {
  const footer = read("src/components/store-footer.tsx");
  const icon = read("src/components/store-icon.tsx");
  assert.ok(footer.includes("footer-support-link--whatsapp"));
  assert.ok(footer.indexOf("footer-support-link--whatsapp") < footer.indexOf('aria-label="Customer support"'));
  assert.ok(footer.includes("https://wa.me/923716499220"));
  assert.ok(icon.includes('case "whatsapp"'));
  assert.ok(css.includes("@keyframes naffeez-social-enter"));
  assert.ok(css.includes(".footer-social-card__link:nth-child(4)"));
  assert.ok(css.includes("@media (max-width: 520px)"));
  assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
  assert.ok(homepage.includes("const reviewCards = homeBlocks.reviews.cards"));
  assert.ok(homepage.includes("const customerPhotoCards = homeBlocks.customerGallery.cards"));
  assert.ok(!homepage.includes("CUSTOMER REVIEW SLOT 0"));
  assert.ok(!homepage.includes("CUSTOMER PHOTO SLOT 0"));
  assert.ok(!homepage.includes("STAGING PREVIEW"));
  assert.ok(read("src/lib/storefront/homepage-experience.ts").includes("function readableColor"));
  assert.ok(read("src/lib/storefront/homepage-experience.ts").includes("base.tickerItems"));
  assert.ok(css.includes("FINAL CONTRAST FIX"));
});


test("homepage normalizer and shared components safely handle missing optional arrays and values", () => {
  const model = read("src/lib/storefront/homepage-experience.ts");
  const hero = read("src/components/hero-campaign-carousel.tsx");
  const chat = read("src/components/support-chat-widget.tsx");
  const editor = read("src/components/admin-homepage-experience-manager.tsx");
  assert.ok(model.includes("Array.isArray(base.items)"));
  assert.ok(model.includes("Array.isArray(base.cards)"));
  assert.ok(model.includes("Array.isArray(base.tickerItems)"));
  assert.ok(hero.includes("function getHighlightRules(value: unknown)"));
  assert.ok(hero.includes("function renderHighlightedText(value: unknown"));
  assert.ok(hero.includes("const text = typeof value ==="));
  assert.ok(chat.includes("Array.isArray(messages)"));
  assert.ok(editor.includes("Array.isArray(current[id].cards)"));
  assert.ok(editor.includes("Array.isArray(current.ticker.tickerItems)"));
});


test("homepage section visibility has a single authoritative editor and no duplicate legacy switches", () => {
  const settings = read("src/components/admin-store-settings-page.tsx");
  const manager = read("src/components/admin-homepage-experience-manager.tsx");
  assert.ok(settings.includes('href="/admin/store-settings/homepage-sections"'));
  assert.ok(settings.includes("Open Homepage Section Editor"));
  assert.ok(!settings.includes('name="show_categories"'));
  assert.ok(!settings.includes('name="show_featured_products"'));
  assert.ok(!settings.includes('name="show_product_studio"'));
  assert.ok(!settings.includes('name="show_journal"'));
  assert.ok(manager.includes("Enable this homepage section"));
});


test("Products dropdown exposes dedicated All Products, Add New Product and Categories pages", () => {
  assert.ok(adminShell.includes('href: "/admin/products/all"'));
  assert.ok(adminShell.includes('href: "/admin/products/new"'));
  assert.ok(adminShell.includes('href: "/admin/products/categories"'));
  assert.ok(adminShell.includes('href: "/admin/collections"'));
  assert.ok(adminShell.includes('href: "/admin/journal"'));
});


test("Product pages keep each management task on its own dedicated destination", () => {
  const allProducts = read("src/app/admin/(protected)/products/all/page.tsx");
  const newProduct = read("src/app/admin/(protected)/products/new/page.tsx");
  const categoriesPage = read("src/app/admin/(protected)/products/categories/page.tsx");
  const landingPage = read("src/app/admin/(protected)/products/page.tsx");
  const sectionNav = read("src/components/admin-product-section-nav.tsx");
  const productActions = read("src/app/admin/(protected)/products/actions.ts");
  assert.ok(allProducts.includes("All products"));
  assert.ok(!allProducts.includes("createProduct"));
  assert.ok(!allProducts.includes("createCategory"));
  assert.ok(newProduct.includes("action={createProduct}"));
  assert.ok(newProduct.includes("Product identity"));
  assert.ok(newProduct.includes("Pricing and product details"));
  assert.ok(categoriesPage.includes("createCategory"));
  assert.ok(categoriesPage.includes("setCategoryActive"));
  assert.ok(landingPage.includes('redirect("/admin/products/all")'));
  assert.ok(sectionNav.includes("All products"));
  assert.ok(sectionNav.includes("Add new product"));
  assert.ok(sectionNav.includes("Categories & sub-categories"));
  assert.ok(productActions.includes('redirect("/admin/products/new?error=product&fields="'));
  assert.ok(productActions.includes('redirect("/admin/products/categories?category-created=1")'));
});
