import test from "node:test";
import assert from "node:assert/strict";
import { extractBearerToken, isSupportedImagePath } from "../src/lib/media/optimization-guards.mjs";

test("media optimizer accepts a normal Bearer authorization header", () => {
  assert.equal(extractBearerToken("Bearer production-secret"), "production-secret");
  assert.equal(extractBearerToken("bearer   production-secret  "), "production-secret");
});

test("media optimizer rejects missing or non-Bearer authorization headers", () => {
  assert.equal(extractBearerToken(null), "");
  assert.equal(extractBearerToken(""), "");
  assert.equal(extractBearerToken("Basic production-secret"), "");
});

test("media optimizer recognizes supported image extensions", () => {
  for (const path of [
    "shirt.png",
    "shirt.jpg",
    "shirt.jpeg",
    "shirt.webp",
    "shirt.avif",
    "shirt.tif",
    "shirt.tiff"
  ]) assert.equal(isSupportedImagePath(path), true, path);
});

test("media optimizer does not process video or extensionless assets as images", () => {
  assert.equal(isSupportedImagePath("campaign.mp4"), false);
  assert.equal(isSupportedImagePath("campaign.webm"), false);
  assert.equal(isSupportedImagePath("asset"), false);
  assert.equal(isSupportedImagePath("asset.png?download=1"), false);
});
