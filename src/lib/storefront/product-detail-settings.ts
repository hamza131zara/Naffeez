export type ProductDetailPageSettings = {
  productEyebrow: string;
  recommendationsEnabled: boolean;
  recommendationsEyebrow: string;
  recommendationsTitle: string;
  recommendationsDescription: string;
  recommendationsMaxProducts: number;
  recommendationsScope: "subcategory" | "main-category";
  recommendationsLayout: "automatic" | "grid";
};

export const DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS: ProductDetailPageSettings = {
  productEyebrow: "NAFFEEZ PRODUCT STUDIO",
  recommendationsEnabled: true,
  recommendationsEyebrow: "THE NAFFEEZ EDIT",
  recommendationsTitle: "Related pieces",
  recommendationsDescription: "Explore more pieces from the same category and related style group.",
  recommendationsMaxProducts: 5,
  recommendationsScope: "main-category",
  recommendationsLayout: "automatic"
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function stringValue(value: unknown, fallback: string, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : fallback;
}

export function normalizeProductDetailPageSettings(value: unknown): ProductDetailPageSettings {
  const source = asRecord(value);
  const maxProducts = typeof source.recommendationsMaxProducts === "number" && Number.isFinite(source.recommendationsMaxProducts)
    ? Math.max(2, Math.min(8, Math.round(source.recommendationsMaxProducts)))
    : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsMaxProducts;

  return {
    productEyebrow: stringValue(source.productEyebrow, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.productEyebrow, 80),
    recommendationsEnabled: typeof source.recommendationsEnabled === "boolean"
      ? source.recommendationsEnabled
      : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsEnabled,
    recommendationsEyebrow: stringValue(source.recommendationsEyebrow, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsEyebrow, 80),
    recommendationsTitle: stringValue(source.recommendationsTitle, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsTitle, 120),
    recommendationsDescription: stringValue(source.recommendationsDescription, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsDescription, 300),
    recommendationsMaxProducts: maxProducts,
    recommendationsScope: source.recommendationsScope === "subcategory" || source.recommendationsScope === "main-category"
      ? source.recommendationsScope
      : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsScope,
    recommendationsLayout: source.recommendationsLayout === "grid" || source.recommendationsLayout === "automatic"
      ? source.recommendationsLayout
      : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsLayout
  };
}
