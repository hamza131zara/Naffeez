import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const baseUrl = (process.env.NAFFEEZ_QA_BASE_URL || "https://naffeezz.com").replace(/\/$/, "");
const outputDir = "artifacts/production-browser-qa";
await mkdir(outputDir, { recursive: true });

const routes = [
  "/", "/shop", "/collections", "/new-arrivals", "/journal",
  "/products/navy-weave-pattern-shirt",
  "/products/terracotta-plated-straight-trouser",
  "/cart", "/wishlist", "/account/login"
];

const report = {
  baseUrl,
  createdAt: new Date().toISOString(),
  routes: [],
  accessibility: [],
  clickTests: [],
  pageErrors: [],
  serverErrors: [],
  failedRequests: []
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 1,
  reducedMotion: "reduce"
});
const page = await context.newPage();
page.setDefaultTimeout(10000);

// Use a real touch-capable mobile context for tap tests, not only a narrow desktop viewport.
const mobileContext = await browser.newContext({
  viewport: { width: 375, height: 812 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 1,
  reducedMotion: "reduce"
});
const mobilePage = await mobileContext.newPage();
mobilePage.setDefaultTimeout(10000);
mobilePage.on("pageerror", (error) => report.pageErrors.push({ url: mobilePage.url(), message: error.message }));
mobilePage.on("requestfailed", (request) => {
  const reason = request.failure()?.errorText || "";
  if (!reason.includes("ERR_ABORTED")) report.failedRequests.push({ url: request.url(), reason });
});
mobilePage.on("response", (response) => {
  if (response.status() >= 500) report.serverErrors.push({ url: response.url(), status: response.status() });
});
await page.addInitScript(() => {
  window.__naffeezLcp = 0;
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) window.__naffeezLcp = last.startTime;
    });
    observer.observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    // LCP is optional in browsers without the entry type.
  }
});
page.on("pageerror", (error) => report.pageErrors.push({ url: page.url(), message: error.message }));
page.on("requestfailed", (request) => {
  const reason = request.failure()?.errorText || "";
  if (!reason.includes("ERR_ABORTED")) report.failedRequests.push({ url: request.url(), reason });
});
page.on("response", (response) => {
  if (response.status() >= 500) report.serverErrors.push({ url: response.url(), status: response.status() });
});

async function measureVisibleImages() {
  return page.evaluate(async () => {
    const all = [...document.images];
    const visible = all.filter((image) => {
      const rect = image.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight + 150;
    });
    await Promise.race([
      Promise.all(visible.map((image) => image.decode().catch(() => undefined))),
      new Promise((resolve) => window.setTimeout(resolve, 7000))
    ]);
    const nav = performance.getEntriesByType("navigation")[0];
    const imageResources = performance.getEntriesByType("resource")
      .filter((entry) => entry.name.includes("/_next/image"));
    return {
      imageElements: all.length,
      visibleImages: visible.length,
      visibleImagesLoaded: visible.filter((image) => image.complete && image.naturalWidth > 0).length,
      visibleImagesBroken: visible.filter((image) => image.complete && image.naturalWidth === 0).length,
      optimizedImageRequests: imageResources.length,
      optimizedImageKB: Math.round(imageResources.reduce((sum, entry) => sum + entry.transferSize, 0) / 1024),
      ttfbMs: nav ? Math.round(nav.responseStart - nav.startTime) : null,
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : null,
      loadEventMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
      largestContentfulPaintMs: Math.round(window.__naffeezLcp || 0)
    };
  });
}

async function visit(path, width) {
  await page.setViewportSize({ width, height: width <= 768 ? 812 : 900 });
  const started = Date.now();
  let status = 0;
  let navigationError = null;
  let networkIdle = false;
  try {
    const response = await page.goto(baseUrl + path, { waitUntil: "domcontentloaded", timeout: 90000 });
    status = response?.status() || 0;
    await page.waitForLoadState("networkidle", { timeout: 6000 }).then(() => { networkIdle = true; }).catch(() => undefined);
    await page.waitForTimeout(250);
  } catch (error) {
    navigationError = error instanceof Error ? error.message : String(error);
  }

  const layout = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    documentHeight: document.documentElement.scrollHeight,
    title: document.title,
    hasMain: Boolean(document.querySelector("main")),
    hasH1: Boolean(document.querySelector("h1"))
  })).catch(() => ({
    viewportWidth: width, documentWidth: width, documentHeight: 0,
    title: "", hasMain: false, hasH1: false
  }));
  const images = await measureVisibleImages().catch(() => ({
    imageElements: 0, visibleImages: 0, visibleImagesLoaded: 0,
    visibleImagesBroken: 0, optimizedImageRequests: 0, optimizedImageKB: 0,
    ttfbMs: null, domContentLoadedMs: null, loadEventMs: null,
    largestContentfulPaintMs: 0
  }));

  report.routes.push({
    path, width, status, navigationError, networkIdle,
    elapsedMs: Date.now() - started, ...layout, ...images
  });
  if (status < 200 || status >= 400 || navigationError || images.visibleImagesBroken > 0) {
    const filename = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
    await page.screenshot({ path: outputDir + "/" + filename + "-" + width + ".png", fullPage: true }).catch(() => undefined);
  }
}

