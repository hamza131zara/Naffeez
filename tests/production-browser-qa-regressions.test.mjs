import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Next Proxy request buffering and Server Actions share the 50 MiB ceiling", () => {
  const config = read("next.config.ts");
  assert.match(config, /bodySizeLimit:\s*"50mb"/);
  assert.match(config, /proxyClientMaxBodySize:\s*"50mb"/);
});

test("hero campaign server action applies the combined device-upload guard", () => {
  const action = read("src/app/admin/(protected)/store-settings/actions.ts");
  const page = read("src/components/admin-store-settings-page.tsx");
  const manager = read("src/components/admin-hero-campaign-manager.tsx");
  assert.match(action, /isHeroCampaignUploadWithinLimit\(campaignFiles\)/);
  assert.match(action, /error=campaign-upload-size/);
  assert.match(page, /campaign-upload-size/);
  assert.match(manager, /45 MiB per save/);
});

test("mobile wishlist browser QA waits for the hydrated accessible count", () => {
  const qa = read("scripts/production-browser-qa.mjs");
  assert.match(qa, /waitForLoadState\("networkidle", \{ timeout: 30000 \}\)/);
  assert.match(qa, /Wishlist, 1 saved item/);
  assert.match(qa, /header-action--counted\[href="\/wishlist"\]/);
});

test("accessibility browser QA waits for streamed page content and a visible heading", () => {
  const qa = read("scripts/production-browser-qa.mjs");
  assert.match(qa, /waitForLoadState\("networkidle", \{ timeout: 15000 \}\)/);
  assert.match(qa, /locator\("h1"\)\.first\(\)\.waitFor\(\{ state: "visible"/);
});


test("Production browser QA fails if the product gallery is missing and verifies 200 percent zoom", () => {
  const qa = read("scripts/production-browser-qa.mjs");
  assert.match(qa, /navy-weave-pattern-shirt/);
  assert.match(qa, /if \(tileCount < 1\) throw new Error/);
  assert.match(qa, /product-lightbox__zoom-button/);
  assert.match(qa, /aria-pressed/);
  assert.match(qa, /Clicking the gallery zoom control did not activate 200 percent zoom/);
  assert.match(qa, /The gallery zoom control did not reset to 100 percent/);
  assert.match(qa, /zoomedTo200Percent: true/);
  assert.match(qa, /resetTo100Percent: true/);
});
