import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const baseUrl = (process.env.NAFFEEZ_QA_BASE_URL || "https://naffeezz.com").replace(/\/$/, "");
const outputDir = "artifacts/production-browser-qa";
await mkdir(outputDir, { recursive: true });

const routes = [
  "/", "/shop", "/collections", "/new-arrivals", "/journal",
  "/about", "/contact", "/faqs", "/privacy", "/shipping-returns", "/terms", "/size-guide",
  "/products/navy-weave-pattern-shirt",
  "/products/terracotta-plated-straight-trouser",
  "/cart", "/checkout", "/compare", "/wishlist",
  "/account", "/account/login", "/account/signup", "/account/forgot-password",
  "/account/recovery", "/account/reset-password"
];

const responsiveWidths = [320, 375, 768, 1024, 1440];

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

// Render's free Production instance can be asleep between visits. Warm its
// health endpoint before measuring storefront routes, and retry transient 502/503
// responses so a cold start is not reported as a broken customer route.
async function waitForProductionReady() {
  const started = Date.now();
  let lastStatus = 0;
  let lastError = "";
  while (Date.now() - started < 90000) {
    try {
      const response = await page.request.get(baseUrl + "/api/health", { timeout: 12000 });
      lastStatus = response.status();
      if (response.ok()) {
        const payload = await response.json().catch(() => null);
        if (payload?.status === "ok") {
          await page.waitForTimeout(1000);
          return { status: lastStatus, elapsedMs: Date.now() - started };
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await page.waitForTimeout(2000);
  }
  throw new Error("Production health endpoint did not become ready within 90 seconds. Last status: " + lastStatus + ". " + lastError);
}

async function gotoWithRetry(targetPage, url, options = {}) {
  const started = Date.now();
  let response = null;
  let lastError = "";
  while (Date.now() - started < 90000) {
    try {
      response = await targetPage.goto(url, { waitUntil: "domcontentloaded", timeout: 20000, ...options });
      const status = response?.status() || 0;
      if (status !== 502 && status !== 503 && status !== 504) return response;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await targetPage.waitForTimeout(2000);
  }
  if (response) return response;
  throw new Error(lastError || "Navigation did not complete within 90 seconds.");
}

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
    const response = await gotoWithRetry(page, baseUrl + path);
    status = response?.status() || 0;
    await page.waitForLoadState("networkidle", { timeout: 6000 }).then(() => { networkIdle = true; }).catch(() => undefined);
    await page.waitForTimeout(250);
  } catch (error) {
    navigationError = error instanceof Error ? error.message : String(error);
  }

  const layout = await page.evaluate(() => {
    const documentWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body?.scrollWidth || 0
    );
    return {
      viewportWidth: window.innerWidth,
      documentWidth,
      horizontalOverflowPx: Math.max(0, documentWidth - window.innerWidth),
      documentHeight: document.documentElement.scrollHeight,
      title: document.title,
      hasMain: Boolean(document.querySelector("main")),
      hasH1: Boolean(document.querySelector("h1"))
    };
  }).catch(() => ({
    viewportWidth: width, documentWidth: width, horizontalOverflowPx: 0,
    documentHeight: 0, title: "", hasMain: false, hasH1: false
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
  if (status < 200 || status >= 400 || navigationError || images.visibleImagesBroken > 0 || layout.horizontalOverflowPx > 2) {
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

const productionReadiness = await waitForProductionReady();
console.log(JSON.stringify({ productionReady: productionReadiness }));

for (const path of routes) {
  for (const width of responsiveWidths) await visit(path, width);
}

await clickTest("Production favicon and app manifest resolve", async () => {
  await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const metadata = await page.evaluate(() => ({
    iconHref: document.querySelector('link[rel~="icon"]')?.getAttribute("href") || "",
    manifestHref: document.querySelector('link[rel="manifest"]')?.getAttribute("href") || ""
  }));
  if (!metadata.iconHref || !metadata.manifestHref) throw new Error("Browser favicon or web manifest link is missing.");
  const faviconResponse = await page.request.get(new URL(metadata.iconHref, baseUrl).toString());
  if (!faviconResponse.ok()) throw new Error("Favicon returned HTTP " + faviconResponse.status());
  const manifestResponse = await page.request.get(new URL(metadata.manifestHref, baseUrl).toString());
  if (!manifestResponse.ok()) throw new Error("Web manifest returned HTTP " + manifestResponse.status());
  const manifest = await manifestResponse.json();
  const icon = manifest.icons?.find((item) => item.src === "/naffeez-icon.svg");
  if (!icon) throw new Error("The installed-app manifest does not reference /naffeez-icon.svg.");
  const appIconResponse = await page.request.get(new URL(icon.src, baseUrl).toString());
  if (!appIconResponse.ok()) throw new Error("Manifest icon returned HTTP " + appIconResponse.status());
  return {
    browserFavicon: metadata.iconHref,
    faviconStatus: faviconResponse.status(),
    manifestStatus: manifestResponse.status(),
    appIcon: icon.src,
    appIconStatus: appIconResponse.status()
  };
});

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
    window.__naffeezMenuTapEvents = { touchstart: 0, touchend: 0, pointerup: 0, click: 0 };
    for (const type of ["touchstart", "touchend", "pointerup", "click"]) {
      button.addEventListener(type, () => (window.__naffeezMenuTapEvents[type] += 1));
    }
    return {
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      disabled: Boolean(button.disabled),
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
      events: window.__naffeezMenuTapEvents,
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
    events: await mobilePage.evaluate(() => window.__naffeezMenuTapEvents)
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
  await page.evaluate(() => {
    localStorage.removeItem("naffeez-wishlist");
    window.dispatchEvent(new Event("naffeez:wishlist-updated"));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const card = page.locator(".product-grid .product-card").first();
  const button = card.locator(".product-card__wishlist");
  await button.scrollIntoViewIfNeeded();
  await button.waitFor({ state: "visible" });
  await button.click();
  await page.waitForFunction(
    () => document.querySelector(".product-grid .product-card .product-card__wishlist")?.getAttribute("aria-pressed") === "true",
    null,
    { timeout: 5000 }
  );
  const added = await button.getAttribute("aria-pressed");
  await button.click();
  await page.waitForFunction(
    () => document.querySelector(".product-grid .product-card .product-card__wishlist")?.getAttribute("aria-pressed") === "false",
    null,
    { timeout: 5000 }
  );
  const removed = await button.getAttribute("aria-pressed");
  if (added !== "true" || removed !== "false") throw new Error("Wishlist button did not toggle on and off.");
  return { added, removed };
});

await clickTest("Guest wishlist updates the header count", async () => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(baseUrl + "/shop", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.evaluate(() => {
    localStorage.removeItem("naffeez-wishlist");
    window.dispatchEvent(new Event("naffeez:wishlist-updated"));
  });
  const card = page.locator(".product-grid .product-card").first();
  const button = card.locator(".product-card__wishlist");
  await button.waitFor({ state: "visible" });
  await button.click();
  const link = page.locator('a[href="/wishlist"]');
  const badge = link.locator(".header-action__count");
  await badge.waitFor({ state: "visible" });
  const countAfterAdd = (await badge.innerText()).trim();
  const labelAfterAdd = await link.getAttribute("aria-label");
  await button.click();
  await badge.waitFor({ state: "detached" });
  await page.evaluate(() => {
    localStorage.removeItem("naffeez-wishlist");
    window.dispatchEvent(new Event("naffeez:wishlist-updated"));
  });
  if (countAfterAdd !== "1" || !labelAfterAdd?.includes("1 saved")) {
    throw new Error("Wishlist badge did not show one saved item.");
  }
  return { countAfterAdd, labelAfterAdd, cleared: true };
});

await clickTest("Mobile guest wishlist button is visible and updates the navbar", async () => {
  await mobilePage.goto(baseUrl + "/shop", { waitUntil: "domcontentloaded", timeout: 90000 });
  // Wait for the mobile client components and their same-tab storage listeners to hydrate.
  await mobilePage.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => undefined);
  const wishlistLink = mobilePage.locator('.site-header .header-actions a.header-action--counted[href="/wishlist"]');
  await wishlistLink.waitFor({ state: "visible" });
  await mobilePage.evaluate(() => {
    localStorage.removeItem("naffeez-wishlist");
    window.dispatchEvent(new Event("naffeez:wishlist-updated"));
  });
  await mobilePage.waitForFunction(() => {
    const link = document.querySelector('.site-header .header-actions a.header-action--counted[href="/wishlist"]');
    return link?.getAttribute("aria-label") === "Wishlist";
  }, null, { timeout: 10000 });

  const card = mobilePage.locator(".product-grid .product-card").first();
  const button = card.locator(".product-card__wishlist");
  await button.waitFor({ state: "visible" });
  await button.tap();
  await mobilePage.waitForFunction(() => {
    const link = document.querySelector('.site-header .header-actions a.header-action--counted[href="/wishlist"]');
    const badge = link?.querySelector(".header-action__count");
    return link?.getAttribute("aria-label") === "Wishlist, 1 saved item"
      && badge?.textContent?.trim() === "1";
  }, null, { timeout: 15000 });
  const badge = wishlistLink.locator(".header-action__count");
  const count = (await badge.innerText()).trim();

  await button.tap();
  await mobilePage.waitForFunction(() => {
    const link = document.querySelector('.site-header .header-actions a.header-action--counted[href="/wishlist"]');
    return link?.getAttribute("aria-label") === "Wishlist"
      && !link.querySelector(".header-action__count");
  }, null, { timeout: 15000 });
  await mobilePage.evaluate(() => {
    localStorage.removeItem("naffeez-wishlist");
    window.dispatchEvent(new Event("naffeez:wishlist-updated"));
  });
  if (count !== "1") throw new Error("Mobile wishlist tap did not update the navbar badge.");
  return { count, input: "touch", cleared: true };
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

await clickTest("Product detail gallery opens and 200 percent zoom toggles", async () => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Use a known Production product with gallery media so this check cannot
  // silently pass against a first catalogue card that has no gallery images.
  await page.goto(baseUrl + "/products/navy-weave-pattern-shirt", { waitUntil: "domcontentloaded", timeout: 90000 });
  const tiles = page.locator(".product-gallery__tile");
  const tileCount = await tiles.count();
  if (tileCount < 1) throw new Error("The known image-rich product has no visible product gallery tiles.");
  await tiles.first().click();

  const dialog = page.locator(".product-lightbox__panel[role='dialog']");
  await dialog.waitFor({ state: "visible" });
  const zoom = dialog.locator(".product-lightbox__zoom-button");
  await zoom.waitFor({ state: "visible" });
  if (await zoom.getAttribute("aria-pressed") !== "false") {
    throw new Error("The gallery did not open in the fitted 100 percent state.");
  }

  await zoom.click();
  if (await zoom.getAttribute("aria-pressed") !== "true") {
    throw new Error("Clicking the gallery zoom control did not activate 200 percent zoom.");
  }
  const zoomLabel = await zoom.getAttribute("aria-label");
  if (zoomLabel !== "Fit image to screen at 100 percent") {
    throw new Error("The zoom control did not announce the 100 percent reset action.");
  }

  await zoom.click();
  if (await zoom.getAttribute("aria-pressed") !== "false") {
    throw new Error("The gallery zoom control did not reset to 100 percent.");
  }

  const nextButton = dialog.locator('button[aria-label="Next media"]');
  if (await nextButton.count()) await nextButton.click();
  await dialog.locator('button[aria-label="Close gallery"]').click();
  await dialog.waitFor({ state: "detached" });

  return { productUrl: page.url(), galleryOpened: true, galleryTiles: tileCount, zoomedTo200Percent: true, resetTo100Percent: true };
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
  const bagBadge = page.locator('a[href="/cart"] .header-action__count');
  await bagBadge.waitFor({ state: "visible" });
  const bagCount = (await bagBadge.innerText()).trim();
  const bagLabel = await page.locator('a[href="/cart"]').getAttribute("aria-label");
  const saved = await page.evaluate((expectedSize) => {
    const lines = JSON.parse(localStorage.getItem("naffeez-cart-v1") || "[]");
    return Array.isArray(lines) && lines.some((line) => line.slug === "navy-weave-pattern-shirt" && line.sizeLabel === expectedSize);
  }, sizeLabel);
  await page.evaluate(() => {
    localStorage.removeItem("naffeez-cart-v1");
    window.dispatchEvent(new Event("naffeez:cart-updated"));
  });
  if (!saved) throw new Error("The cart line was not saved in browser storage.");
  if (bagCount !== "1" || !bagLabel?.includes("1 item")) throw new Error("The bag badge did not show one item.");
  return { size: sizeLabel, cartSaved: saved, bagCount, bagLabel };
});

await clickTest("New Arrivals carousel is present, placed correctly and navigable", async () => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const section = page.locator(".homepage-new-arrivals");
  await section.waitFor({ state: "visible" });
  const viewport = section.locator('[aria-label="New arrivals product carousel"]');
  await viewport.waitFor({ state: "visible" });
  const controls = section.locator(".product-carousel__controls");
  await controls.waitFor({ state: "visible" });
  const track = section.locator(".product-carousel__track");
  const repeatedItems = await track.locator(":scope > .product-carousel__item").count();
  if (repeatedItems < 6) throw new Error("New Arrivals did not render as a looping carousel for the available catalog.");
  const placement = await page.evaluate(() => {
    const arrivals = document.querySelector(".homepage-new-arrivals");
    const about = document.querySelector(".homepage-community");
    return Boolean(arrivals && about && (arrivals.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  if (!placement) throw new Error("New Arrivals is not placed before the About section.");
  const before = await track.getAttribute("style");
  await controls.locator('button[aria-label="Next products"]').click();
  await page.waitForFunction((previous) => {
    const element = document.querySelector(".homepage-new-arrivals .product-carousel__track");
    return Boolean(element && element.getAttribute("style") !== previous);
  }, before, { timeout: 5000 });
  return { repeatedItems, before, after: await track.getAttribute("style"), beforeAboutSection: placement };
});

await clickTest("Full-viewport homepage banner remains fully visible on phones, tablets and desktop", async () => {
  await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => undefined);
  const dimensions = [[320, 568], [375, 812], [768, 1024], [1024, 768], [1440, 900]];
  const measurements = [];

  for (const [width, height] of dimensions) {
    await page.setViewportSize({ width, height });
    const image = page.locator(".homepage-full-banner__image");
    const backdrop = page.locator(".homepage-full-banner__backdrop");
    await image.waitFor({ state: "visible", timeout: 10000 });
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((element) => element.decode());
    await backdrop.evaluate((element) => element.decode());
    await page.screenshot({
      path: outputDir + "/full-viewport-banner-" + width + "x" + height + ".png",
      fullPage: false
    });
    const result = await page.evaluate(() => {
      const banner = document.querySelector(".homepage-full-banner");
      const image = banner?.querySelector(".homepage-full-banner__image");
      const backdrop = banner?.querySelector(".homepage-full-banner__backdrop");
      if (!banner || !image || !backdrop) return null;
      const rect = banner.getBoundingClientRect();
      const imageStyle = getComputedStyle(image);
      const backdropStyle = getComputedStyle(backdrop);
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        bannerWidth: Math.round(rect.width),
        bannerHeight: Math.round(rect.height),
        objectFit: imageStyle.objectFit,
        objectPosition: imageStyle.objectPosition,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        imageLoaded: image.complete && image.naturalWidth > 0,
        backdropLoaded: backdrop.complete && backdrop.naturalWidth > 0,
        backdropFilter: backdropStyle.filter
      };
    });
    if (!result) throw new Error("Full-viewport homepage banner or responsive image layers are missing.");
    if (!result.imageLoaded || !result.backdropLoaded) {
      throw new Error("Full-viewport banner image did not load at " + width + "px: " + JSON.stringify(result));
    }
    if (result.bannerWidth < width - 2 || result.bannerHeight < height - 2) {
      throw new Error("Full-viewport banner does not cover the viewport at " + width + "px: " + JSON.stringify(result));
    }
    const expectedFit = width <= 1024 ? "contain" : "cover";
    if (result.objectFit !== expectedFit) {
      throw new Error("Full-viewport banner uses " + result.objectFit + " instead of " + expectedFit + " at " + width + "px: " + JSON.stringify(result));
    }
    if (width <= 1024 && !result.backdropFilter.includes("blur")) {
      throw new Error("Responsive banner backdrop is missing its full-bleed fill treatment at " + width + "px.");
    }
    measurements.push(result);
  }
  return { viewportsChecked: measurements.map((entry) => [entry.viewportWidth, entry.viewportHeight]), measurements };
});

await clickTest("Mobile homepage voucher, carousel links and product actions fit common phone widths", async () => {
  await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => undefined);
  const measurements = [];

  for (const width of [320, 360, 375, 390, 414, 430]) {
    await page.setViewportSize({ width, height: 812 });
    await page.waitForTimeout(120);
    const result = await page.evaluate(() => {
      const docWidth = Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth || 0);
      const voucher = document.querySelector(".homepage-voucher-banner");
      const mark = voucher?.querySelector(".homepage-voucher-banner__mark");
      const copy = voucher?.querySelector(".homepage-voucher-banner__copy");
      const markRect = mark?.getBoundingClientRect();
      const copyRect = copy?.getBoundingClientRect();
      const selected = document.querySelector(".homepage-selected-pieces");
      const arrivals = document.querySelector(".homepage-new-arrivals");
      const sections = [selected, arrivals].filter(Boolean).map((section) => {
        const link = section.querySelector(".section-heading .text-link");
        const controls = section.querySelector(".product-carousel__controls");
        const expectedText = section.classList.contains("homepage-new-arrivals")
          ? "View all New Arrivals ↗"
          : "View all Top Selling ↗";
        if (!link || !controls) {
          return {
            hasLink: Boolean(link),
            hasControls: Boolean(controls),
            expectedText,
            actualText: link?.textContent?.replace(/\s+/g, " ").trim() || "",
            href: link?.getAttribute("href") || "",
            rightEdgeDelta: null
          };
        }
        const linkRect = link.getBoundingClientRect();
        const controlsRect = controls.getBoundingClientRect();
        return {
          hasLink: true,
          hasControls: true,
          expectedText,
          actualText: (link.textContent || "").replace(/\s+/g, " ").trim(),
          href: link.getAttribute("href") || "",
          rightEdgeDelta: Math.abs(linkRect.right - controlsRect.right),
          linkRight: Math.round(linkRect.right),
          controlsRight: Math.round(controlsRect.right)
        };
      });
      const card = document.querySelector(".product-card");
      const media = card?.querySelector(".product-card__media");
      const heart = card?.querySelector(".product-card__wishlist");
      const quickView = card?.querySelector('.product-card__hover-actions button[aria-label^="Quick view"]');
      const mediaRect = media?.getBoundingClientRect();
      const heartRect = heart?.getBoundingClientRect();
      const quickRect = quickView?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        documentWidth: docWidth,
        horizontalOverflowPx: Math.max(0, docWidth - window.innerWidth),
        voucherMarkOverlapsCopy: Boolean(markRect && copyRect && markRect.right > copyRect.left + 2 && markRect.bottom > copyRect.top + 2),
        voucherMarkContained: Boolean(!markRect || (markRect.left >= 0 && markRect.right <= window.innerWidth + 2)),
        carouselAlignments: sections,
        heartQuickViewTopDelta: heartRect && quickRect ? Math.abs(heartRect.top - quickRect.top) : null,
        productActionsContained: Boolean(!mediaRect || (!heartRect || (heartRect.left >= mediaRect.left - 1 && heartRect.right <= mediaRect.right + 1)) && (!quickRect || (quickRect.left >= mediaRect.left - 1 && quickRect.right <= mediaRect.right + 1))),
        heartTarget: heartRect ? { width: heartRect.width, height: heartRect.height } : null,
        quickViewTarget: quickRect ? { width: quickRect.width, height: quickRect.height } : null
      };
    });

    if (result.horizontalOverflowPx > 2) {
      throw new Error("Horizontal page overflow at " + width + "px: " + JSON.stringify(result));
    }
    if (result.voucherMarkOverlapsCopy || !result.voucherMarkContained) {
      throw new Error("Homepage voucher mark overlaps the copy or leaves the viewport at " + width + "px: " + JSON.stringify(result));
    }
    for (const alignment of result.carouselAlignments) {
      if (!alignment.hasLink || !alignment.hasControls) {
        throw new Error("Carousel View All link or navigation controls are missing at " + width + "px: " + JSON.stringify(result));
      }
      if (alignment.actualText !== alignment.expectedText) {
        throw new Error("Carousel View All text does not match the requested label at " + width + "px: " + JSON.stringify(alignment));
      }
      if (alignment.href !== "/shop") {
        throw new Error("Carousel View All link does not lead to /shop at " + width + "px: " + JSON.stringify(alignment));
      }
      if (alignment.rightEdgeDelta > 3) {
        throw new Error("Carousel View All link is not right-aligned with its arrows at " + width + "px: " + JSON.stringify(result));
      }
    }
    if (result.heartQuickViewTopDelta !== null && result.heartQuickViewTopDelta > 3) {
      throw new Error("Product heart and Quick View controls are not aligned at " + width + "px: " + JSON.stringify(result));
    }
    if (!result.productActionsContained) {
      throw new Error("A product-card action is outside its image at " + width + "px: " + JSON.stringify(result));
    }
    if (result.heartTarget && (result.heartTarget.width < 40 || result.heartTarget.height < 40)) {
      throw new Error("The wishlist touch target is smaller than 40px at " + width + "px.");
    }
    if (result.quickViewTarget && (result.quickViewTarget.width < 40 || result.quickViewTarget.height < 40)) {
      throw new Error("The Quick View touch target is smaller than 40px at " + width + "px.");
    }
    measurements.push(result);
  }

  return { widthsChecked: measurements.map((item) => item.viewportWidth), measurements };
});

await clickTest("Mobile support chat stays within short and standard viewports", async () => {
  await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const measurements = [];

  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height });
    const launcher = page.locator(".support-chat-launcher");
    await launcher.click();
    const panel = page.locator("#naffeez-support-panel");
    await panel.waitFor({ state: "visible" });
    await page.waitForTimeout(100);
    const result = await page.evaluate(() => {
      const panel = document.querySelector(".support-chat-panel");
      const form = panel?.querySelector(".support-chat-panel__form");
      const input = form?.querySelector("input");
      const submit = form?.querySelector('button[type="submit"]');
      const rect = panel?.getBoundingClientRect();
      const inputRect = input?.getBoundingClientRect();
      const submitRect = submit?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        panel: rect ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height } : null,
        inputVisible: Boolean(inputRect && inputRect.width > 0 && inputRect.height > 0 && rect && inputRect.top >= rect.top && inputRect.bottom <= rect.bottom),
        submitVisible: Boolean(submitRect && submitRect.width > 0 && submitRect.height > 0 && rect && submitRect.top >= rect.top && submitRect.bottom <= rect.bottom)
      };
    });
    if (!result.panel || result.panel.left < -1 || result.panel.right > width + 1 || result.panel.top < -1 || result.panel.bottom > height + 1 || !result.inputVisible || !result.submitVisible) {
      throw new Error("Support chat exceeds the visible viewport or hides its message form at " + width + "x" + height + ": " + JSON.stringify(result));
    }
    measurements.push(result);
    await panel.locator("button[aria-label='Close support chat']").click();
    await panel.waitFor({ state: "detached" });
  }

  return { viewportsChecked: measurements, allChatControlsVisible: true };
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
    // Product detail content can be streamed after DOMContentLoaded. Let the page
    // settle and wait for its visible heading before running the accessibility scan.
    await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => undefined);
    await page.locator("h1").first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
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
const brokenRoutes = report.routes.filter((entry) => entry.status < 200 || entry.status >= 400 || entry.navigationError);
const responsiveOverflows = report.routes.filter((entry) => entry.horizontalOverflowPx > 2);
const brokenImages = report.routes.filter((entry) => entry.visibleImagesBroken > 0);
const failedClicks = report.clickTests.filter((entry) => !entry.passed);
const seriousAxe = report.accessibility.flatMap((entry) => entry.violations || [])
  .filter((entry) => entry.impact === "critical" || entry.impact === "serious");

console.log(JSON.stringify({
  routesVisited: report.routes.length,
  viewportWidthsChecked: [...new Set(report.routes.map((entry) => entry.width))],
  brokenRoutes: brokenRoutes.length,
  requiredBrokenRoutes: requiredBrokenRoutes.length,
  routesWithHorizontalOverflow: responsiveOverflows.length,
  maxHorizontalOverflowPx: Math.max(0, ...report.routes.map((entry) => entry.horizontalOverflowPx || 0)),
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

if (brokenRoutes.length || requiredBrokenRoutes.length || responsiveOverflows.length || brokenImages.length || failedClicks.length || seriousAxe.length || report.pageErrors.length || report.serverErrors.length) {
  console.error("Production browser QA found issues. Inspect the uploaded report and screenshots.");
  process.exitCode = 1;
} else {
  console.log("Production browser QA passed.");
}
