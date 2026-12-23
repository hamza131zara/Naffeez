import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const manager = read("src/components/admin-homepage-experience-manager.tsx");
const settings = read("src/components/admin-store-settings-page.tsx");
const actions = read("src/app/admin/(protected)/store-settings/actions.ts");
const experience = read("src/lib/storefront/homepage-experience.ts");
const homepage = read("src/app/page.tsx");
const css = read("src/app/globals.css");

test("homepage category tiles can be selected and ordered from active catalogue categories", () => {
  assert.match(manager, /Category tiles shown directly below the hero/);
  assert.match(manager, /categories\.map\(\(category\)/);
  assert.match(manager, /updateCategorySelection\(category\.slug/);
  assert.match(manager, /moveCategorySelection\(category\.slug, -1\)/);
  assert.match(manager, /moveCategorySelection\(category\.slug, 1\)/);
  assert.match(manager, /Products → Catalogue structure/);
  assert.match(settings, /categories=\{\(allSizeGuideCategories \|\| \[\]\)\.filter\(\(category\) => category\.is_active\)/);
  assert.match(experience, /categorySlugs: Array\.from\(new Set/);
  assert.match(actions, /categorySlugs: z\.array/);
  assert.match(actions, /\.eq\("is_active", true\)/);
  assert.match(actions, /validCategorySlugs/);
  assert.match(homepage, /configuredCategoryCards\.length \? configuredCategoryCards : rootCategories/);
  assert.match(homepage, /matchingCategoryIds/);
});

test("homepage retains TOPS and BOTTOMS defaults until the admin chooses a custom tile list", () => {
  assert.match(experience, /categorySlugs: \[\]/);
  assert.match(homepage, /const rootCategories = activeCategories\.filter\(\(category\) => !category\.parentId\)/);
  assert.match(homepage, /"UPPER BODY"/);
  assert.match(homepage, /"LOWER BODY"/);
});

test("full-viewport homepage banner follows Product Studio and supports image-only mode", () => {
  assert.match(experience, /fullWidthBanner: \{/);
  assert.match(manager, /Full-viewport homepage banner/);
  assert.match(manager, /"fullWidthBanner"/);
  assert.match(homepage, /fullWidthBannerImageUrl/);
  assert.match(homepage, /className="homepage-full-banner homepage-managed-section"/);
  assert.match(homepage, /homeBlocks\.fullWidthBanner\.showMedia/);
  assert.match(homepage, /" is-clear"/);
  assert.ok(homepage.indexOf("homeBlocks.productStudio.enabled") < homepage.indexOf("homeBlocks.fullWidthBanner.enabled"));
  assert.ok(homepage.indexOf("homeBlocks.fullWidthBanner.enabled") < homepage.indexOf("homeBlocks.editorialLeft.enabled"));
  assert.match(css, /\.homepage-full-banner \{[\s\S]*width: 100vw;[\s\S]*height: 100vh;/);
  assert.match(css, /\.homepage-full-banner__image \{[\s\S]*object-fit: cover;/);
  assert.match(css, /\.homepage-full-banner__shade\.is-clear \{[\s\S]*background: transparent;/);
});
