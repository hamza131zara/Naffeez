import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/internal/media-optimization/route.ts", import.meta.url), "utf8");
const workflow = readFileSync(new URL("../.github/workflows/production-media-optimization.yml", import.meta.url), "utf8");
const responsiveWorkflow = readFileSync(new URL("../.github/workflows/production-browser-qa.yml", import.meta.url), "utf8");
const gallery = readFileSync(new URL("../src/components/product-gallery.tsx", import.meta.url), "utf8");
const recommendations = readFileSync(new URL("../src/components/product-feature-carousel.tsx", import.meta.url), "utf8");
const hero = readFileSync(new URL("../src/components/hero-campaign-carousel.tsx", import.meta.url), "utf8");
const browserQa = readFileSync(new URL("../scripts/production-browser-qa.mjs", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("Production image optimization is restricted to the authenticated Production deployment", () => {
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /process\.env\.CRON_SECRET/);
  assert.match(route, /extractBearerToken\(request\.headers\.get\("authorization"\)\)/);
  assert.match(route, /return isSupportedImagePath\(path\)/);
  assert.match(route, /NAFFEEZ_DEPLOYMENT_ENV !== "production"/);
  assert.match(route, /export const runtime = "nodejs"/);
});

test("product images are converted to WebP and kept separate from their originals", () => {
  assert.match(route, /webp\(\{ quality: 78, effort: 4/);
  assert.match(route, /production\/optimized\/products\//);
  assert.match(route, /zoom_storage_path: item\.zoom_storage_path \|\| item\.storage_path/);
  assert.doesNotMatch(route, /\.remove\(/);
});

test("homepage image references are remapped while videos remain unchanged", () => {
  assert.match(route, /production\/optimized\/homepage\//);
  assert.match(route, /imageExtension\(path\)/);
  assert.match(route, /staging\/homepage\//);
  assert.match(route, /remapHomepageValue/);
});

test("Production media optimization runs independently from the dedicated responsive browser audit", () => {
  assert.match(workflow, /NAFFEEZ_PRODUCTION_CRON_SECRET/);
  assert.match(workflow, /api\/internal\/media-optimization/);
  assert.ok(workflow.includes(`--data '{"batchSize":3}'`));
  assert.doesNotMatch(workflow, /^\s+- scripts\/production-browser-qa\.mjs$/m);
  assert.doesNotMatch(workflow, /^\s+- src\/app\/globals\.css$/m);
  assert.doesNotMatch(workflow, /^\s+- src\/app\/page\.tsx$/m);

  for (const path of [
    "src/app/page.tsx",
    "src/app/globals.css",
    "src/components/support-chat-widget.tsx",
    "src/components/product-card.tsx"
  ]) {
    assert.ok(responsiveWorkflow.includes("- " + path), "missing responsive QA trigger: " + path);
  }
});


test("signed product gallery and recommendation images bypass the Next.js server optimizer", () => {
  assert.match(gallery, /<Image src=\{media\.src\} alt="" fill sizes="80px" unoptimized \/>/);
  assert.match(gallery, /<Image src=\{media\.src\} alt="" fill sizes="74px" unoptimized \/>/);
  assert.match(gallery, /<Image src=\{media\.posterSrc\} alt="" fill sizes="80px" unoptimized \/>/);
  assert.match(gallery, /<Image[\s\S]*?src=\{zoomed && active\.zoomSrc \? active\.zoomSrc : active\.src\}[\s\S]*?unoptimized/);
  assert.ok(recommendations.includes('<Image src={image.src} alt={image.alt || product.title} fill unoptimized'));
});



test("campaign pagination controls sit outside the full-screen copy overlay", () => {
  const copyBoundary = "        </div>" + String.fromCharCode(10, 10) + "        {slides.length > 1 && (";
  const controls = hero.indexOf('className="campaign-carousel__controls"');
  const media = hero.indexOf('className="campaign-carousel__media"');
  assert.ok(hero.includes(copyBoundary) && controls > hero.indexOf(copyBoundary) && media > controls);
});

test("live click QA uses the correct viewport and an actually available stock size", () => {
  assert.ok(browserQa.includes('await page.setViewportSize({ width: 375, height: 812 });'));
  assert.ok(browserQa.includes('await page.setViewportSize({ width: 1440, height: 900 });'));
  assert.ok(browserQa.includes('clickTest("Product wishlist toggles"'));
  assert.ok(browserQa.includes('clickTest("Product quick view opens and closes"'));
  assert.ok(browserQa.includes(".product-size-options button.variant-option:not(:disabled)"));
  assert.ok(browserQa.includes("line.sizeLabel === expectedSize"));
});


test("decorative campaign media cannot intercept pagination controls", () => {
  assert.ok(styles.includes(`.campaign-carousel__media,
.campaign-carousel__media * {
  pointer-events: none;`));
  assert.ok(browserQa.includes("isMobile: true"));
  assert.ok(browserQa.includes("hasTouch: true"));
  assert.ok(browserQa.includes('const mobilePage = await mobileContext.newPage();'));
  assert.ok(browserQa.includes('await dots.nth(1).tap();'));
  assert.ok(browserQa.includes('await toggle.tap();'));
});


test("touch menu QA waits for hydration and records failed tap diagnostics", () => {
  assert.ok(browserQa.includes('waitForLoadState("networkidle", { timeout: 12000 })'));
  assert.ok(browserQa.includes('await mobilePage.waitForTimeout(300);'));
  assert.ok(browserQa.includes('document.querySelector(".menu-toggle")?.getAttribute("aria-expanded") === "true"'));
  assert.ok(browserQa.includes("__naffeezMenuTapEvents"));
  assert.ok(browserQa.includes("Mobile menu did not open after touch"));
});

test("homepage layout, theme, and accessibility changes trigger the dedicated Production browser QA workflow", () => {
  for (const path of [
    "src/app/page.tsx",
    "src/app/globals.css",
    "src/lib/storefront/homepage-experience.ts",
    "src/components/admin-homepage-experience-manager.tsx",
    "src/components/admin-store-settings-page.tsx",
    "src/components/support-chat-widget.tsx",
    "src/components/product-card.tsx"
  ]) {
    assert.ok(responsiveWorkflow.includes("- " + path), "missing Production QA path trigger: " + path);
  }
});
