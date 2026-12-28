import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const ci = read(".github/workflows/ci.yml");
const codeql = read(".github/workflows/codeql.yml");
const lockRelease = read(".github/workflows/lock-and-release.yml");
const dependabot = read(".github/dependabot.yml");
const license = read("LICENSE");
const readme = read("README.md");
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("CI tests both the default branch and the separate Production release-candidate branch", () => {
  assert.match(ci, /pull_request:[\s\S]*naffeez-production-release-candidate-\*/);
  assert.match(ci, /push:[\s\S]*naffeez-production-release-candidate-\*/);
  assert.match(ci, /npm ci --no-audit --no-fund/);
  assert.match(ci, /npm install --no-audit --no-fund/);
  assert.match(ci, /npm audit --audit-level=low/);
  assert.match(ci, /NEXT_PUBLIC_SITE_URL: https:\/\/naffeezz\.com/);
});

test("lint fails on any warning and package metadata points to the live store", () => {
  assert.match(packageJson.scripts.lint, /--max-warnings=0/);
  assert.equal(packageJson.homepage, "https://naffeezz.com");
  assert.equal(packageJson.repository.url, "git+https://github.com/hamza131zara/Naffeez.git");
  assert.equal(packageJson.bugs.url, "https://github.com/hamza131zara/Naffeez/issues");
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

test("the default-branch evidence workflow locks dependencies, audits runtime and development packages, and tests the exact lock", () => {
  assert.match(lockRelease, /npm install --package-lock-only --ignore-scripts/);
  assert.match(lockRelease, /npm ci --no-audit --no-fund/);
  assert.match(lockRelease, /npm audit --audit-level=low/);
  assert.doesNotMatch(lockRelease, /npm audit --omit=dev/);
  assert.match(lockRelease, /npm run lint/);
  assert.match(lockRelease, /npm run typecheck/);
  assert.match(lockRelease, /npm test/);
  assert.match(lockRelease, /npm run build/);
  assert.match(lockRelease, /sbom\/naffeez\.cdx\.json/);
  assert.match(lockRelease, /CycloneDX/);
  assert.match(lockRelease, /permissions:[\s\S]*contents: write/);
});

test("automated lockfile and SBOM refreshes use a protected PR flow instead of writing to main", () => {
  assert.match(ci, /workflow_dispatch:/);
  assert.match(codeql, /workflow_dispatch:/);
  assert.match(lockRelease, /actions: write/);
  assert.match(lockRelease, /pull-requests: write/);
  assert.match(lockRelease, /gh pr create/);
  assert.ok(lockRelease.includes("gh workflow run ci.yml"));
  assert.ok(lockRelease.includes("gh workflow run codeql.yml"));
  assert.ok(lockRelease.includes("automation/lockfile-sbom"));
  assert.ok(lockRelease.includes('TARGET_SHA="${GITHUB_SHA}"'));
  assert.ok(!lockRelease.includes("git push origin HEAD:main"));
});

test("the semantic source release is clearly not described as a Production deployment", () => {
  assert.match(lockRelease, /gh release create/);
  assert.match(lockRelease, /--prerelease/);
  assert.match(lockRelease, /not a Production deployment/);
  assert.match(lockRelease, /dedicated Production release-candidate branch/);
});

test("Dependabot configuration uses valid repository labels only", () => {
  assert.match(dependabot, /package-ecosystem: "npm"/);
  assert.match(dependabot, /package-ecosystem: "github-actions"/);
  assert.match(dependabot, /interval: "weekly"/);
  assert.doesNotMatch(dependabot, /^\s+labels:/m);
});

test("repository hardening keeps the Naffeez source proprietary", () => {
  assert.match(license, /PROPRIETARY LICENSE/);
  assert.match(license, /No open-source license is granted/);
  assert.match(readme, /Public visibility does not grant permission/);
  assert.match(readme, /sbom\/naffeez\.cdx\.json/);
});

test("production Zod is on the patched release and ESLint satisfies Next.js plugin peer ranges", () => {
  const [major, minor, patch] = packageJson.dependencies.zod.split(".").map(Number);
  const zodIsPatched = major > 4 || (major === 4 && (minor > 6 || (minor === 6 && patch >= 6)));
  assert.ok(zodIsPatched, "zod must be 4.6.6 or newer to resolve GHSA-mrhx-c7xc-m3w5");
  assert.equal(packageJson.devDependencies.eslint, "9.39.5");
});
