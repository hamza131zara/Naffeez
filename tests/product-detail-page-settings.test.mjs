import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getRelatedProducts } from "../src/lib/catalog/recommendations.mjs";
import { DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS, normalizeProductDetailPageSettings } from "../src/lib/storefront/product-detail-settings.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const categories = [
  { id: "tops", name: "TOPS", slug: "tops", parentId: null, description: null, sortOrder: 1 },
  { id: "hoodies", name: "Hoodies", slug: "hoodies", parentId: "tops", description: null, sortOrder: 2 },
  { id: "sweatshirts", name: "Sweatshirts", slug: "sweatshirts", parentId: "tops", description: null, sortOrder: 3 },
  { id: "shirts", name: "Casual Shirts", slug: "casual-shirts", parentId: "tops", description: null, sortOrder: 4 },
  { id: "bottoms", name: "BOTTOMS", slug: "bottoms", parentId: null, description: null, sortOrder: 5 },
  { id: "trousers", name: "Seasonal Trousers", slug: "seasonal-trousers", parentId: "bottoms", description: null, sortOrder: 6 }
];
const product = (id, categoryId, title) => ({
  id, categoryId, title, season: "All season",
  variants: [{ isActive: true, isInStock: true }]
});

test("exact subcategory recommendations do not mix hoodies, shirts, or trousers", () => {
  const current = product("current-hoodie", "hoodies", "Everyday Hoodie");
  const items = [
    product("hoodie-two", "hoodies", "Classic Hoodie"),
    product("sweatshirt-one", "sweatshirts", "Relaxed Sweatshirt"),
    product("shirt-one", "shirts", "Oxford Shirt"),
    product("trouser-one", "trousers", "Straight Trouser")
  ];
  assert.deepEqual(
    getRelatedProducts(current, items, categories, 5, { scope: "subcategory" }).map((item) => item.id),
    ["hoodie-two"]
  );
});

test("broader recommendation scope includes only the matching family under the same main category", () => {
  const current = product("current-hoodie", "hoodies", "Everyday Hoodie");
  const items = [
    product("hoodie-two", "hoodies", "Classic Hoodie"),
    product("sweatshirt-one", "sweatshirts", "Relaxed Sweatshirt"),
    product("shirt-one", "shirts", "Oxford Shirt"),
    product("trouser-one", "trousers", "Straight Trouser")
  ];
  assert.deepEqual(
    getRelatedProducts(current, items, categories, 5, { scope: "main-category" }).map((item) => item.id),
    ["hoodie-two", "sweatshirt-one"]
  );
});

test("wishlist and recently viewed interests reorder but never expand the category filter", () => {
  const current = product("current-hoodie", "hoodies", "Everyday Hoodie");
  const items = [
    product("hoodie-two", "hoodies", "Classic Hoodie"),
    product("hoodie-three", "hoodies", "Oversized Hoodie"),
    product("shirt-one", "shirts", "Oxford Shirt")
  ];
  assert.deepEqual(
    getRelatedProducts(current, items, categories, 5, {
      scope: "subcategory",
      wishlistIds: ["hoodie-three"],
      recentIds: ["hoodie-two"]
    }).map((item) => item.id),
    ["hoodie-three", "hoodie-two"]
  );
});

test("settings default to exact subcategory and safely clamp recommendation count", () => {
  assert.equal(DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsScope, "subcategory");
  assert.equal(normalizeProductDetailPageSettings({ recommendationsMaxProducts: 99 }).recommendationsMaxProducts, 8);
  assert.equal(normalizeProductDetailPageSettings({ recommendationsMaxProducts: 1 }).recommendationsMaxProducts, 2);
});

test("Product Details settings are wired through the admin route, server action, and existing per-product display settings", () => {
  const adminPage = read("src/app/admin/(protected)/products/product-details-page/page.tsx");
  const action = read("src/app/admin/(protected)/products/product-details-page/actions.ts");
  const productPage = read("src/app/products/[slug]/page.tsx");
  const productStudio = read("src/components/product-studio.tsx");
  const content = read("src/lib/storefront/content.ts");
  const nav = read("src/components/admin-shell.tsx");
  assert.match(adminPage, /Exact subcategory only \(recommended\)/);
  assert.match(adminPage, /carousel with 4\+ matches, grid with 2–3/);
  assert.match(action, /requireAdminPermission\("products\.manage"\)/);
  assert.match(action, /recordAdminAudit/);
  assert.match(action, /product_detail_page/);
  assert.match(productPage, /productDisplaySettingsKey\(product\.id\)/);
  assert.match(productPage, /getPublishedStorefrontContent\("product_detail_page"/);
  assert.match(productPage, /settings=\{detailSettings\}/);
  assert.match(productStudio, /displaySettings = DEFAULT_PRODUCT_DISPLAY_SETTINGS/);
  assert.match(productStudio, /studioEyebrow/);
  assert.match(content, /"product_detail_page"/);
  assert.match(nav, /href: "\/admin\/products\/product-details-page"/);
});

test("homepage Product Studio label is optional and homepage category tiles follow the selected count", () => {
  const model = read("src/lib/storefront/homepage-experience.ts");
  const manager = read("src/components/admin-homepage-experience-manager.tsx");
  const actions = read("src/app/admin/(protected)/store-settings/actions.ts");
  const homepage = read("src/app/page.tsx");
  const css = read("src/app/globals.css");
  assert.match(model, /mediaLabel: "PRODUCT STUDIO"/);
  assert.match(manager, /Image overlay text \(optional\)/);
  assert.match(actions, /mediaLabel: z\.string\(\)\.trim\(\)\.max\(80\)/);
  assert.match(homepage, /category-grid--count-/);
  assert.match(homepage, /homeBlocks\.productStudio\.mediaLabel &&/);
  assert.match(css, /\.category-grid--count-4 \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.category-grid--count-5 \{ grid-template-columns: repeat\(5, minmax\(0, 1fr\)\); \}/);
});
