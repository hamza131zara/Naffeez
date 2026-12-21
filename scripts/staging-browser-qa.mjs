import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const baseUrl = (process.env.STAGING_BASE_URL || "https://naffeez-staging.onrender.com").replace(/\/$/, "");
const outputDir = "artifacts/staging-browser-qa";
await mkdir(outputDir, { recursive: true });

const routes = [
  "/", "/shop", "/collections", "/new-arrivals", "/journal",
  "/about", "/contact", "/faqs", "/privacy", "/shipping-returns",
  "/size-guide", "/terms"
];
const fullMatrix = [320, 375, 768, 1024, 1440];
const report = {
  baseUrl,
  createdAt: new Date().toISOString(),
  routes: [],
  accessibility: [],
  horizontalOverflow: [],
  pageErrors: [],
  failedResponses: []
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 1,
  reducedMotion: "reduce"
});
const page = await context.newPage();
page.setDefaultTimeout(12000);
page.on("pageerror", (error) => report.pageErrors.push({ url: page.url(), message: error.message }));
page.on("response", (response) => {
  if (response.status() >= 500) {
    report.failedResponses.push({ url: response.url(), status: response.status() });
  }
});

async function visit(path, width) {
  await page.setViewportSize({ width, height: width <= 768 ? 812 : 900 });
  const url = baseUrl + path;
  let status = 0;
  let navigationError = null;
  try {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
    status = response?.status() || 0;
    await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(250);
  } catch (error) {
    navigationError = error instanceof Error ? error.message : String(error);
  }

  const layout = await page.evaluate(() => {
    const root = document.documentElement;
    const offenders = [...document.querySelectorAll("body *")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id || "",
          className: typeof element.className === "string" ? element.className.slice(0, 100) : "",
          right: Math.round(rect.right),
          width: Math.round(rect.width)
        };
      })
      .filter((element) => element.width > 0 && element.right > window.innerWidth + 1)
      .sort((a, b) => b.right - a.right)
      .slice(0, 8);
    return {
      viewportWidth: window.innerWidth,
      documentWidth: root.scrollWidth,
      documentHeight: root.scrollHeight,
      title: document.title,
      lang: root.lang || document.documentElement.getAttribute("lang") || "",
      hasMain: Boolean(document.querySelector("main")),
      hasH1: Boolean(document.querySelector("h1")),
      offenders
    };
  });

  report.routes.push({ path, width, status, navigationError, ...layout });
  if (status < 200 || status >= 400 || navigationError) {
    const filename = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
    await page.screenshot({ path: outputDir + "/" + filename + "-" + width + ".png", fullPage: true }).catch(() => undefined);
  }
  if (layout.documentWidth > width + 1) {
    report.horizontalOverflow.push({ path, width, documentWidth: layout.documentWidth, offenders: layout.offenders });
  }
}

for (const path of routes) {
  for (const width of [375, 1440]) await visit(path, width);
}
for (const path of ["/", "/shop"]) {
  for (const width of [320, 768, 1024]) await visit(path, width);
}

for (const path of ["/", "/shop", "/contact", "/account/login"]) {
  for (const width of [375, 1440]) {
    await visit(path, width);
    try {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze();
      report.accessibility.push({
        path,
        width,
        violations: results.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          helpUrl: violation.helpUrl,
          nodes: violation.nodes.slice(0, 12).map((node) => ({
            target: node.target,
            html: node.html.slice(0, 220),
            summary: node.failureSummary?.slice(0, 500) || ""
          }))
        })),
        passes: results.passes.length,
        incomplete: results.incomplete.length
      });
    } catch (error) {
      report.accessibility.push({
        path, width,
        scanError: error instanceof Error ? error.message : String(error)
      });
    }
  }
}

await browser.close();
await writeFile(outputDir + "/report.json", JSON.stringify(report, null, 2));

const violations = report.accessibility.flatMap((entry) => entry.violations || []);
const serious = violations.filter((entry) => entry.impact === "critical" || entry.impact === "serious");
const brokenRoutes = report.routes.filter((entry) => entry.status < 200 || entry.status >= 400 || entry.navigationError);
const hasOverflow = report.horizontalOverflow.length > 0;
const failedAccessibilityScans = report.accessibility.filter((entry) => Boolean(entry.scanError)).length;
console.log(JSON.stringify({
  routesVisited: report.routes.length,
  brokenRoutes: brokenRoutes.length,
  accessibilityScans: report.accessibility.length,
  failedAccessibilityScans,
  axeViolations: violations.length,
  seriousOrCriticalAxeViolations: serious.length,
  horizontalOverflowCases: report.horizontalOverflow.length,
  pageErrors: report.pageErrors.length,
  serverErrors: report.failedResponses.length,
  reportPath: outputDir + "/report.json"
}, null, 2));

if (brokenRoutes.length || failedAccessibilityScans || serious.length || hasOverflow || report.pageErrors.length || report.failedResponses.length) {
  console.error("Staging browser QA failed. Inspect the uploaded report and screenshots.");
  process.exitCode = 1;
} else {
  console.log("Staging browser QA passed with no serious/critical axe violations or horizontal overflow.");
}
