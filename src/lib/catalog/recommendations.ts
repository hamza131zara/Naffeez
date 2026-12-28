import type { Category, Product } from "./types";

export type RelatedProductScope = "subcategory" | "main-category";

export function rankRelatedProducts(options: {
  currentProduct: Product;
  products: Product[];
  categories: Category[];
  wishlistIds?: string[];
  recentIds?: string[];
  scope?: RelatedProductScope;
  limit?: number;
}): Product[] {
  const {
    currentProduct,
    products,
    categories,
    wishlistIds = [],
    recentIds = [],
    scope = "main-category",
    limit = 5
  } = options;

  if (!currentProduct.categoryId || limit < 1) return [];
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const currentCategory = categoryById.get(currentProduct.categoryId);
  const mainCategoryId = currentCategory?.parentId ?? currentProduct.categoryId;
  const eligibleCategoryIds = scope === "subcategory"
    ? new Set([currentProduct.categoryId])
    : new Set(categories
        .filter((category) => category.id === mainCategoryId || category.parentId === mainCategoryId)
        .map((category) => category.id));

  if (!eligibleCategoryIds.size) eligibleCategoryIds.add(currentProduct.categoryId);

  const wishlistCategoryIds = new Set(products
    .filter((product) => wishlistIds.includes(product.id) && product.categoryId && eligibleCategoryIds.has(product.categoryId))
    .map((product) => product.categoryId as string));
  const recentCategoryIds = new Set(products
    .filter((product) => recentIds.includes(product.id) && product.categoryId && eligibleCategoryIds.has(product.categoryId))
    .map((product) => product.categoryId as string));

  return products
    .map((product, index) => {
      if (product.id === currentProduct.id || !product.categoryId || !eligibleCategoryIds.has(product.categoryId)) return null;
      const score =
        (product.categoryId === currentProduct.categoryId ? 1000 : 400) +
        (wishlistIds.includes(product.id) ? 60 : 0) +
        (product.categoryId && wishlistCategoryIds.has(product.categoryId) ? 35 : 0) +
        (recentIds.includes(product.id) ? 30 : 0) +
        (product.categoryId && recentCategoryIds.has(product.categoryId) ? 20 : 0);
      return { product, score, index };
    })
    .filter((entry): entry is { product: Product; score: number; index: number } => entry !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(1, Math.min(8, Math.floor(limit))))
    .map((entry) => entry.product);
}
