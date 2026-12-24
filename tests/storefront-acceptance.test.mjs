import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const css = source("src/app/globals.css");
const layout = source("src/app/layout.tsx");
const header = source("src/components/store-header.tsx");
const navigationConfig = source("src/lib/storefront/navigation.ts");
const theme = source("src/components/theme-toggle.tsx");
const searchForm = source("src/components/catalog-search-form.tsx");
const shop = source("src/app/shop/page.tsx");
const footer = source("src/components/store-footer.tsx");
const supportChat = source("src/app/api/support/chat/route.ts");
const contactRoute = source("src/app/api/support/contact/route.ts");
const home = source("src/app/page.tsx");
const heroCarousel = source("src/components/hero-campaign-carousel.tsx");

test("shared width tokens are declared for Light and inherited by Dark", () => {
  const lightStart = css.indexOf(":root {");
  const darkStart = css.indexOf(':root[data-theme="dark"]');
  const globalStart = css.indexOf("* { box-sizing");
  const light = css.slice(lightStart, darkStart);
  const dark = css.slice(darkStart, globalStart);
  assert.match(light, /--container:\s*1440px/);
  assert.match(light, /--page-gutter:/);
  assert.match(light, /--section-space:/);
  assert.doesNotMatch(dark, /--container|--page-gutter|--section-space/);
});

