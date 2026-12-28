import test from "node:test";
import assert from "node:assert/strict";
import { normalizeHomepageBlocks } from "../src/lib/storefront/homepage-experience.ts";

function luminance(hex) {
  const channels = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(hex.slice(index + 1, index + 3), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

test("homepage voucher text auto-corrects a near-black foreground on teal to AA contrast", () => {
  const blocks = normalizeHomepageBlocks({
    blocks: {
      voucherBanner: {
        backgroundEnabled: true,
        backgroundScope: "section",
        backgroundColor: "#198486",
        textColorLight: "#111111"
      }
    }
  });

  assert.equal(blocks.voucherBanner.textColorLight, "#000000");
  assert.ok(contrastRatio(blocks.voucherBanner.textColorLight, "#198486") >= 4.5);
});

test("valid admin-selected text colors are preserved when they already meet AA contrast", () => {
  const blocks = normalizeHomepageBlocks({
    blocks: {
      voucherBanner: {
        backgroundEnabled: true,
        backgroundScope: "section",
        backgroundColor: "#f5f5f5",
        textColorLight: "#111111"
      }
    }
  });

  assert.equal(blocks.voucherBanner.textColorLight, "#111111");
  assert.ok(contrastRatio(blocks.voucherBanner.textColorLight, "#f5f5f5") >= 4.5);
});

test("dark-theme text keeps a high-contrast light foreground", () => {
  const blocks = normalizeHomepageBlocks({
    blocks: {
      voucherBanner: {
        backgroundEnabled: true,
        backgroundScope: "section",
        backgroundColor: "#198486",
        textColorDark: "#f5f5f5"
      }
    }
  });

  assert.ok(contrastRatio(blocks.voucherBanner.textColorDark, "#198486") >= 4.5);
});
