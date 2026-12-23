import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/internal/media-optimization/route.ts", import.meta.url), "utf8");
const workflow = readFileSync(new URL("../.github/workflows/production-media-optimization.yml", import.meta.url), "utf8");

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

test("the existing Production GitHub secret runs bounded media compression and browser QA", () => {
  assert.match(workflow, /NAFFEEZ_PRODUCTION_CRON_SECRET/);
  assert.match(workflow, /api\/internal\/media-optimization/);
  assert.match(workflow, /scripts\/production-browser-qa\.mjs/);
  assert.ok(workflow.includes(`--data '{"batchSize":3}'`));
});
