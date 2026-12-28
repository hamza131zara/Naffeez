export type ProductDetailRecommendationsScope = "subcategory" | "main-category";
export type ProductDetailRecommendationsLayout = "automatic" | "grid";

export type ProductDetailPageSettings = {
  productEyebrow: string;
  recommendationsEnabled: boolean;
  recommendationsEyebrow: string;
  recommendationsTitle: string;
  recommendationsDescription: string;
  recommendationsMaxProducts: number;
  recommendationsScope: ProductDetailRecommendationsScope;
  recommendationsLayout: ProductDetailRecommendationsLayout;
};

export const DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS: ProductDetailPageSettings = {
  productEyebrow: "NAFFEEZ PRODUCT STUDIO",
  recommendationsEnabled: true,
  recommendationsEyebrow: "THE NAFFEEZ EDIT",
  recommendationsTitle: "Related pieces",
  recommendationsDescription: "Explore more pieces from this product category.",
  recommendationsMaxProducts: 5,
  recommendationsScope: "subcategory",
  recommendationsLayout: "automatic"
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown, fallback: string, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : fallback;
}

export function normalizeProductDetailPageSettings(value: unknown): ProductDetailPageSettings {
  const source = record(value);
  const rawLimit = typeof source.recommendationsMaxProducts === "number" && Number.isFinite(source.recommendationsMaxProducts)
    ? Math.round(source.recommendationsMaxProducts)
    : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsMaxProducts;

  return {
    productEyebrow: text(source.productEyebrow, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.productEyebrow, 80),
    recommendationsEnabled: typeof source.recommendationsEnabled === "boolean"
      ? source.recommendationsEnabled
      : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsEnabled,
    recommendationsEyebrow: text(source.recommendationsEyebrow, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsEyebrow, 80),
    recommendationsTitle: text(source.recommendationsTitle, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsTitle, 120),
    recommendationsDescription: text(source.recommendationsDescription, DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsDescription, 300),
    recommendationsMaxProducts: Math.max(2, Math.min(8, rawLimit)),
    recommendationsScope: source.recommendationsScope === "main-category" || source.recommendationsScope === "subcategory"
      ? source.recommendationsScope
      : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsScope,
    recommendationsLayout: source.recommendationsLayout === "grid" || source.recommendationsLayout === "automatic"
      ? source.recommendationsLayout
      : DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS.recommendationsLayout
  };
}
