import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const css = read("src/app/globals.css");
const homepage = read("src/app/page.tsx");
const catalog = read("src/lib/catalog/queries.ts");
const journal = read("src/lib/journal/queries.ts");
const storefrontContent = read("src/lib/storefront/content.ts");
const pageRenderer = read("src/components/store-page-renderer.tsx");
const productCard = read("src/components/product-card.tsx");
const homepageExperience = read("src/lib/storefront/homepage-experience.ts");

test("all storefront images, videos and image-bearing frames have square corners", () => {
  assert.match(css, /img,\s*picture,\s*video\s*\{[^}]*border-radius:\s*0 !important;/);
  assert.match(css, /:where\([\s\S]*\.campaign-carousel__media[\s\S]*\.product-card__media[\s\S]*\.product-gallery__stage[\s\S]*\.homepage-customer-photo[\s\S]*\.journal-article-page__cover[\s\S]*\)\s*\{\s*border-radius:\s*0 !important;/);
  assert.match(css, /\.product-feature-carousel__item/);
});

test("sample catalog products cannot appear in public product lists, detail routes or collections", () => {
  assert.match(catalog, /function isSampleProductSlug/);
  assert.match(catalog, /\.not\("slug", "like", "sample-%"\)/);
  assert.match(catalog, /if \(isSampleProductSlug\(slug\)\) return null/);
  assert.match(catalog, /products\.filter\(\(product\) => !isSampleProductSlug\(product\.slug\)\)/);
  assert.match(homepage, /selectedPieceSlugs = homeBlocks\.selectedPieces\.productSlugs/);
  assert.match(homepage, /featuredSlugs = homeBlocks\.spotlights\.productSlugs/);
  assert.doesNotMatch(productCard, /STAGING SAMPLE|Demo price/);
});

test("sample journal stories and stock photography are excluded from public pages", () => {
  assert.match(journal, /function isSampleArticleSlug/);
  assert.match(journal, /\.not\("slug", "like", "sample-%"\)/);
  assert.match(journal, /if \(isSampleArticleSlug\(slug\)\) return null/);
  assert.match(catalog, /function isStockPhotoUrl/);
  assert.match(storefrontContent, /unsplash\.com/);
  assert.match(storefrontContent, /pixabay\.com/);
  assert.match(storefrontContent, /pexels\.com/);
  assert.ok(pageRenderer.includes("images\\.unsplash"));
});

test("Staging does not fabricate customer-photo galleries or review cards", () => {
  assert.match(homepage, /const reviewCards = homeBlocks\.reviews\.cards/);
  assert.match(homepage, /const customerPhotoCards = homeBlocks\.customerGallery\.cards/);
  assert.match(catalog, /mappedProducts\.filter\(\(product\) => product\.gallery\.length > 0\)/);
  assert.match(catalog, /return product\.gallery\.length > 0 \? product : null/);
  assert.match(catalog, /mediaType: entry\.media_type === "video" \? "video" : "image"/);
  assert.doesNotMatch(homepage, /CUSTOMER PHOTO SLOT|CUSTOMER REVIEW SLOT|STAGING PREVIEW|isReviewPreview|isCustomerPhotoPreview/);
  assert.doesNotMatch(homepageExperience, /sample-core-pullover-hoodie|sample-oxford-button-shirt/);
});

test("homepage feature imagery is only rendered when real media is configured", () => {
  assert.match(homepage, /homeBlocks\.community\.showMedia && \(communityVideoUrl \|\| communityPosterUrl\)/);
  assert.match(homepage, /homeBlocks\.giftFeature\.showMedia && giftImageUrl/);
  assert.match(homepage, /homeBlocks\.productStudio\.showMedia && studioImageUrl/);
});
