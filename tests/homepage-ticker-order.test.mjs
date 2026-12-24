import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homepage = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");

test("homepage text ticker appears immediately after Selected Pieces and before Community", () => {
  const selectedStart = homepage.indexOf("{homeBlocks.selectedPieces.enabled && <section");
  const selectedEnd = homepage.indexOf("</section>}", selectedStart);
  const tickerStart = homepage.indexOf("{homeBlocks.ticker.enabled && tickerItems.length > 0 && <section");
  const tickerEnd = homepage.indexOf("</section>}", tickerStart);
  const communityStart = homepage.indexOf("{homeBlocks.community.enabled && <section");

  assert.ok(selectedStart >= 0, "Selected Pieces section must exist");
  assert.ok(selectedEnd > selectedStart, "Selected Pieces section must close");
  assert.equal(homepage.slice(selectedEnd + "</section>}".length, tickerStart).trim(), "", "Ticker must be the next homepage block after Selected Pieces");
  assert.ok(tickerEnd > tickerStart, "Ticker section must close");
  assert.ok(communityStart > tickerEnd, "Community section must follow the ticker");
});
