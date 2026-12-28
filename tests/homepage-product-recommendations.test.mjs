import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getRelatedProducts } from "../src/lib/catalog/recommendations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const manager = read("src/components/admin-homepage-experience-manager.tsx");
const settings = read("src/components/admin-store-settings-page.tsx");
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
  assert.match(settings, /getPublishedProducts\(\{ limit: 100 \}\)/);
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


const hierarchy = [
  { id: "tops-root", name: "TOPS", slug: "tops", parentId: null },
  { id: "hoodies", name: "Hoodies", slug: "hoodies", parentId: "tops-root" },
  { id: "sweatshirts", name: "Sweatshirts", slug: "sweatshirts", parentId: "tops-root" },
  { id: "shirts-sub", name: "Casual Shirts", slug: "casual-shirts", parentId: "tops-root" },
  { id: "bottoms-root", name: "BOTTOMS", slug: "bottoms", parentId: null },
  { id: "trousers", name: "Seasonal Trousers", slug: "seasonal-trousers", parentId: "bottoms-root" }
];

test("subcategory recommendations show the exact customer interest and never cross into unrelated subcategories", () => {
  const hoodie = product("hoodie-current", "hoodies", "Everyday Hoodie");
  const candidates = [
    product("hoodie-two", "hoodies", "Classic Hoodie"),
    product("sweatshirt-one", "sweatshirts", "Relaxed Sweatshirt"),
    product("shirt-one", "shirts-sub", "Oxford Shirt"),
    product("trouser-one", "trousers", "Straight Trouser")
  ];
  assert.deepEqual(
    getRelatedProducts(hoodie, candidates, hierarchy, 5, { scope: "subcategory" }).map((item) => item.id),
    ["hoodie-two"]
  );
});

test("main-category scope widens only to matching families within the same TOPS/BOTTOMS parent", () => {
  const hoodie = product("hoodie-current", "hoodies", "Everyday Hoodie");
  const candidates = [
    product("hoodie-two", "hoodies", "Classic Hoodie"),
    product("sweatshirt-one", "sweatshirts", "Relaxed Sweatshirt"),
    product("shirt-one", "shirts-sub", "Oxford Shirt"),
    product("trouser-one", "trousers", "Straight Trouser")
  ];
  assert.deepEqual(
    getRelatedProducts(hoodie, candidates, hierarchy, 5, { scope: "main-category" }).map((item) => item.id),
    ["hoodie-two", "sweatshirt-one"]
  );
});

test("wishlist and recently viewed preferences change order only among already relevant products", () => {
  const hoodie = product("hoodie-current", "hoodies", "Everyday Hoodie");
  const candidates = [
    product("hoodie-two", "hoodies", "Classic Hoodie"),
    product("hoodie-three", "hoodies", "Oversized Hoodie"),
    product("shirt-one", "shirts-sub", "Oxford Shirt")
  ];
  assert.deepEqual(
    getRelatedProducts(hoodie, candidates, hierarchy, 5, {
      scope: "subcategory",
      wishlistIds: ["hoodie-three"],
      recentIds: ["hoodie-two"]
    }).map((item) => item.id),
    ["hoodie-three", "hoodie-two"]
  );
});

test("product detail recommendation settings use exact subcategory by default and switch to grid for a small match set", () => {
  const settings = read("src/lib/storefront/product-detail-settings.ts");
  const component = read("src/components/product-recommendations.tsx");
  const page = read("src/app/products/[slug]/page.tsx");
  const admin = read("src/app/admin/(protected)/products/product-details-page/page.tsx");
  const action = read("src/app/admin/(protected)/products/product-details-page/actions.ts");
  assert.match(settings, /recommendationsScope: "subcategory"/);
  assert.match(component, /recommendations\.length < 2/);
  assert.match(component, /recommendations\.length >= 4/);
  assert.match(component, /product-recommendations__grid/);
  assert.match(component, /naffeez-wishlist/);
  assert.match(component, /naffeez-recently-viewed/);
  assert.match(page, /getPublishedStorefrontContent\("product_detail_page"/);
  assert.match(page, /settings=\{detailSettings\}/);
  assert.match(admin, /Exact subcategory only \(recommended\)/);
  assert.match(admin, /carousel with 4\+ matches, grid with 2–3/);
  assert.match(action, /requireAdminPermission\("products\.manage"\)/);
  assert.match(action, /product_detail_page/);
});
