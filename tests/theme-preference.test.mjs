import { test } from "vitest";
import assert from "node:assert/strict";
import { normalizeThemePreference } from "../src/lib/theme-preference.mjs";

test("light is the default when no preference is saved", () => {
  assert.equal(normalizeThemePreference(null), "light");
});

test("dark is restored when the customer selected night mode", () => {
  assert.equal(normalizeThemePreference("dark"), "dark");
});

test("legacy system and unknown preferences safely migrate to light", () => {
  assert.equal(normalizeThemePreference("system"), "light");
  assert.equal(normalizeThemePreference("unexpected"), "light");
});
