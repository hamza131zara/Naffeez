type CampaignFile = { size?: number };
type CampaignFiles = {
  image?: CampaignFile;
  video?: CampaignFile;
  poster?: CampaignFile;
};

export const MAX_HERO_CAMPAIGN_UPLOAD_BYTES: number;
export function getHeroCampaignUploadBytes(campaignFiles: CampaignFiles[]): number;
export function isHeroCampaignUploadWithinLimit(campaignFiles: CampaignFiles[]): boolean;
