export type ProductImage = {
  id: string;
  src: string;
  alt: string;
  sortOrder: number;
  mediaRole: string | null;
  variantId?: string | null;
  zoomSrc?: string | null;
  detailLabel?: string | null;
};

export type ProductMedia = ProductImage & {
  mediaType: "image" | "video";
  posterSrc?: string | null;
};

export type ProductVariant = {
  id: string;
  sku: string | null;
  sizeLabel: string | null;
  colorName: string | null;
  colorCode: string | null;
  priceOverrideMinor: number | null;
  isActive: boolean;
  availableQuantity: number;
  isInStock: boolean;
};

export type ProductDisplaySettings = {
  showDescription: boolean;
  showFit: boolean;
  showFabric: boolean;
  showSeason: boolean;
  showSizeGuide: boolean;
  showDeliveryReturns: boolean;
};

export const DEFAULT_PRODUCT_DISPLAY_SETTINGS: ProductDisplaySettings = {
  showDescription: true,
  showFit: true,
  showFabric: true,
  showSeason: true,
  showSizeGuide: true,
  showDeliveryReturns: true
};

export type Product = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  basePriceMinor: number;
  compareAtPriceMinor: number | null;
  categoryId: string | null;
  material: string | null;
  fit: string | null;
  season: string | null;
  productType: "stuff" | "styles" | "variant";
  sizeGuideSlug: string | null;
  images: ProductImage[];
  gallery: ProductMedia[];
  variants: ProductVariant[];
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  parentId: string | null;
};
  
export type Collection = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
};
