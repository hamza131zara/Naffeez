const MEDIA_FIELDS = ["image", "video", "poster"];

/** Combined file upload allowance for one hero campaign save. */
export const MAX_HERO_CAMPAIGN_UPLOAD_BYTES = 45 * 1024 * 1024;

/**
 * Measure only device-uploaded files. URL-based imports do not travel in the
 * multipart request body and are therefore excluded from this limit.
 *
 * @param {Array<{image?: {size?: number}, video?: {size?: number}, poster?: {size?: number}}>} campaignFiles
 * @returns {number}
 */
export function getHeroCampaignUploadBytes(campaignFiles) {
  if (!Array.isArray(campaignFiles)) return 0;
  return campaignFiles.reduce((total, files) => {
    if (!files || typeof files !== "object") return total;
    return total + MEDIA_FIELDS.reduce((subtotal, field) => {
      const size = files[field]?.size;
      return subtotal + (typeof size === "number" && Number.isFinite(size) && size > 0 ? size : 0);
    }, 0);
  }, 0);
}

/**
 * @param {Array<{image?: {size?: number}, video?: {size?: number}, poster?: {size?: number}}>} campaignFiles
 * @returns {boolean}
 */
export function isHeroCampaignUploadWithinLimit(campaignFiles) {
  return getHeroCampaignUploadBytes(campaignFiles) <= MAX_HERO_CAMPAIGN_UPLOAD_BYTES;
}
