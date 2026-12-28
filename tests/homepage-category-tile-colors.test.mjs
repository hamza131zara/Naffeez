import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homepageCategoryGridClass, resolveHomepageCategorySelection } from "../src/lib/storefront/homepage-category-selection.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const manager = read("src/components/admin-homepage-experience-manager.tsx");
const actions = read("src/app/admin/(protected)/store-settings/actions.ts");
const experience = read("src/lib/storefront/homepage-experience.ts");
const homepage = read("src/app/page.tsx");
const css = read("src/app/globals.css");

test("homepage category tiles expose independent light and dark text color settings", () => {
  assert.match(manager, /Category tile text · Light theme/);
  assert.match(manager, /Category tile text · Dark theme/);
  assert.match(manager, /value=\{block\.categoryTileTextColorLight\}/);
  assert.match(manager, /value=\{block\.categoryTileTextColorDark\}/);
  assert.match(actions, /categoryTileTextColorLight: z\.string\(\)\.regex\(\/\^#\[0-9a-fA-F\]\{6\}\$\/\)\.optional\(\)/);
  assert.match(actions, /categoryTileTextColorDark: z\.string\(\)\.regex\(\/\^#\[0-9a-fA-F\]\{6\}\$\/\)\.optional\(\)/);
});

test("category tile colors are preserved without section-background contrast substitution", () => {
  assert.match(experience, /categoryTileTextColorLight: colorValue\(merged\.categoryTileTextColorLight, "#ffffff"\)/);
  assert.match(experience, /categoryTileTextColorDark: colorValue\(merged\.categoryTileTextColorDark, "#ffffff"\)/);
  assert.match(homepage, /"--homepage-category-tile-text-light": block\.categoryTileTextColorLight/);
  assert.match(homepage, /"--homepage-category-tile-text-dark": block\.categoryTileTextColorDark/);
});

test("both the main category name and the smaller over-image label use the selected theme color", () => {
  assert.match(css, /\.category-tile strong,[\s\S]*\.category-tile \.category-tile__group/);
  assert.match(css, /color: var\(--homepage-category-tile-text-light, #ffffff\) !important/);
  assert.match(css, /color: var\(--homepage-category-tile-text-dark, #ffffff\) !important/);
});


test("admins can select and reorder up to five active homepage categories and clear the Product Studio overlay label", () => {
  const selection = read("src/lib/storefront/homepage-category-selection.ts");
  assert.match(manager, /Category tiles shown below the hero/);
  assert.match(manager, /selectedCategoryIds\.length >= 5/);
  assert.match(manager, /Move up/);
  assert.match(manager, /Move down/);
  assert.match(manager, /Image overlay text \(optional\)/);
  assert.match(manager, /Leave empty to hide the image label/);
  assert.match(actions, /mediaLabel: z\.string\(\)\.trim\(\)\.max\(80\)/);
  assert.match(actions, /categoryIds: z\.array\(z\.string\(\)\.uuid\(\)\)\.max\(5\)/);
  assert.match(actions, /homepage-categories/);
  assert.match(selection, /resolveHomepageCategorySelection/);
  assert.match(homepage, /homepageCategoryGridClass\(categoryCards\.length\)/);
  assert.match(homepage, /homeBlocks\.productStudio\.mediaLabel &&/);
});

test("four category tiles use four equal columns and five retain five columns", () => {
  assert.match(css, /\.category-grid--count-4 \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.category-grid--count-5 \{ grid-template-columns: repeat\(5, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /@media \(max-width: 767px\)[\s\S]*?\.category-grid--count-4,[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});


test("homepage category selection preserves admin order, filters inactive categories and caps at five", () => {
  const categories = [
    { id: "root-tops", name: "TOPS", slug: "tops", parentId: null, sortOrder: 10 },
    { id: "hoodies", name: "Hoodies", slug: "hoodies", parentId: "root-tops", sortOrder: 20 },
    { id: "shirts", name: "Casual Shirts", slug: "casual-shirts", parentId: "root-tops", sortOrder: 30 },
    { id: "bottoms", name: "BOTTOMS", slug: "bottoms", parentId: null, sortOrder: 40 },
    { id: "trousers", name: "Seasonal Trousers", slug: "seasonal-trousers", parentId: "bottoms", sortOrder: 50 },
    { id: "inactive", name: "Hidden", slug: "hidden", parentId: "root-tops", sortOrder: 60, isActive: false }
  ];
  assert.deepEqual(
    resolveHomepageCategorySelection(categories, ["trousers", "hoodies", "shirts", "bottoms", "root-tops", "inactive", "hoodies"]).map((item) => item.id),
    ["trousers", "hoodies", "shirts", "bottoms", "root-tops"]
  );
  assert.equal(resolveHomepageCategorySelection(categories, null).length, 5);
});

test("the four- and five-tile layouts use matching full-width column counts", () => {
  assert.equal(homepageCategoryGridClass(4), "category-grid category-grid--count-4");
  assert.equal(homepageCategoryGridClass(5), "category-grid category-grid--count-5");
});