async function clickTest(name, action) {
  try {
    const details = await action();
    report.clickTests.push({ name, passed: true, details: details ?? null });
  } catch (error) {
    report.clickTests.push({
      name, passed: false,
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

for (const path of routes) {
  for (const width of [375, 1440]) await visit(path, width);
}

await clickTest("Mobile navigation opens and navigates to Shop", async () => {
  await mobilePage.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  // Wait for the page's client-side handlers to hydrate before testing the tap.
  await mobilePage.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => undefined);
  await mobilePage.waitForTimeout(300);
  const toggle = mobilePage.locator(".menu-toggle");
  await toggle.waitFor({ state: "visible" });
  const before = await toggle.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    (window as any).__naffeezMenuTapEvents = { touchstart: 0, touchend: 0, pointerup: 0, click: 0 };
    for (const type of ["touchstart", "touchend", "pointerup", "click"]) {
      button.addEventListener(type, () => ((window as any).__naffeezMenuTapEvents[type] += 1));
    }
    return {
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      disabled: (button as HTMLButtonElement).disabled,
      pointerEvents: getComputedStyle(button).pointerEvents,
      targetClass: typeof target?.className === "string" ? target.className : target?.tagName
    };
  });
  await toggle.tap();
  const opened = await mobilePage.waitForFunction(
    () => document.querySelector(".menu-toggle")?.getAttribute("aria-expanded") === "true",
    null,
    { timeout: 5000 }
  ).then(() => true).catch(() => false);
  if (!opened) {
    const after = await mobilePage.evaluate(() => ({
      expanded: document.querySelector(".menu-toggle")?.getAttribute("aria-expanded"),
      menuMounted: Boolean(document.querySelector("#mobile-navigation")),
      events: (window as any).__naffeezMenuTapEvents,
      hitTarget: (() => {
        const button = document.querySelector(".menu-toggle");
        if (!button) return null;
        const rect = button.getBoundingClientRect();
        const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return typeof target?.className === "string" ? target.className : target?.tagName;
      })()
    }));
    throw new Error("Mobile menu did not open after touch: " + JSON.stringify({ before, after }));
  }
  const shopLink = mobilePage.locator("#mobile-navigation a[href='/shop']").first();
  await shopLink.tap();
  await mobilePage.waitForURL((url) => url.pathname === "/shop");
  return {
    url: mobilePage.url(),
    menuClosed: await toggle.getAttribute("aria-expanded") === "false",
    input: "touch",
    events: await mobilePage.evaluate(() => (window as any).__naffeezMenuTapEvents)
  };
});

await clickTest("Campaign pagination responds to touch", async () => {
  await mobilePage.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const dots = mobilePage.locator(".campaign-carousel__dot");
  if (await dots.count() < 2) return { skipped: "Only one campaign is published." };
  await dots.nth(1).tap();
  if (await dots.nth(1).getAttribute("aria-current") !== "true") throw new Error("Second campaign did not become active after touch.");
  return { activeCampaignIndex: 1, input: "touch" };
});

await clickTest("Product wishlist toggles", async () => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(baseUrl + "/shop", { waitUntil: "domcontentloaded", timeout: 90000 });
  const card = page.locator(".product-grid .product-card").first();
  const button = card.locator(".product-card__wishlist");
  await button.scrollIntoViewIfNeeded();
  await button.waitFor({ state: "visible" });
  await button.click();
  const added = await button.getAttribute("aria-pressed");
  await button.click();
  const removed = await button.getAttribute("aria-pressed");
  if (added !== "true" || removed !== "false") throw new Error("Wishlist button did not toggle on and off.");
  return { added, removed };
});

await clickTest("Product quick view opens and closes", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseUrl + "/shop", { waitUntil: "domcontentloaded", timeout: 90000 });
  const card = page.locator(".product-grid .product-card").first();
  await card.scrollIntoViewIfNeeded();
  await card.hover();
  const quickView = card.locator('button[aria-label^="Quick view"]');
  await quickView.scrollIntoViewIfNeeded();
  await quickView.waitFor({ state: "visible" });
  await quickView.click();
  const dialog = page.locator(".quick-view[role='dialog']");
  await dialog.waitFor({ state: "visible" });
  await dialog.locator('button[aria-label="Close quick view"]').click();
  await dialog.waitFor({ state: "detached" });
  return { opened: true, closed: true };
});

await clickTest("Product card opens the detail page and gallery controls work", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseUrl + "/shop", { waitUntil: "domcontentloaded", timeout: 90000 });
  const card = page.locator(".product-grid .product-card").first();
  const title = card.locator(".product-card__title");
  await title.scrollIntoViewIfNeeded();
  await title.click();
  await page.waitForURL(/\/products\/[^/]+/);
  const tile = page.locator(".product-gallery__tile").first();
  if (await tile.count()) {
    await tile.click();
    const dialog = page.locator(".product-lightbox__panel[role='dialog']");
    await dialog.waitFor({ state: "visible" });
    const next = dialog.locator('button[aria-label="Next media"]');
    if (await next.count()) await next.click();
    await dialog.locator('button[aria-label="Close gallery"]').click();
  }
  return { productUrl: page.url(), galleryOpened: await tile.count() > 0 };
});

