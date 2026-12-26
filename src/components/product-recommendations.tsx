"use client";

import type { Category, Product } from "@/lib/catalog/types";
import { getRelatedProducts } from "@/lib/catalog/recommendations.mjs";
import { ProductFeatureCarousel } from "@/components/product-feature-carousel";
import { SectionHeading } from "@/components/section-heading";

export function ProductRecommendations({ currentProduct, products, categories }: {
  currentProduct: Product;
  products: Product[];
  categories: Category[];
}) {
  const recommendations = getRelatedProducts(currentProduct, products, categories, 5);
  if (!recommendations.length) return null;

  return (
    <section className="product-recommendations page-section--compact" aria-label="Related products">
      <SectionHeading
        eyebrow="THE NAFFEEZ EDIT"
        title="Related pieces"
        description="Explore more pieces from the same category and related style group."
      />
      <ProductFeatureCarousel products={recommendations} />
    </section>
  );
}
