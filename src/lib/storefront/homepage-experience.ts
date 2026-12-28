export const HOMEPAGE_BLOCK_IDS = [
  "benefits",
  "categories",
  "selectedPieces",
  "ticker",
  "newArrivals",
  "community",
  "perksIntro",
  "voucherBanner",
  "giftFeature",
  "spotlights",
  "productStudio",
  "fullWidthBanner",
  "editorialLeft",
  "editorialRight",
  "reviews",
  "customerGallery",
  "journal"
] as const;

export type HomepageBlockId = typeof HOMEPAGE_BLOCK_IDS[number];
export type HomepageBenefitItem = {
  enabled: boolean;
  title: string;
  body: string;
};
export type HomepageContentCard = {
  enabled: boolean;
  title: string;
  body: string;
  imageUrl: string;
  imageAlt: string;
  href: string;
  meta: string;
};
export type HomepageTickerItem = {
  enabled: boolean;
  text: string;
  href: string;
};

export type HomepageBlock = {
  enabled: boolean;
  showEyebrow: boolean;
  eyebrow: string;
  showTitle: boolean;
  title: string;
  showBody: boolean;
  body: string;
  showCta: boolean;
  ctaLabel: string;
  ctaHref: string;
  showMedia: boolean;
  mediaUrl: string;
  mediaAlt: string;
  /** Optional text over the Product Studio homepage image. Empty hides the label. */
  mediaLabel: string;
  videoUrl: string;
  posterUrl: string;
  productSlug: string;
  productSlugs: string[];
  categorySlugs: string[];
  mark: string;
  code: string;
  finePrint: string;
  showFinePrint: boolean;
  textAlign: "left" | "center" | "right";
  backgroundEnabled: boolean;
  backgroundScope: "section" | "text";
  backgroundColor: string;
  textColor: string;
  textColorLight: string;
  textColorDark: string;
  categoryTileTextColorLight: string;
  categoryTileTextColorDark: string;
  buttonBgLight: string;
  buttonTextLight: string;
  buttonBgDark: string;
  buttonTextDark: string;
  eyebrowFontSize: number;
  titleFontSize: number;
  bodyFontSize: number;
  ctaFontSize: number;
  marginTopPx: number;
  marginBottomPx: number;
  productLimit: number;
  items: HomepageBenefitItem[];
  cards: HomepageContentCard[];
  tickerItems: HomepageTickerItem[];
};

export type HomepageBlockRecord = Record<HomepageBlockId, HomepageBlock>;

const item = (title: string, body: string): HomepageBenefitItem => ({ enabled: true, title, body });

