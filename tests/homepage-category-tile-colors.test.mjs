import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
