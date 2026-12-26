import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const icon = readFileSync(new URL("../src/app/icon.svg", import.meta.url), "utf8");
const manifest = readFileSync(new URL("../src/app/manifest.ts", import.meta.url), "utf8");
const publicIcon = readFileSync(new URL("../public/naffeez-icon.svg", import.meta.url), "utf8");

test("Naffeez favicon contains the approved circular N mark", () => {
  assert.match(icon, /viewBox="0 0 1280 1280"/);
  assert.match(icon, /<circle[^>]+fill="#000000"/);
  assert.match(icon, /<path[^>]+fill="#ffffff"/);
  assert.equal(publicIcon, icon);
});

test("web app manifest advertises the Naffeez icon", () => {
  assert.match(manifest, /src: "\/naffeez-icon\.svg"/);
  assert.match(manifest, /type: "image\/svg\+xml"/);
});
