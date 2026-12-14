import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const lightStart = css.indexOf(":root {");
const darkStart = css.indexOf(':root[data-theme="dark"]');
const globalEnd = css.indexOf("* { box-sizing");
const lightRoot = css.slice(lightStart, darkStart);
const darkRoot = css.slice(darkStart, globalEnd);

test("shared layout sizing tokens exist in Light mode, not only Dark mode", () => {
  assert.ok(lightRoot.includes("--container: 1440px"));
  assert.ok(lightRoot.includes("--page-gutter:"));
  assert.ok(lightRoot.includes("--section-space:"));
  assert.ok(!darkRoot.includes("--container"));
});

test("homepage hero is full-bleed and viewport-height", () => {
  assert.ok(css.includes(".hero { width: 100%; max-width: none; min-height: 100vh;"));
  assert.ok(css.includes(".hero__media { min-width: 0; min-height: 100vh;"));
});

test("hero media has no starfield and top announcement bar owns the starfield", () => {
  assert.ok(!css.includes("Subtle starfield, deliberately scoped to the hero campaign media"));
  assert.ok(!css.includes(".hero__media::after {\n  position:absolute;z-index:0;inset:-35%;"));
  assert.ok(css.includes(".announcement-bar::before"));
});

test("approved type pairing is declared in the final stylesheet", () => {
  assert.ok(css.includes('font-family: "DM Sans"'));
  assert.ok(css.includes('font-family: "Plus Jakarta Sans"'));
});

test("brand polish uses Arial Black for the logo/headings and Arial for navigation", () => {
  const brandPolish = css.slice(css.lastIndexOf("/* 2026-12-14 storefront brand polish"));
  assert.ok(brandPolish.includes('.wordmark, .wordmark--footer {'));
  assert.ok(brandPolish.includes('font-family: "Arial Black", Arial, sans-serif !important;'));
  assert.ok(brandPolish.includes('.site-header .desktop-nav'));
  assert.ok(brandPolish.includes('font-family: Arial, sans-serif !important;'));
  assert.ok(brandPolish.includes('#main-content :is(h1,h2,h3,h4,h5,h6)'));
});

test("Dark mode switch visual state follows the root theme before hydration", () => {
  assert.ok(css.includes(':root[data-theme="dark"] .theme-toggle__track'));
  assert.ok(css.includes('.theme-toggle:not([data-ready="true"]) .theme-toggle__track'));
});

test("mobile rules keep the theme switch visible and stack the campaign hero", () => {
  assert.ok(css.includes(".theme-toggle { display: inline-flex; width: 68px; min-width: 68px; }"));
  assert.ok(css.includes(".hero { min-height: 100svh; grid-template-columns: 1fr; gap: 0; }"));
});
