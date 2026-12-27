import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const actions = read("src/app/admin/(protected)/store-settings/actions.ts");
const manager = read("src/components/admin-homepage-experience-manager.tsx");
const settings = read("src/components/admin-store-settings-page.tsx");
const homepage = read("src/lib/storefront/homepage-experience.ts");
const products = read("src/app/admin/(protected)/products/all/page.tsx")
  + read("src/app/admin/(protected)/products/new/page.tsx")
  + read("src/app/admin/(protected)/products/categories/page.tsx");
const inventory = read("src/app/admin/(protected)/inventory/page.tsx");
const matrix = read("src/components/admin-product-size-matrix.tsx");
const css = read("src/app/globals.css");
const homePage = read("src/app/page.tsx");
const communityVideo = read("src/components/homepage-community-video.tsx");

test("homepage saves preserve valid picks and clear stale references rather than rejecting all edits", () => {
  assert.match(actions, /cleanedProductReferences/);
  assert.match(actions, /productSlug: block\.productSlug && validProductSlugs\.has/);
  assert.match(actions, /productSlugs: block\.productSlugs\.map/);
  assert.match(actions, /homepage-products-query/);
  assert.match(actions, /products-cleaned=1/);
  assert.match(manager, /cleanUnavailableProductReferences/);
  assert.match(manager, /sessionStorage/);
  assert.match(settings, /products-cleaned/);
  assert.match(settings, /getPublishedProducts\(\{ limit: 100 \}\)/);
});

test("old voucher, gift, review and empty gallery placeholders are not presented as actual homepage content", () => {
  assert.match(homepage, /NAFFEEZ10/);
  assert.match(homepage, /future gift could be/);
  assert.match(homepage, /future offers\|thoughtful extras/);
  assert.ok(homepage.includes("output.perksIntro = {"));
  assert.ok(homepage.includes("showEyebrow: false, eyebrow: \"\", showTitle: false, title: \"\""));
  assert.match(homepage, /output\.reviews\.cards\.some/);
  assert.match(homepage, /output\.customerGallery\.cards\.some/);
  assert.ok(homepage.includes('showEyebrow: false, eyebrow: "", showTitle: false, title: ""'));
  assert.ok(homepage.includes('showCta: false, ctaLabel: ""'));
  assert.match(homepage, /story film and narration will appear here/);
});

test("sample product rows are excluded from admin catalogue and inventory views", () => {
  assert.match(products, /\.not\("slug", "like", "sample-%"\)/);
  assert.match(inventory, /startsWith\("sample-"\)/);
  assert.match(products, /inventory_levels\(quantity_on_hand,quantity_reserved\)/);
  assert.match(products, /Available stock/);
  assert.ok(products.includes("combined-size record(s) · split before publishing"));
  assert.ok(products.includes("size_label"));
});

test("stock setup and later restocking have separate instructions", () => {
  assert.match(inventory, /How to add or correct stock/);
  assert.match(inventory, /total quantity physically on hand/);
  assert.match(inventory, /Receiving a new purchase\?/);
  assert.match(inventory, /Receive stock/);
  assert.match(inventory, /Stock count correction/);
  assert.ok(inventory.includes("Reassign existing combined-size stock"));
  assert.ok(inventory.includes("do not guess the distribution"));
  assert.ok(inventory.includes("Combined-size record. Split into individual sizes"));
  assert.match(matrix, /Enter one colour at a time/);
  assert.match(matrix, /Later restocking:/);
  assert.match(matrix, /Use Receive stock to add pieces/);
});

test("mobile product cards keep the wishlist heart and quick view while hiding desktop select actions", () => {
  assert.ok(css.includes(".product-card__select { display:none !important; }"));
  assert.match(css, /\.product-card__wishlist \{[\s\S]*display:inline-flex !important/);
  assert.match(css, /\.product-card__wishlist \{[\s\S]*left:10px/);
  assert.ok(css.includes('.product-card__hover-actions .icon-action[aria-label^="Quick view"]'));
  assert.ok(css.includes('.product-card__hover-actions .icon-action:not([aria-label^="Quick view"]) { display:none !important; }'));
  assert.match(css, /\.product-page \{[\s\S]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /\.category-chips \{[\s\S]*flex-wrap:wrap/);
});

test("mobile quick view fits the viewport and scrolls when content is longer", () => {
  assert.match(css, /\.quick-view \{[\s\S]*max-height:calc\(100dvh - env\(safe-area-inset-top\) - env\(safe-area-inset-bottom\) - 16px\)/);
  assert.match(css, /\.quick-view \{[\s\S]*overflow-y:auto/);
  assert.match(css, /\.quick-view__image \{[^}]*height:min\(30dvh,250px\)/);
});

test("admin controls and panels have mobile-safe widths and scrolling for wide tables", () => {
  assert.match(css, /\.admin-form-grid \{ grid-template-columns:minmax\(0,1fr\) !important; \}/);
  assert.match(css, /\.admin-field input,[\s\S]*max-width:100%/);
  assert.match(css, /\.admin-table-wrap \{ width:100%; max-width:100%; overflow-x:auto/);
  assert.match(css, /\.homepage-editor-card__body \{ padding:14px; \}/);
});

test("homepage community video autoplays when it enters view and pauses when it leaves", () => {
  assert.match(homePage, /HomepageCommunityVideo/);
  assert.ok(communityVideo.includes("new IntersectionObserver"));
  assert.ok(communityVideo.includes("entry.isIntersecting && entry.intersectionRatio >= 0.2"));
  assert.ok(communityVideo.includes("video.play()"));
  assert.ok(communityVideo.includes("video.pause()"));
  assert.ok(communityVideo.includes("video.muted = true"));
  assert.ok(communityVideo.includes("      controls"));
  assert.ok(communityVideo.includes("      muted"));
  assert.ok(communityVideo.includes("      loop"));
  assert.ok(communityVideo.includes("      playsInline"));
  assert.ok(communityVideo.includes("prefers-reduced-motion"));
});
