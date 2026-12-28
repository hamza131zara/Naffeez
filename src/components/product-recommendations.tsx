"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Category, Product } from "@/lib/catalog/types";
import { rankRelatedProducts } from "@/lib/catalog/recommendations";
import { ProductFeatureCarousel } from "@/components/product-feature-carousel";
import { SectionHeading } from "@/components/section-heading";
import type { ProductDetailPageSettings } from "@/lib/storefront/product-detail-settings";

function readIds(key: string): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

export function ProductRecommendations({ currentProduct, products, categories, settings }: {
  currentProduct: Product;
  products: Product[];
  categories: Category[];
  settings: ProductDetailPageSettings;
}) {
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      setWishlistIds(readIds("naffeez-wishlist"));
      setRecentIds(readIds("naffeez-recently-viewed"));
    };
    sync();
    try {
      const nextRecent = [currentProduct.id, ...readIds("naffeez-recently-viewed").filter((id) => id !== currentProduct.id)].slice(0, 12);
      window.localStorage.setItem("naffeez-recently-viewed", JSON.stringify(nextRecent));
    } catch {
      // Recommendations remain category-based when browser storage is unavailable.
    }
    window.addEventListener("naffeez:wishlist-updated", sync);
    return () => window.removeEventListener("naffeez:wishlist-updated", sync);
  }, [currentProduct.id]);

  const recommendations = useMemo(() => rankRelatedProducts({
    currentProduct,
    products,
    categories,
    wishlistIds,
    recentIds,
    scope: settings.recommendationsScope,
    limit: settings.recommendationsMaxProducts
  }), [
    currentProduct,
    products,
    categories,
    wishlistIds,
    recentIds,
    settings.recommendationsScope,
    settings.recommendationsMaxProducts
  ]);

  if (!settings.recommendationsEnabled || recommendations.length < 2) return null;

  const useCarousel = settings.recommendationsLayout === "automatic" && recommendations.length >= 4;

  return (
    <section className="product-recommendations page-section--compact" aria-label="Related products">
      <SectionHeading
        eyebrow={settings.recommendationsEyebrow}
        title={settings.recommendationsTitle}
        description={settings.recommendationsDescription}
      />
      {useCarousel ? (
        <ProductFeatureCarousel products={recommendations} />
      ) : (
        <div className="product-recommendations__grid" role="list" aria-label="Related products">
          {recommendations.map((product) => {
            const image = product.images[0];
            return (
              <Link className="product-recommendations__grid-item" href={"/products/" + product.slug} key={product.id} role="listitem">
                <span className="product-recommendations__grid-image">
                  {image
                    ? <Image src={image.src} alt={image.alt || product.title} fill sizes="(max-width: 767px) 46vw, (max-width: 1100px) 30vw, 22vw" unoptimized />
                    : <span className="image-empty"><strong>NAFFEEZ</strong></span>}
                </span>
                <strong>{product.title}</strong>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
