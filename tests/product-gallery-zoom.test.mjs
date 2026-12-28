import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getProductGalleryZoomOrigin, panProductGalleryZoomOrigin } from "../src/lib/catalog/product-gallery-zoom.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("clicking an image records a clamped zoom origin inside the image viewer", () => {
  const rect = { left: 100, top: 40, width: 400, height: 200 };
  assert.deepEqual(getProductGalleryZoomOrigin(200, 140, rect), { x: 25, y: 50 });
  assert.deepEqual(getProductGalleryZoomOrigin(-200, 500, rect), { x: 0, y: 100 });
});

test("invalid viewer dimensions safely use the image center as the zoom origin", () => {
  assert.deepEqual(
    getProductGalleryZoomOrigin(500, 300, { left: 10, top: 20, width: 0, height: 0 }),
    { x: 50, y: 50 }
  );
});

test("dragging an image at 200 percent pans by the pointer distance", () => {
  assert.deepEqual(
    panProductGalleryZoomOrigin({ x: 50, y: 50 }, 100, 50, 400, 200, 2),
    { x: 25, y: 25 }
  );
});

test("panning clamps the zoom origin at the viewer edges", () => {
  assert.deepEqual(
    panProductGalleryZoomOrigin({ x: 4, y: 96 }, 2000, -2000, 400, 200, 2),
    { x: 0, y: 100 }
  );
});

test("a 1x image does not pan and invalid dimensions retain a safe origin", () => {
  assert.deepEqual(
    panProductGalleryZoomOrigin({ x: 34, y: 61 }, 140, -80, 400, 200, 1),
    { x: 34, y: 61 }
  );
  assert.deepEqual(
    panProductGalleryZoomOrigin({ x: 34, y: 61 }, 140, -80, 0, 0, 2),
    { x: 34, y: 61 }
  );
});

test("the fullscreen viewer exposes exact 200 percent zoom, reset, keyboard and pointer panning", () => {
  const gallery = read("src/components/product-gallery.tsx");
  const css = read("src/app/globals.css");
  assert.match(gallery, /getProductGalleryZoomOrigin/);
  assert.match(gallery, /panProductGalleryZoomOrigin/);
  assert.match(gallery, /aria-pressed=\{zoomed\}/);
  assert.match(gallery, /200%/);
  assert.match(gallery, /100%/);
  assert.match(gallery, /onPointerDown/);
  assert.match(gallery, /onPointerMove/);
  assert.match(gallery, /onPointerUp/);
  assert.match(gallery, /role=\{active\.mediaType === "image" \? "button" : undefined\}/);
  assert.match(gallery, /tabIndex=\{active\.mediaType === "image" \? 0 : undefined\}/);
  assert.match(gallery, /active\.zoomSrc/);
  assert.match(css, /transform: scale\(2\)/);
  assert.doesNotMatch(css, /\.product-lightbox__image\.is-zoomed img \{ object-fit: cover; \}/);
});

test("videos retain playback and do not expose the image zoom control", () => {
  const gallery = read("src/components/product-gallery.tsx");
  assert.match(gallery, /active\.mediaType === "image"/);
  assert.match(gallery, /controls autoPlay playsInline/);
  assert.match(gallery, /aria-label="Next media"/);
  assert.match(gallery, /aria-label="Previous media"/);
  assert.match(gallery, /aria-label="Close gallery"/);
  assert.match(gallery, /aria-label="Toggle full screen"/);
});