export const HOMEPAGE_BLOCK_DEFAULTS = {
  benefits: {
    enabled: true, showEyebrow: false, eyebrow: "", showTitle: false, title: "", showBody: false, body: "",
    showCta: false, ctaLabel: "", ctaHref: "/shop", showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 8, marginBottomPx: 16,
    items: [
      item("Considered essentials", "Everyday menswear edit"),
      item("Product details", "Gallery and variant information"),
      item("Flexible payment", "COD and approved options at launch"),
      item("Customer support", "WhatsApp and online assistance")
    ]
  },
  categories: {
    enabled: true, showEyebrow: true, eyebrow: "THE COLLECTION", showTitle: true, title: "Shop by category", showBody: true, body: "Explore the Naffeez launch collection.",
    showCta: false, ctaLabel: "View all categories", ctaHref: "/shop", showMedia: true, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 18, marginBottomPx: 18, items: [], categorySlugs: []
  },
  selectedPieces: {
    enabled: true, showEyebrow: true, eyebrow: "THE CURRENT EDIT", showTitle: true, title: "Selected pieces", showBody: true, body: "Products published by the Naffeez team.",
    showCta: true, ctaLabel: "View all", ctaHref: "/shop", showMedia: true, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 28, marginBottomPx: 28, items: []
  },
  community: {
    enabled: true, showEyebrow: true, eyebrow: "MORE THAN FASHION", showTitle: true, title: "A wardrobe. A community. A point of view.",
    showBody: true, body: "Naffeez brings together considered everyday menswear, personal style and the people who make every story their own.",
    showCta: true, ctaLabel: "Discover our story", ctaHref: "/about", showMedia: true, mediaUrl: "", mediaAlt: "Naffeez community story",
    videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 28, marginBottomPx: 28, items: []
  },
  perksIntro: {
    enabled: false, showEyebrow: false, eyebrow: "", showTitle: false, title: "",
    showBody: false, body: "", showCta: false, ctaLabel: "", ctaHref: "/shop",
    showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "", finePrint: "",
    showFinePrint: false, textAlign: "left", backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5",
    textColor: "#111111", marginTopPx: 10, marginBottomPx: 12, items: []
  },
  voucherBanner: {
    enabled: false, showEyebrow: false, eyebrow: "", showTitle: false, title: "",
    showBody: false, body: "", showCta: false, ctaLabel: "", ctaHref: "/shop",
    showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false,
    textAlign: "left", backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5",
    textColor: "#111111", marginTopPx: 0, marginBottomPx: 0, items: []
  },
  giftFeature: {
    enabled: false, showEyebrow: false, eyebrow: "", showTitle: false, title: "",
    showBody: false, body: "", showCta: false, ctaLabel: "", ctaHref: "/shop",
    showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false,
    textAlign: "left", backgroundEnabled: false, backgroundScope: "text", backgroundColor: "#f4f4f4",
    textColor: "#111111", marginTopPx: 0, marginBottomPx: 18, items: []
  },
  spotlights: {
    enabled: true, showEyebrow: true, eyebrow: "THE NAFFEEZ EDIT", showTitle: true, title: "A closer look",
    showBody: true, body: "Selected pieces, without the noise.", showCta: false, ctaLabel: "", ctaHref: "/shop",
    showMedia: true, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "",
    finePrint: "", showFinePrint: false, textAlign: "left", backgroundEnabled: false, backgroundScope: "section",
    backgroundColor: "#f5f5f5", textColor: "#111111", marginTopPx: 18, marginBottomPx: 18, items: []
  },
  productStudio: {
    enabled: true, showEyebrow: true, eyebrow: "NAFFEEZ PRODUCT STUDIO", showTitle: true, title: "Look closer. Know every detail.",
    showBody: true, body: "Explore available product angles, inspect fabric and stitching where high-resolution images are supplied, and choose the right variant.",
    showCta: true, ctaLabel: "View featured product", ctaHref: "/shop", showMedia: true, mediaUrl: "", mediaAlt: "Naffeez Product Studio",
    mediaLabel: "PRODUCT STUDIO", videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 18, marginBottomPx: 18, items: []
  },
  fullWidthBanner: {
    enabled: true, showEyebrow: false, eyebrow: "", showTitle: false, title: "A moment to make your own",
    showBody: false, body: "", showCta: false, ctaLabel: "Explore the collection", ctaHref: "/shop",
    showMedia: true, mediaUrl: "", mediaAlt: "Naffeez full-width campaign banner", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "center",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 0, marginBottomPx: 18, items: []
  },
  editorialLeft: {
    enabled: true, showEyebrow: true, eyebrow: "THE EVERYDAY EDIT", showTitle: true, title: "Made for the everyday",
    showBody: true, body: "Versatile pieces, considered details and a comfortable fit for the rhythm of daily life.",
    showCta: true, ctaLabel: "Explore the edit", ctaHref: "/shop", showMedia: true, mediaUrl: "", mediaAlt: "Everyday Naffeez menswear",
    videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false,
    textAlign: "left", backgroundEnabled: false, backgroundScope: "text", backgroundColor: "#f4f4f4", textColor: "#111111",
    marginTopPx: 18, marginBottomPx: 18, items: []
  },
  editorialRight: {
    enabled: true, showEyebrow: true, eyebrow: "DETAILS THAT MATTER", showTitle: true, title: "Details worth noticing",
    showBody: true, body: "Explore fabric, finish and the small design choices that make a piece your own.",
    showCta: true, ctaLabel: "View the product", ctaHref: "/shop", showMedia: true, mediaUrl: "", mediaAlt: "Naffeez product details",
    videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false,
    textAlign: "left", backgroundEnabled: false, backgroundScope: "text", backgroundColor: "#f4f4f4", textColor: "#111111",
    marginTopPx: 24, marginBottomPx: 24, items: []
  },
  ticker: {
    enabled: true, showEyebrow: false, eyebrow: "", showTitle: false, title: "", showBody: false, body: "",
    showCta: false, ctaLabel: "", ctaHref: "/shop", showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "center",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 0, marginBottomPx: 0, items: [],
    tickerItems: [
      { enabled: true, text: "Explore the Naffeez collection", href: "/shop" },
      { enabled: true, text: "Find your everyday edit", href: "/shop" },
      { enabled: true, text: "Discover Naffeez Product Studio", href: "/shop" }
    ]
  },
  newArrivals: {
    enabled: true,
    showEyebrow: true, eyebrow: "JUST ARRIVED",
    showTitle: true, title: "New arrivals",
    showBody: true, body: "The latest Naffeez pieces, currently available to order.",
    showCta: true, ctaLabel: "View all new arrivals", ctaHref: "/new-arrivals",
    showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", productSlugs: [], categorySlugs: [],
    mark: "", code: "", finePrint: "", showFinePrint: false,
    textAlign: "left", backgroundEnabled: false, backgroundScope: "section",
    backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 0, marginBottomPx: 0, productLimit: 8, items: []
  },
  reviews: {
    enabled: false, showEyebrow: true, eyebrow: "REAL WORDS, REAL EXPERIENCES", showTitle: true, title: "What customers say",
    showBody: false, body: "", showCta: false, ctaLabel: "", ctaHref: "/contact",
    showMedia: false, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 24, marginBottomPx: 16, items: [], cards: []
  },
  customerGallery: {
    enabled: false, showEyebrow: true, eyebrow: "THE NAFFEEZ COMMUNITY", showTitle: true, title: "Worn by you",
    showBody: false, body: "", showCta: false, ctaLabel: "", ctaHref: "/shop",
    showMedia: true, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "",
    productSlug: "", mark: "", code: "", finePrint: "", showFinePrint: false, textAlign: "left",
    backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5", textColor: "#111111",
    marginTopPx: 16, marginBottomPx: 24, items: [], cards: []
  },
  journal: {
    enabled: true, showEyebrow: true, eyebrow: "THE NAFFEEZ JOURNAL", showTitle: true, title: "Notes on modern dressing",
    showBody: true, body: "Stories on fit, fabric and everyday style.", showCta: true, ctaLabel: "Explore journal", ctaHref: "/journal",
    showMedia: true, mediaUrl: "", mediaAlt: "", videoUrl: "", posterUrl: "", productSlug: "", mark: "", code: "", finePrint: "",
    showFinePrint: false, textAlign: "left", backgroundEnabled: false, backgroundScope: "section", backgroundColor: "#f5f5f5",
    textColor: "#111111", marginTopPx: 18, marginBottomPx: 18, items: []
  }
} as unknown as HomepageBlockRecord;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function textValue(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}
function booleanValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}
function numberValue(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(160, Math.round(value))) : fallback;
}
function productLimitValue(value: unknown, fallback = 8) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(4, Math.min(12, Math.round(value))) : fallback;
}
function fontSizeValue(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(8, Math.min(80, Math.round(value))) : fallback;
}
function colorValue(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}
function hexLuminance(hex: string) {
  const value = hex.slice(1);
  const channels = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrastRatio(first: string, second: string) {
  const values = [hexLuminance(first), hexLuminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function readableColor(candidate: string, background: string, minimum = 4.5) {
  if (contrastRatio(candidate, background) >= minimum) return candidate;
  // Use the true black/white endpoints: near-black/near-white can both
  // miss 4.5:1 on saturated backgrounds even when one endpoint passes.
  const light = "#ffffff";
  const dark = "#000000";
  return contrastRatio(light, background) >= contrastRatio(dark, background) ? light : dark;
}
function alignValue(value: unknown, fallback: HomepageBlock["textAlign"]): HomepageBlock["textAlign"] {
  return value === "left" || value === "center" || value === "right" ? value : fallback;
}
function scopeValue(value: unknown, fallback: HomepageBlock["backgroundScope"]): HomepageBlock["backgroundScope"] {
  return value === "section" || value === "text" ? value : fallback;
}

export function normalizeHomepageBlocks(experienceValue: unknown, sectionsValue?: unknown): HomepageBlockRecord {
  const experience = asRecord(experienceValue);
  const sections = asRecord(sectionsValue);
  const saved = asRecord(experience.blocks);
  const legacy: Partial<Record<HomepageBlockId, Partial<HomepageBlock>>> = {
    benefits: {},
    categories: { enabled: sections.show_categories !== false },
    selectedPieces: { enabled: sections.show_featured_products !== false },
    community: {
      enabled: booleanValue(experience.community_enabled, true),
      eyebrow: textValue(experience.community_eyebrow, HOMEPAGE_BLOCK_DEFAULTS.community.eyebrow),
      title: textValue(experience.community_title, HOMEPAGE_BLOCK_DEFAULTS.community.title),
      body: textValue(experience.community_body, HOMEPAGE_BLOCK_DEFAULTS.community.body),
      videoUrl: textValue(experience.community_video_url, ""),
      posterUrl: textValue(experience.community_poster_url, ""),
      ctaLabel: textValue(experience.community_cta_label, HOMEPAGE_BLOCK_DEFAULTS.community.ctaLabel),
      ctaHref: textValue(experience.community_cta_href, "/about")
    },
    perksIntro: { enabled: booleanValue(experience.offers_enabled, true) },
    voucherBanner: {
      enabled: booleanValue(experience.offers_enabled, true),
      title: textValue(experience.voucher_title, HOMEPAGE_BLOCK_DEFAULTS.voucherBanner.title),
      body: textValue(experience.voucher_description, HOMEPAGE_BLOCK_DEFAULTS.voucherBanner.body),
      code: textValue(experience.voucher_code, HOMEPAGE_BLOCK_DEFAULTS.voucherBanner.code),
      ctaLabel: textValue(experience.voucher_cta_label, HOMEPAGE_BLOCK_DEFAULTS.voucherBanner.ctaLabel),
      ctaHref: textValue(experience.voucher_cta_href, "/shop")
    },
    giftFeature: {
      enabled: booleanValue(experience.offers_enabled, true),
      title: textValue(experience.gift_title, HOMEPAGE_BLOCK_DEFAULTS.giftFeature.title),
      body: textValue(experience.gift_description, HOMEPAGE_BLOCK_DEFAULTS.giftFeature.body),
      ctaLabel: textValue(experience.gift_cta_label, HOMEPAGE_BLOCK_DEFAULTS.giftFeature.ctaLabel),
      ctaHref: textValue(experience.gift_cta_href, "/shop")
    },
    spotlights: {
      enabled: booleanValue(experience.spotlight_enabled, true),
      eyebrow: textValue(experience.spotlight_eyebrow, HOMEPAGE_BLOCK_DEFAULTS.spotlights.eyebrow),
      title: textValue(experience.spotlight_title, HOMEPAGE_BLOCK_DEFAULTS.spotlights.title)
    },
    productStudio: { enabled: sections.show_product_studio !== false },
    fullWidthBanner: {},
    editorialLeft: {
      enabled: booleanValue(experience.editorial_enabled, true),
      productSlug: textValue(experience.editorial_left_product_slug, HOMEPAGE_BLOCK_DEFAULTS.editorialLeft.productSlug),
      title: textValue(experience.editorial_left_title, HOMEPAGE_BLOCK_DEFAULTS.editorialLeft.title),
      body: textValue(experience.editorial_left_body, HOMEPAGE_BLOCK_DEFAULTS.editorialLeft.body),
      ctaLabel: textValue(experience.editorial_left_cta_label, HOMEPAGE_BLOCK_DEFAULTS.editorialLeft.ctaLabel)
    },
    editorialRight: {
      enabled: booleanValue(experience.editorial_enabled, true),
      productSlug: textValue(experience.editorial_right_product_slug, HOMEPAGE_BLOCK_DEFAULTS.editorialRight.productSlug),
      title: textValue(experience.editorial_right_title, HOMEPAGE_BLOCK_DEFAULTS.editorialRight.title),
      body: textValue(experience.editorial_right_body, HOMEPAGE_BLOCK_DEFAULTS.editorialRight.body),
      ctaLabel: textValue(experience.editorial_right_cta_label, HOMEPAGE_BLOCK_DEFAULTS.editorialRight.ctaLabel)
    },
    journal: { enabled: sections.show_journal !== false }
  };

  const output = {} as HomepageBlockRecord;
  for (const id of HOMEPAGE_BLOCK_IDS) {
    const base = HOMEPAGE_BLOCK_DEFAULTS[id];
    const merged = { ...base, ...(legacy[id] ?? {}), ...asRecord(saved[id]) } as Record<string, unknown>;
    const backgroundEnabled = booleanValue(merged.backgroundEnabled, base.backgroundEnabled);
    const backgroundScope = scopeValue(merged.backgroundScope, base.backgroundScope);
    const backgroundColor = colorValue(merged.backgroundColor, base.backgroundColor);
    const lightBackground = backgroundEnabled ? backgroundColor : "#f5f5f5";
    const darkBackground = backgroundEnabled ? backgroundColor : "#080808";
    const textColorLight = readableColor(
      colorValue(merged.textColorLight, colorValue(merged.textColor, "#111111")),
      lightBackground
    );
    const textColorDark = readableColor(
      colorValue(merged.textColorDark, "#f5f5f5"),
      darkBackground
    );
    const buttonBgLight = colorValue(merged.buttonBgLight, "#111111");
    const buttonBgDark = colorValue(merged.buttonBgDark, "#f5f5f5");
    const buttonTextLight = readableColor(colorValue(merged.buttonTextLight, "#ffffff"), buttonBgLight);
    const buttonTextDark = readableColor(colorValue(merged.buttonTextDark, "#111111"), buttonBgDark);
    const rawItems = Array.isArray(merged.items) ? merged.items : Array.isArray(base.items) ? base.items : [];
    const items = rawItems.slice(0, 4).map((raw, index) => {
      const row = asRecord(raw);
      const fallback = base.items[index] ?? item("", "");
      return {
        enabled: booleanValue(row.enabled, fallback.enabled),
        title: textValue(row.title, fallback.title),
        body: textValue(row.body, fallback.body)
      };
    });
    while (items.length < 4 && id === "benefits") items.push(item("", ""));
    output[id] = {
      enabled: booleanValue(merged.enabled, base.enabled),
      showEyebrow: booleanValue(merged.showEyebrow, base.showEyebrow),
      eyebrow: textValue(merged.eyebrow, base.eyebrow),
      showTitle: booleanValue(merged.showTitle, base.showTitle),
      title: textValue(merged.title, base.title),
      showBody: booleanValue(merged.showBody, base.showBody),
      body: textValue(merged.body, base.body),
      showCta: booleanValue(merged.showCta, base.showCta),
      ctaLabel: textValue(merged.ctaLabel, base.ctaLabel),
      ctaHref: textValue(merged.ctaHref, base.ctaHref),
      showMedia: booleanValue(merged.showMedia, base.showMedia),
      mediaUrl: textValue(merged.mediaUrl, base.mediaUrl),
      mediaAlt: textValue(merged.mediaAlt, base.mediaAlt),
      mediaLabel: typeof merged.mediaLabel === "string" ? merged.mediaLabel.trim().slice(0, 80) : (id === "productStudio" ? "PRODUCT STUDIO" : ""),
      videoUrl: textValue(merged.videoUrl, base.videoUrl),
      posterUrl: textValue(merged.posterUrl, base.posterUrl),
      productSlug: textValue(merged.productSlug, base.productSlug),
      productSlugs: Array.from(new Set(
        (Array.isArray(merged.productSlugs)
          ? merged.productSlugs
          : id === "spotlights" && Array.isArray(experience.featured_product_slugs)
            ? experience.featured_product_slugs
            : [])
          .filter((value): value is string => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
      )).slice(0, id === "spotlights" ? 3 : 8),
      categorySlugs: Array.from(new Set(
        (Array.isArray(merged.categorySlugs) ? merged.categorySlugs : [])
          .filter((value): value is string => typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
      )).slice(0, 5),
      mark: textValue(merged.mark, base.mark),
      code: textValue(merged.code, base.code),
      finePrint: textValue(merged.finePrint, base.finePrint),
      showFinePrint: booleanValue(merged.showFinePrint, base.showFinePrint),
      textAlign: alignValue(merged.textAlign, base.textAlign),
      backgroundEnabled,
      backgroundScope,
      backgroundColor,
      textColor: colorValue(merged.textColor, base.textColor),
      textColorLight,
      textColorDark,
      categoryTileTextColorLight: colorValue(merged.categoryTileTextColorLight, "#ffffff"),
      categoryTileTextColorDark: colorValue(merged.categoryTileTextColorDark, "#ffffff"),
      buttonBgLight,
      buttonTextLight,
      buttonBgDark,
      buttonTextDark,
      eyebrowFontSize: fontSizeValue(merged.eyebrowFontSize, 10),
      titleFontSize: fontSizeValue(merged.titleFontSize, 36),
      bodyFontSize: fontSizeValue(merged.bodyFontSize, 15),
      ctaFontSize: fontSizeValue(merged.ctaFontSize, 12),
      marginTopPx: numberValue(merged.marginTopPx, base.marginTopPx),
      marginBottomPx: numberValue(merged.marginBottomPx, base.marginBottomPx),
      productLimit: productLimitValue(merged.productLimit, id === "newArrivals" ? 8 : 8),
      cards: (Array.isArray(merged.cards) ? merged.cards : Array.isArray(base.cards) ? base.cards : []).slice(0, 10).map((raw) => {
        const row = asRecord(raw);
        return {
          enabled: booleanValue(row.enabled, true),
          title: textValue(row.title, ""),
          body: textValue(row.body, ""),
          imageUrl: textValue(row.imageUrl, ""),
          imageAlt: textValue(row.imageAlt, ""),
          href: textValue(row.href, ""),
          meta: textValue(row.meta, "")
        };
      }),
      tickerItems: (Array.isArray(merged.tickerItems) && merged.tickerItems.length > 0 ? merged.tickerItems : Array.isArray(base.tickerItems) ? base.tickerItems : []).slice(0, 12).map((raw) => {
        const row = asRecord(raw);
        return {
          enabled: booleanValue(row.enabled, true),
          text: textValue(row.text, ""),
          href: textValue(row.href, "/shop")
        };
      }),
      items
    };
  }

  // Clean known launch-preview copy from older saved pages without touching real media or customer content.
  const communityPlaceholder = "Our story film and narration will appear here when the final video is added.";
  output.community.body = output.community.body.replace(communityPlaceholder, "").trim();

  const voucherCopy = [output.voucherBanner.body, output.voucherBanner.finePrint].join(" ");
  if (output.voucherBanner.code.trim().toUpperCase() === "NAFFEEZ10"
    || /preview only|voucher redemption is not connected to checkout/i.test(voucherCopy)) {
    output.voucherBanner = {
      ...output.voucherBanner,
      enabled: false, showEyebrow: false, eyebrow: "", showTitle: false, title: "",
      showBody: false, body: "", showCta: false, ctaLabel: "", showFinePrint: false,
      finePrint: "", code: "", mark: "", productSlug: ""
    };
  }
  const giftCopy = [output.giftFeature.body, output.giftFeature.finePrint].join(" ");
  if (/future gift could be|preview only|no gift or delivery benefit is currently applied/i.test(giftCopy)) {
    output.giftFeature = {
      ...output.giftFeature,
      enabled: false, showEyebrow: false, eyebrow: "", showTitle: false, title: "",
      showBody: false, body: "", showCta: false, ctaLabel: "", showFinePrint: false,
      finePrint: "", code: "", mark: "", productSlug: ""
    };
  }
  const perksCopy = [output.perksIntro.title, output.perksIntro.body].join(" ");
  if (/future offers|thoughtful extras/i.test(perksCopy)
    && !output.voucherBanner.enabled && !output.giftFeature.enabled) {
    output.perksIntro = {
      ...output.perksIntro, enabled: false,
      showEyebrow: false, eyebrow: "", showTitle: false, title: "",
      showBody: false, body: "", showCta: false, ctaLabel: ""
    };
  }
  if (!output.reviews.cards.some((card) => card.enabled && card.title.trim() && card.body.trim())) {
    output.reviews = {
      ...output.reviews, enabled: false,
      showEyebrow: false, eyebrow: "", showTitle: false, title: "",
      showBody: false, body: "", showCta: false, ctaLabel: ""
    };
  }
  if (!output.customerGallery.cards.some((card) => card.enabled && card.imageUrl.trim())) {
    output.customerGallery = {
      ...output.customerGallery, enabled: false,
      showEyebrow: false, eyebrow: "", showTitle: false, title: "",
      showBody: false, body: "", showCta: false, ctaLabel: ""
    };
  }
  return output;
}
