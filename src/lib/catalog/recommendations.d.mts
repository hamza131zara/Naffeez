import type { Category, Product } from "./types";

export function getRelatedProducts(
  currentProduct: Product,
  products: Product[],
  categories: Category[],
  limit?: number
): Product[];
