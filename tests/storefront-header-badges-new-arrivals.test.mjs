import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const header = read("src/components/store-header.tsx");
const productCard = read("src/components/product-card.tsx");
const addToBag = read("src/components/add-to-bag-button.tsx");
const wishlist = read("src/components/wishlist-view.tsx");
const carousel = read("src/components/product-carousel.tsx");
const homepage = read("src/app/page.tsx");
const styles = read("src/app/globals.css");

test("guest wishlist count reads unique saved product IDs and refreshes from same-tab and cross-tab events", () => {
  assert.match(header, /naffeez-wishlist/);
  assert.match(header, /new Set\(ids\)\.size/);
  assert.match(header, /naffeez:wishlist-updated/);
  assert.match(header, /window\.addEventListener\("storage"/);
  assert.match(productCard, /naffeez-wishlist/);
  assert.match(productCard, /naffeez:wishlist-updated/);
  assert.match(wishlist, /api\/catalog\/wishlist/);
  assert.doesNotMatch(wishlist, /sync is pending/);
  assert.match(styles, /\.product-card__wishlist\s*\{[\s\S]*?display:inline-flex !important/);
  assert.match(styles, /\.product-card__wishlist\s*\{[\s\S]*?left:10px/);
});

test("bag count reflects the total quantities and refreshes when products are added", () => {
  assert.match(header, /parseCartLines/);
  assert.match(header, /naffeez-cart-v1/);
  assert.match(header, /line\.quantity/);
  assert.match(header, /naffeez:cart-updated/);
  assert.match(addToBag, /window\.dispatchEvent\(new Event\("naffeez:cart-updated"\)\)/);
});

test("header badges remain labelled for assistive technology and keep counts readable", () => {
  assert.match(header, /Wishlist, " \+ wishlistCount/);
  assert.match(header, /Shopping bag, " \+ bagCount/);
  assert.match(header, /header-action__count/);
  assert.match(header, /count > 99 \? "99\+"/);
});

test("New Arrivals reuses the Selected Pieces product carousel and only promotes in-stock products", () => {
  assert.match(homepage, /const availableCatalogProducts = catalog\.products/);
  assert.match(homepage, /const newArrivalProducts = availableCatalogProducts/);
  assert.match(homepage, /variant\.isActive && variant\.availableQuantity > 0/);
  assert.match(homepage, /selectedInStockProducts/);
  assert.match(homepage, /ProductCarousel products=\{newArrivalProducts\} forceCarousel ariaLabel="New arrivals product carousel"/);
  assert.match(homepage, /ariaLabel="New arrivals product carousel"/);
  assert.match(carousel, /const INTERVAL_MS = 3000/);
  assert.match(carousel, /ariaLabel = "Selected products carousel"/);
  assert.match(carousel, /aria-label=\{ariaLabel\}/);
});