test("hero is full bleed, viewport height, flush below the header and has no starfield", () => {
  assert.match(css, /\.hero \{ width: 100%; max-width: none; min-height: 100vh;/);
  assert.match(css, /\.hero__media \{ min-width: 0; min-height: 100vh;/);
  assert.match(css, /\.hero__media::before, \.hero__media::after \{ content: none !important;/);
  assert.doesNotMatch(css, /Subtle starfield, deliberately scoped to the hero campaign media/);
  assert.match(css, /\.announcement-bar::before/);
});

test("homepage campaign accepts optional video, poster and image assets", () => {
  assert.match(home, /NEXT_PUBLIC_HERO_VIDEO_URL/);
  assert.match(home, /NEXT_PUBLIC_HERO_POSTER_URL/);
  assert.match(home, /NEXT_PUBLIC_HERO_IMAGE_URL/);
  assert.match(heroCarousel, /autoPlay[\s\S]*muted[\s\S]*playsInline/);
  assert.match(heroCarousel, /poster=\{poster/);
  assert.match(heroCarousel, /onEnded=\{advanceToNext\}/);
  assert.match(heroCarousel, /Choose a campaign/);
  assert.doesNotMatch(heroCarousel, /Previous campaign|Next campaign|Pause campaign carousel|Play campaign carousel/);
  assert.doesNotMatch(heroCarousel, /\n\s*loop\s*\n/);
  assert.match(home, /safePublicVideoUrl/);
  assert.match(heroCarousel, /poster=\{poster/);


});

test("font files are loaded and the approved responsive type scale is applied", () => {
  assert.match(layout, /family=DM\+Sans/);
  assert.match(layout, /family=Plus\+Jakarta\+Sans/);
  assert.match(css, /\.desktop-nav \{ font-size: 14px; font-weight: 700;[^}]*text-transform: uppercase;/);
  assert.match(css, /\.mobile-nav a \{ font-size: 16px; font-weight: 700;/);
  assert.match(css, /\.hero__copy h1 \{ font-size: clamp\(48px, 4\.2vw, 56px\);/);
  assert.match(css, /\.section-heading h2, \.page-title \{ font-size: clamp\(28px, 2\.6vw, 32px\);/);
  assert.match(css, /\.product-card__title \{ font-size: 16px; font-weight: 600;/);
  assert.match(css, /\.cart-line__details > a \{ font-size: 15px; font-weight: 600;/);
  assert.match(css, /\.cart-summary > div \{ font-size: 14px; line-height: 1\.5;/);
  assert.match(css, /@media \(max-width: 767px\)[\s\S]*?main p:not\(\.eyebrow\) \{ font-size: 15px;/);
  assert.match(css, /\.wordmark, \.wordmark--footer \{ font-family: "Space Grotesk"/);
});

test("theme is restricted to Light/Dark and uses a monochrome, hydration-safe animated switch", () => {
  assert.match(layout, /saved === "dark" \? "dark" : "light"/);
  assert.match(theme, /document\.documentElement\.dataset\.theme === "dark"/);
  assert.match(theme, /try \{[\s\S]*localStorage\.getItem/);
  assert.match(theme, /try \{[\s\S]*localStorage\.setItem/);
  assert.match(css, /:root\[data-theme="dark"\] \.theme-toggle__track/);
  assert.match(css, /background: linear-gradient\(110deg, #252525, #3a3a3a\)/);
  assert.match(css, /\.theme-toggle:not\(\[data-ready="true"\]\) \*/);
  assert.match(css, /--theme-shift: 32px/);
  assert.match(css, /--theme-shift: 26px/);
  assert.match(css, /--theme-shift: 20px/);
});

test("navigation has distinct Shop, Collections and New Arrivals destinations and uses SVG icons", () => {
  assert.match(navigationConfig, /label: "Shop", href: "\/shop"/);
  assert.match(navigationConfig, /label: "Collections", href: "\/collections"/);
  assert.match(navigationConfig, /label: "New Arrivals", href: "\/new-arrivals"/);
  assert.match(header, /<StoreIcon name="search"/);
  assert.match(header, /<StoreIcon name="user"/);
  assert.match(header, /<StoreIcon name="heart"/);
  assert.match(header, /<StoreIcon name="bag"/);
  assert.match(header, /visibleNavigation\.map/);
  assert.match(header, /aria-label="Naffeez home">NAFFEEZ/);
  assert.ok(footer.includes('className="wordmark wordmark--footer" href="/">NAFFEEZ'));
});

test("header search opens a focused field and blank searches are blocked", () => {
  assert.match(header, /href="\/shop\?focus=search"/);
  assert.match(shop, /autoFocus=\{params\.focus === "search"\}/);
  assert.match(searchForm, /inputRef\.current\?\.focus/);
  assert.match(searchForm, /required/);
  assert.match(searchForm, /action="\/shop" method="get"/);
});

test("motion examples are implemented with theme-aware colors and reduced-motion support", () => {
  assert.match(css, /\.button::after/);
  assert.match(css, /\.category-chip::before/);
  assert.match(css, /\.benefit-strip__item/);
  assert.match(css, /\.product-card__hover-actions \.icon-action/);
  assert.match(css, /\.loading-brand-loader__wordmark span/);
  assert.match(css, /\.loading-brand-loader__wordmark \{ font-family: "Space Grotesk"/);
  assert.match(css, /\.footer-socials__link:hover/);
  assert.match(css, /\.announcement-bar::before/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("touch devices show the entire product action group and product link", () => {
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\)[\s\S]*?\.product-card__hover-actions \{[\s\S]*?opacity: 1;[\s\S]*?pointer-events: auto;/);
  assert.match(css, /\.product-card__select \{[\s\S]*?opacity: 1;/);
});

test("collections and contact layouts have tablet and phone breakpoints", () => {
  assert.match(css, /@media \(max-width: 900px\) \{[\s\S]*?\.collections-grid \{ grid-template-columns: repeat\(2/);
  assert.match(css, /@media \(max-width: 900px\) \{[\s\S]*?\.contact-layout, \.cart-layout \{ grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /@media \(max-width: 767px\) \{[\s\S]*?\.contact-form__row \{ grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /@media \(max-width: 520px\) \{[\s\S]*?\.collections-grid \{ grid-template-columns: minmax\(0, 1fr\);/);
});

test("owner-supplied footer social links render immediately and include Threads", () => {
  assert.match(footer, /NEXT_PUBLIC_FACEBOOK_URL/);
  assert.match(footer, /NEXT_PUBLIC_INSTAGRAM_URL/);
  assert.match(footer, /NEXT_PUBLIC_TIKTOK_URL/);
  assert.match(footer, /NEXT_PUBLIC_THREADS_URL/);
  assert.match(footer, /https:\/\/www\.instagram\.com\/naffeezofficial/);
  assert.match(footer, /https:\/\/www\.facebook\.com\/share\/1JUA8MGvGM\//);
  assert.match(footer, /https:\/\/www\.tiktok\.com\/@naffeezofficial/);
  assert.match(footer, /https:\/\/www\.threads\.com\/@naffeezofficial/);
  assert.match(footer, /socials\.map\(\(social\)/);
  assert.match(footer, /noopener noreferrer/);
  assert.match(css, /\.site-footer \.footer-column a::after/);
  assert.match(css, /\.footer-support-link__icon, \.footer-support-link__label, \.footer-support-link__arrow \{ color: var\(--canvas\); \}/);
  assert.match(css, /\.theme-toggle__input:checked \+ \.theme-toggle__track::before \{ opacity: \.88;/);
});
test("customer support chat is catalog-grounded and will not invent store directions", () => {
  assert.match(supportChat, /GROQ_API_KEY/);
  assert.match(supportChat, /getPublishedProducts/);
  assert.match(supportChat, /availableOptions/);
  assert.match(supportChat, /NAFFEEZ_STORE_ADDRESS/);
  assert.match(supportChat, /NAFFEEZ_STORE_MAPS_URL/);
  assert.match(supportChat, /NAFFEEZ_STORE_HOURS/);
  assert.match(supportChat, /NAFFEEZ_DELIVERY_POLICY/);
  assert.match(supportChat, /NAFFEEZ_RETURNS_POLICY/);
  assert.match(supportChat, /Do not invent fabric composition, prices, stock/);
  assert.match(supportChat, /verified physical address is not published/);
});

test("contact form email delivery is server-side and depends on configured Resend credentials", () => {
  assert.match(contactRoute, /RESEND_API_KEY/);
  assert.match(contactRoute, /RESEND_FROM_EMAIL/);
  assert.match(contactRoute, /SUPPORT_INBOX_EMAIL/);
  assert.match(contactRoute, /escapeHtml/);
});

test("canonical metadata, sitemap, robots and CI use the current naffeezz.com domain", () => {
  const sitemap = source("src/app/sitemap.ts");
  const robots = source("src/app/robots.ts");
  const envExample = source(".env.example");
  const ci = source(".github/workflows/ci.yml");
  const canonical = "https://naffeezz.com";

  for (const [name, content] of [
    ["layout metadata", layout],
    ["sitemap", sitemap],
    ["robots", robots],
    ["environment example", envExample],
    ["CI build", ci]
  ]) {
    assert.ok(content.includes(canonical), name + " must use the current canonical domain");
    assert.ok(!content.includes("https://naffeez.com"), name + " must not point to the retired one-z domain");
  }
});

test("homepage spotlight product images are decorative when the same product name is already exposed as link text", () => {
  const homepage = source("src/app/page.tsx");
  assert.match(homepage, /<div className="homepage-spotlight__image">[\s\S]*?<Image[^>]+alt=""[^>]+sizes="\(max-width: 767px\) 100vw, 33vw"/);
  assert.match(homepage, /<strong>\{product\.title\}<\/strong>/);
});
