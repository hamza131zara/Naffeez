"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { ProductFeatureCarousel } from "@/components/product-feature-carousel";
import { SectionHeading } from "@/components/section-heading";

function readIds(key: string): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

export function ProductRecommendations({ currentProduct, products }: {
  currentProduct: Product;
  products: Product[];
}) {
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      setWishlistIds(readIds("naffeez-wishlist"));
      setRecentIds(readIds("naffeez-recently-viewed"));
    };
    sync();
    const nextRecent = [currentProduct.id, ...readIds("naffeez-recently-viewed").filter((id) => id !== currentProduct.id)].slice(0, 12);
    window.localStorage.setItem("naffeez-recently-viewed", JSON.stringify(nextRecent));
    window.addEventListener("naffeez:wishlist-updated", sync);
    return () => window.removeEventListener("naffeez:wishlist-updated", sync);
  }, [currentProduct.id]);

  const recommendations = useMemo(() => {
    const candidates = products.filter((product) => product.id !== currentProduct.id);
    const wishlistCategories = new Set(candidates.filter((product) => wishlistIds.includes(product.id)).map((product) => product.categoryId).filter(Boolean));
    const recentCategories = new Set(candidates.filter((product) => recentIds.includes(product.id)).map((product) => product.categoryId).filter(Boolean));
    return candidates.map((product) => {
      const score =
        (wishlistIds.includes(product.id) ? 100 : 0) +
        (product.categoryId && wishlistCategories.has(product.categoryId) ? 50 : 0) +
        (recentIds.includes(product.id) ? 25 : 0) +
        (product.categoryId && recentCategories.has(product.categoryId) ? 15 : 0) +
        (product.categoryId === currentProduct.categoryId ? 10 : 0);
      return { product, score };
    }).sort((a, b) => b.score - a.score).map((item) => item.product);
  }, [products, currentProduct.id, currentProduct.categoryId, wishlistIds, recentIds]);

  if (!recommendations.length) return null;
  const visibleProducts = recommendations.length >= 5
    ? recommendations.slice(0, 5)
    : [...recommendations.slice(0, 2), currentProduct, ...recommendations.slice(2, 4)];

  return (
    <section className="product-recommendations page-section--compact" aria-label="Recommended products">
      <SectionHeading eyebrow="THE NAFFEEZ EDIT" title="You may also like" description="A selection shaped by the product you're viewing, your wishlist and the categories you return to." />
      <ProductFeatureCarousel products={visibleProducts} />
    </section>
  );
}
