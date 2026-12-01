import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getRelatedProducts } from "../src/lib/catalog/recommendations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const manager = read("src/components/admin-homepage-experience-manager.tsx");
const settings = read("src/app/admin/(protected)/store-settings/page.tsx");
const actions = read("src/app/admin/(protected)/store-settings/actions.ts");
const experience = read("src/lib/storefront/homepage-experience.ts");
const home = read("src/app/page.tsx");
const productActions = read("src/app/admin/(protected)/products/actions.ts");
const mediaImporter = read("src/lib/media/import.ts");
const productPage = read("src/app/admin/(protected)/products/[productId]/page.tsx");

test("admins can assign ordered products to homepage product locations", () => {
  assert.match(manager, /Products in the Selected Pieces carousel/);
  assert.match(manager, /Products in the three homepage spotlights/);
  assert.match(manager, /Product Studio featured product/);
  assert.match(manager, /Editorial left product/);
  assert.match(manager, /Editorial right product/);
  assert.match(settings, /products=\{homepageProducts\.map/);
  assert.match(settings, /getPublishedProducts\(\{ limit: 24 \}\)/);
  assert.match(experience, /productSlugs: Array\.from\(new Set/);
  assert.match(actions, /productSlugs: z\.array/);
  assert.match(actions, /error=homepage-products/);
  assert.match(actions, /\.eq\("deployment_environment", environment\)/);
  assert.match(home, /selectedPieceSlugs = homeBlocks\.selectedPieces\.productSlugs/);
  assert.match(home, /<ProductCarousel products=\{selectedPieceProducts\}/);
  assert.match(home, /featuredSlugs = homeBlocks\.spotlights\.productSlugs/);
});

test("admin product editing supports public Google Drive and provider image/video imports copied to private storage", () => {
  assert.match(productPage, /FROM GOOGLE DRIVE OR PUBLIC URL/);
  assert.match(productPage, /Paste one file or media-page URL per line/);
  assert.match(productActions, /export async function importProductMediaFromUrls/);
  assert.match(mediaImporter, /googleDriveDownloadUrl/);
  assert.match(mediaImporter, /resolveProviderPageMediaUrl/);
  assert.match(mediaImporter, /cdn\.pixabay\.com/);
  assert.match(mediaImporter, /videos\.pexels\.com/);
  assert.match(productActions, /admin\.storage\.from\("product-media"\)\.upload/);
  assert.match(productPage, /video\/mp4,video\/webm/);
});

const categories = [
  { id: "seasonal", name: "Seasonal Trousers", slug: "seasonal-trousers" },
  { id: "winter", name: "Winter Trousers", slug: "winter-trousers" },
  { id: "shirts", name: "Casual Shirts", slug: "casual-shirts" },
  { id: "bottoms", name: "Bottoms", slug: "bottoms" }
];
const product = (id, categoryId, title, season = "All season") => ({
  id, categoryId, title, season, variants: [{ isActive: true, isInStock: true }]
});

test("viewing trousers recommends trousers and bottoms, not unrelated shirts", () => {
  const current = product("trouser-1", "seasonal", "Straight Leg Trouser");
  const candidates = [
    product("shirt-1", "shirts", "Casual Oxford Shirt"),
    product("trouser-2", "winter", "Winter Relaxed Trouser", "Winter"),
    product("bottom-1", "bottoms", "Cotton Chino Pants"),
    product("trouser-3", "seasonal", "Tapered Trouser")
  ];
  assert.deepEqual(
    getRelatedProducts(current, candidates, categories, 5).map((item) => item.id),
    ["trouser-3", "bottom-1", "trouser-2"]
  );
});

test("the current product is not repeated and same-category products rank first", () => {
  const current = product("trouser-1", "seasonal", "Straight Leg Trouser");
  const related = getRelatedProducts(current, [
    current,
    product("winter-trouser", "winter", "Winter Trouser"),
    product("seasonal-trouser", "seasonal", "Linen Trouser")
  ], categories);
  assert.deepEqual(related.map((item) => item.id), ["seasonal-trouser", "winter-trouser"]);
});
