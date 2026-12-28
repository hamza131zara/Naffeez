import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const css = read("src/app/globals.css");
const home = read("src/app/page.tsx");
const chat = read("src/components/support-chat-widget.tsx");
const qa = read("scripts/production-browser-qa.mjs");

test("full-viewport homepage banner preserves the complete image on mobile and tablet", () => {
  assert.match(home, /homepage-full-banner__backdrop/);
  assert.match(css, /\.homepage-full-banner__backdrop[\s\S]*?filter: blur\(28px\)/);
  assert.match(css, /@media \(max-width: 1024px\)[\s\S]*?\.homepage-full-banner__image \{[\s\S]*?object-fit: contain/);
  assert.match(qa, /Full-viewport homepage banner remains fully visible on phones, tablets and desktop/);
  assert.match(qa, /const expectedFit = width <= 1024 \? "contain" : "cover"/);
});

test("New Arrivals and Top Selling links align to their carousel controls on mobile", () => {
  assert.match(home, /homepage-selected-pieces/);
  assert.match(home, /homepage-new-arrivals/);
  assert.match(css, /\.homepage-selected-pieces \.section-heading > \.text-link,[\s\S]*?\.homepage-new-arrivals \.section-heading > \.text-link \{[\s\S]*?margin-left: auto/);
  assert.match(css, /\.homepage-new-arrivals \.section-heading > \.text-link \{[\s\S]*?min-height: 28px/);
  assert.match(css, /\.homepage-new-arrivals \.section-heading > \.text-link \{[\s\S]*?padding-block: 4px/);
  assert.match(css, /\.homepage-selected-pieces \.product-carousel__controls,[\s\S]*?\.homepage-new-arrivals \.product-carousel__controls \{[\s\S]*?justify-content: flex-end/);
});

test("homepage carousel CTAs use the exact requested labels and Shop destination", () => {
  assert.match(home, /renderBlockHeading\(homeBlocks\.selectedPieces, true, \{ label: "View all Top Selling", href: "\/shop" \}\)/);
  assert.match(home, /renderBlockHeading\(homeBlocks\.newArrivals, true, \{ label: "View all New Arrivals", href: "\/shop" \}\)/);
  assert.match(home, /ctaOverride\?\.label \?\? block\.ctaLabel/);
  assert.match(home, /ctaOverride\?\.href \?\? blockHref/);
});

test("mobile voucher branding stacks above the copy instead of overflowing its text column", () => {
  assert.match(css, /\.homepage-voucher-banner__inner \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.homepage-voucher-banner__mark \{[\s\S]*?width: max-content/);
  assert.match(css, /\.homepage-voucher-banner__mark \{[\s\S]*?white-space: nowrap/);
  assert.match(css, /\.homepage-voucher-banner__copy \{[\s\S]*?width: 100%/);
});

test("mobile product-card wishlist and Quick View controls share the top row with 40px touch targets", () => {
  assert.match(css, /\.product-card__wishlist \{[\s\S]*?left: 10px !important/);
  assert.match(css, /\.product-card__hover-actions \{[\s\S]*?top: 10px !important/);
  assert.match(css, /\.product-card__hover-actions \.icon-action\[aria-label\^="Quick view"\] \{[\s\S]*?width: 40px !important/);
});

test("support chat follows the visible mobile viewport and prevents iOS input auto-zoom", () => {
  assert.match(chat, /window\.visualViewport/);
  assert.match(chat, /--naffeez-visual-viewport-height/);
  assert.match(css, /var\(--naffeez-visual-viewport-height, 100dvh\)/);
  assert.match(css, /\.support-chat-panel__form input \{[\s\S]*?font-size: 16px/);
});

test("Production browser QA covers representative phone, tablet and desktop widths", () => {
  assert.match(qa, /const responsiveWidths = \[320, 375, 768, 1024, 1440\]/);
  assert.match(qa, /horizontalOverflowPx: Math\.max\(0, documentWidth - window\.innerWidth\)/);
  assert.match(qa, /const responsiveOverflows = report\.routes\.filter\(\(entry\) => entry\.horizontalOverflowPx > 2\)/);
  assert.match(qa, /if \(brokenRoutes\.length \|\| requiredBrokenRoutes\.length \|\| responsiveOverflows\.length/);
});

test("Production browser QA checks carousel alignment, product action bounds and chat panel bounds on phones", () => {
  assert.match(qa, /Mobile homepage voucher, carousel links and product actions fit common phone widths/);
  assert.match(qa, /Mobile support chat stays within short and standard viewports/);
  assert.match(qa, /rightEdgeDelta > 3/);
  assert.match(qa, /heartQuickViewTopDelta/);
  assert.match(qa, /Support chat exceeds the visible viewport/);
});
