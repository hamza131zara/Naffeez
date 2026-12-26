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

export function getRelatedProducts(currentProduct, products, categories, limit = 5) {
  const currentFamily = productFamily(currentProduct, categories);
  return products
    .filter((product) => product.id !== currentProduct.id)
    .map((product) => {
      const sameCategory = Boolean(currentProduct.categoryId && product.categoryId === currentProduct.categoryId);
      const sameFamily = Boolean(currentFamily && productFamily(product, categories) === currentFamily);
      if (!sameCategory && !sameFamily) return null;

      const inStock = product.variants?.some((variant) => variant.isActive && variant.isInStock) ?? false;
      const sameSeason = Boolean(currentProduct.season && product.season
        && currentProduct.season.toLowerCase() === product.season.toLowerCase());
      return { product, score: (sameCategory ? 1000 : 500) + (inStock ? 10 : 0) + (sameSeason ? 5 : 0) };
    })
    .filter((item) => item !== null)
    .sort((left, right) => right.score - left.score || left.product.title.localeCompare(right.product.title))
    .slice(0, limit)
    .map((item) => item.product);
}
