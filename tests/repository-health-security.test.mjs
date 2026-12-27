import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const ci = read(".github/workflows/ci.yml");
const codeql = read(".github/workflows/codeql.yml");
const lockRelease = read(".github/workflows/lock-and-release.yml");
const license = read("LICENSE");
const readme = read("README.md");

test("CI tests both the default branch and the separate Production release-candidate branch", () => {
  assert.match(ci, /pull_request:[\s\S]*naffeez-production-release-candidate-\*/);
  assert.match(ci, /push:[\s\S]*naffeez-production-release-candidate-\*/);
  assert.match(ci, /npm ci --no-audit --no-fund/);
  assert.match(ci, /npm install --no-audit --no-fund/);
  assert.match(ci, /NEXT_PUBLIC_SITE_URL: https:\/\/naffeezz\.com/);
});

test("CodeQL scans application code and GitHub Actions with least privilege and SHA-pinned actions", () => {
  assert.match(codeql, /javascript-typescript, actions/);
  assert.match(codeql, /security-extended/);
  assert.match(codeql, /security-events: write/);
  assert.match(codeql, /contents: read/);
  assert.match(codeql, /codeql-action\/init@[0-9a-f]{40}/);
  assert.match(codeql, /codeql-action\/analyze@[0-9a-f]{40}/);
  assert.doesNotMatch(codeql, /uses: github\/codeql-action\/(?:init|analyze)@v\d/);
});

test("the default-branch evidence workflow locks dependencies, audits production packages and tests the exact lock", () => {
  assert.match(lockRelease, /npm install --package-lock-only --ignore-scripts/);
  assert.match(lockRelease, /npm ci --no-audit --no-fund/);
  assert.match(lockRelease, /npm audit --omit=dev/);
  assert.match(lockRelease, /npm run lint/);
  assert.match(lockRelease, /npm run typecheck/);
  assert.match(lockRelease, /npm test/);
  assert.match(lockRelease, /npm run build/);
  assert.match(lockRelease, /sbom\/naffeez\.cdx\.json/);
  assert.match(lockRelease, /CycloneDX/);
  assert.match(lockRelease, /permissions:[\s\S]*contents: write/);
});

test("the semantic source release is clearly not described as a Production deployment", () => {
  assert.match(lockRelease, /gh release create/);
  assert.match(lockRelease, /--prerelease/);
  assert.match(lockRelease, /not a Production deployment/);
  assert.match(lockRelease, /dedicated Production release-candidate branch/);
});

test("repository hardening keeps the Naffeez source proprietary", () => {
  assert.match(license, /PROPRIETARY LICENSE/);
  assert.match(license, /No open-source license is granted/);
  assert.match(readme, /Public visibility does not grant permission/);
  assert.match(readme, /sbom\/naffeez\.cdx\.json/);
});
