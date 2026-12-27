import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const footer = read("src/components/store-footer.tsx");
const icons = read("src/components/store-icon.tsx");
const css = read("src/app/globals.css");

test("the footer renders all four owner-provided social profiles without requiring Render variables", () => {
  assert.match(footer, /https:\/\/www\.instagram\.com\/naffeezofficial/);
  assert.match(footer, /https:\/\/www\.facebook\.com\/share\/1JUA8MGvGM\//);
  assert.match(footer, /https:\/\/www\.tiktok\.com\/@naffeezofficial/);
  assert.match(footer, /https:\/\/www\.threads\.com\/@naffeezofficial/);
  assert.match(footer, /process\.env\.NEXT_PUBLIC_THREADS_URL/);
  assert.match(footer, /rel="noopener noreferrer"/);
  assert.match(footer, /aria-label="Naffeez social media"/);
});

test("Facebook, Instagram, TikTok and Threads use inline SVG store icons", () => {
  for (const name of ["facebook", "instagram", "tiktok", "threads"]) {
    assert.ok(icons.includes(`case "${name}":`), `Missing SVG icon: ${name}`);
    assert.ok(footer.includes(`icon: "${name}" as const`), `Footer does not use icon: ${name}`);
  }
});

test("the social panel follows the requested animated compact-card interaction", () => {
  assert.match(footer, /footer-social-card/);
  assert.match(footer, /SOCIALS/);
  assert.match(footer, /Follow Naffeez/);
  assert.match(css, /\.footer-social-card:hover/);
  assert.match(css, /\.footer-social-card__link:hover svg/);
  assert.match(css, /\.footer-social-card__link--instagram:hover/);
  assert.match(css, /\.footer-social-card__link--facebook:hover/);
  assert.match(css, /\.footer-social-card__link--tiktok:hover/);
  assert.match(css, /\.footer-social-card__link--threads:hover/);
});

test("social links remain usable on touch screens and respect reduced motion", () => {
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\)[\s\S]*?\.footer-social-card__link \{ width: 42px;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.footer-social-card__link svg/);
});
