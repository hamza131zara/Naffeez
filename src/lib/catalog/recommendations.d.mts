import type { Category, Product } from "./types";

export type RelatedProductOptions = {
  scope?: "subcategory" | "main-category";
  wishlistIds?: string[];
  recentIds?: string[];
};

export function getRelatedProducts(
  currentProduct: Product,
  products: Product[],
  categories: Category[],
  limit?: number,
  options?: RelatedProductOptions
): Product[];
