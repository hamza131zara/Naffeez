function productFamily(product, categories) {
  const category = categories.find((item) => item.id === product.categoryId);
  const description = [category?.name ?? "", category?.slug ?? "", product.title ?? ""]
    .join(" ")
    .toLowerCase();

  if (/\b(trousers?|bottoms?|pants?|jeans|shorts?|chinos?)\b/.test(description)) return "bottoms";
  if (/\b(shirts?|polos?|t-?shirts?|tees?|overshirts?)\b/.test(description)) return "shirts";
  if (/\b(hoodies?|sweatshirts?|jackets?|coats?|outerwear)\b/.test(description)) return "outerwear";
  if (/\b(knitwear|sweaters?|cardigans?|jumpers?)\b/.test(description)) return "knitwear";
  return category ? "category:" + category.id : null;
}

function categoryRootId(category, categoriesById) {
  if (!category) return null;
  return category.parentId || category.id;
}

/**
 * Related-product ranking is deliberately category constrained:
 * - subcategory: only other products in the exact assigned subcategory.
 * - main-category: same subcategory first, then same product family within
 *   the same TOPS/BOTTOMS root category.
 * - family: legacy compatibility for callers not yet using page settings.
 *
 * Wishlist and recently-viewed preferences only change ranking after a
 * candidate has passed the relevance filter. They never introduce unrelated
 * products into the carousel.
 */
export function getRelatedProducts(currentProduct, products, categories, limit = 5, options = {}) {
  const scope = options.scope === "subcategory" || options.scope === "main-category"
    ? options.scope
    : "family";
  const wishlistIds = new Set(Array.isArray(options.wishlistIds) ? options.wishlistIds : []);
  const recentIds = new Set(Array.isArray(options.recentIds) ? options.recentIds : []);
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const currentCategory = categoriesById.get(currentProduct.categoryId);
  const currentRootId = categoryRootId(currentCategory, categoriesById);
  const currentFamily = productFamily(currentProduct, categories);

  return products
    .filter((product) => product.id !== currentProduct.id)
    .map((product) => {
      const candidateCategory = categoriesById.get(product.categoryId);
      const sameCategory = Boolean(currentProduct.categoryId && product.categoryId === currentProduct.categoryId);
      const sameFamily = Boolean(currentFamily && productFamily(product, categories) === currentFamily);
      const sameMainCategory = Boolean(
        currentRootId &&
        candidateCategory &&
        categoryRootId(candidateCategory, categoriesById) === currentRootId
      );

      const eligible = scope === "subcategory"
        ? sameCategory
        : scope === "main-category"
          ? sameCategory || (sameMainCategory && sameFamily)
          : sameCategory || sameFamily;
      if (!eligible) return null;

      const inStock = product.variants?.some((variant) => variant.isActive && variant.isInStock) ?? false;
      const sameSeason = Boolean(currentProduct.season && product.season
        && currentProduct.season.toLowerCase() === product.season.toLowerCase());
      const score =
        (sameCategory ? 1000 : 500) +
        (wishlistIds.has(product.id) ? 60 : 0) +
        (recentIds.has(product.id) ? 30 : 0) +
        (inStock ? 10 : 0) +
        (sameSeason ? 5 : 0);
      return { product, score };
    })
    .filter((item) => item !== null)
    .sort((left, right) => right.score - left.score || left.product.title.localeCompare(right.product.title))
    .slice(0, Math.max(0, Math.min(8, Math.floor(limit))))
    .map((item) => item.product);
}
