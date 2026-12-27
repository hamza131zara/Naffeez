import test from "node:test";
import assert from "node:assert/strict";
import {
  getHeroCampaignUploadBytes,
  isHeroCampaignUploadWithinLimit,
  MAX_HERO_CAMPAIGN_UPLOAD_BYTES
} from "../src/lib/media/campaign-upload-guards.mjs";

test("hero campaign upload accounting sums image, video and poster files across slides", () => {
  const files = [
    { video: { size: 25 * 1024 * 1024 }, poster: { size: 8 * 1024 * 1024 } },
    { image: { size: 8 * 1024 * 1024 }, poster: { size: 1024 } },
    { image: { size: 0 }, video: undefined }
  ];
  assert.equal(getHeroCampaignUploadBytes(files), 41 * 1024 * 1024 + 1024);
});

test("hero campaign device uploads accept the combined limit and reject anything above it", () => {
  assert.equal(isHeroCampaignUploadWithinLimit([{ image: { size: MAX_HERO_CAMPAIGN_UPLOAD_BYTES } }]), true);
  assert.equal(isHeroCampaignUploadWithinLimit([{ video: { size: MAX_HERO_CAMPAIGN_UPLOAD_BYTES + 1 } }]), false);
});

test("public-link-only campaigns do not consume the multipart device-upload allowance", () => {
  assert.equal(getHeroCampaignUploadBytes([{}, { image: undefined, poster: undefined }, null]), 0);
  assert.equal(isHeroCampaignUploadWithinLimit([{}, {}]), true);
});