await clickTest("Available size selection and Add to Bag respond", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseUrl + "/products/navy-weave-pattern-shirt", { waitUntil: "domcontentloaded", timeout: 90000 });
  const availableSize = page.locator(".product-size-options button.variant-option:not(:disabled)").first();
  await availableSize.waitFor({ state: "visible" });
  const sizeLabel = (await availableSize.locator("span").first().innerText()).trim();
  await availableSize.click();
  if (await availableSize.getAttribute("aria-pressed") !== "true") throw new Error("An available size was not selected.");
  const add = page.locator("button.add-to-bag");
  await add.waitFor({ state: "visible" });
  if (!(await add.isEnabled())) throw new Error("Add to Bag stayed disabled after selecting an in-stock size.");
  await add.click();
  await page.locator("#add-to-bag-feedback").getByText("Added to bag").waitFor({ state: "visible" });
  const saved = await page.evaluate((expectedSize) => {
    const lines = JSON.parse(localStorage.getItem("naffeez-cart-v1") || "[]");
    return Array.isArray(lines) && lines.some((line) => line.slug === "navy-weave-pattern-shirt" && line.sizeLabel === expectedSize);
  }, sizeLabel);
  await page.evaluate(() => localStorage.removeItem("naffeez-cart-v1"));
  if (!saved) throw new Error("The cart line was not saved in browser storage.");
  return { size: sizeLabel, cartSaved: saved };
});

await clickTest("Support chat opens and closes", async () => {
  await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const launcher = page.locator(".support-chat-launcher");
  await launcher.click();
  await page.locator("#naffeez-support-panel").waitFor({ state: "visible" });
  await page.locator("#naffeez-support-panel button[aria-label='Close support chat']").click();
  await page.locator("#naffeez-support-panel").waitFor({ state: "detached" });
  return { opened: true, closed: true };
});

for (const path of ["/", "/shop", "/products/navy-weave-pattern-shirt"]) {
  await page.goto(baseUrl + path, { waitUntil: "domcontentloaded", timeout: 90000 }).catch(() => undefined);
  try {
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    report.accessibility.push({
      path,
      violations: axe.violations.map((item) => ({
        id: item.id,
        impact: item.impact,
        help: item.help,
        nodes: item.nodes.slice(0, 8).map((node) => ({ target: node.target, summary: node.failureSummary?.slice(0, 300) || "" }))
      })),
      passes: axe.passes.length
    });
  } catch (error) {
    report.accessibility.push({ path, scanError: error instanceof Error ? error.message : String(error) });
  }
}

await mobileContext.close();
await browser.close();
await writeFile(outputDir + "/report.json", JSON.stringify(report, null, 2));

const requiredBrokenRoutes = report.routes.filter((entry) =>
  ["/", "/shop", "/products/navy-weave-pattern-shirt", "/products/terracotta-plated-straight-trouser"].includes(entry.path)
  && (entry.status < 200 || entry.status >= 400 || entry.navigationError)
);
const brokenImages = report.routes.filter((entry) => entry.visibleImagesBroken > 0);
const failedClicks = report.clickTests.filter((entry) => !entry.passed);
const seriousAxe = report.accessibility.flatMap((entry) => entry.violations || [])
  .filter((entry) => entry.impact === "critical" || entry.impact === "serious");

console.log(JSON.stringify({
  routesVisited: report.routes.length,
  requiredBrokenRoutes: requiredBrokenRoutes.length,
  routesWithBrokenVisibleImages: brokenImages.length,
  averageDomContentLoadedMs: Math.round(
    report.routes.reduce((sum, entry) => sum + (entry.domContentLoadedMs || 0), 0) / Math.max(1, report.routes.length)
  ),
  averageLcpMs: Math.round(
    report.routes.reduce((sum, entry) => sum + (entry.largestContentfulPaintMs || 0), 0) / Math.max(1, report.routes.length)
  ),
  optimizedImageRequests: report.routes.reduce((sum, entry) => sum + entry.optimizedImageRequests, 0),
  clickTests: report.clickTests.length,
  failedClickTests: failedClicks.length,
  axeViolations: report.accessibility.reduce((sum, entry) => sum + (entry.violations?.length || 0), 0),
  seriousOrCriticalAxeViolations: seriousAxe.length,
  pageErrors: report.pageErrors.length,
  serverErrors: report.serverErrors.length,
  reportPath: outputDir + "/report.json"
}, null, 2));

if (requiredBrokenRoutes.length || brokenImages.length || failedClicks.length || seriousAxe.length || report.pageErrors.length || report.serverErrors.length) {
  console.error("Production browser QA found issues. Inspect the uploaded report and screenshots.");
  process.exitCode = 1;
} else {
  console.log("Production browser QA passed.");
}
