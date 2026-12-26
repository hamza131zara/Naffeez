import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homepage = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");

test("homepage ticker is followed by New Arrivals immediately before Community", () => {
  const selectedStart = homepage.indexOf("{homeBlocks.selectedPieces.enabled && <section");
  const selectedEnd = homepage.indexOf("</section>}", selectedStart);
  const tickerStart = homepage.indexOf("{homeBlocks.ticker.enabled && tickerItems.length > 0 && <section");
  const tickerEnd = homepage.indexOf("</section>}", tickerStart);
  const arrivalsStart = homepage.indexOf("{homeBlocks.newArrivals.enabled && newArrivalProducts.length > 0 && <section");
  const arrivalsEnd = homepage.indexOf("</section>}", arrivalsStart);
  const communityStart = homepage.indexOf("{homeBlocks.community.enabled && <section");

  assert.ok(selectedStart >= 0, "Selected Pieces section must exist");
  assert.ok(selectedEnd > selectedStart, "Selected Pieces section must close");
  assert.equal(homepage.slice(selectedEnd + "</section>}".length, tickerStart).trim(), "", "Ticker must follow Selected Pieces");
  assert.ok(tickerEnd > tickerStart, "Ticker section must close");
  assert.equal(homepage.slice(tickerEnd + "</section>}".length, arrivalsStart).trim(), "", "New Arrivals must follow the ticker");
  assert.ok(arrivalsEnd > arrivalsStart, "New Arrivals section must close");
  assert.ok(communityStart > arrivalsEnd, "About/Community video section must follow New Arrivals");
  assert.match(homepage, /ProductCarousel products=\{newArrivalProducts\} forceCarousel ariaLabel="New arrivals product carousel"/);
  assert.match(homepage, /variant\.availableQuantity > 0/);
});
