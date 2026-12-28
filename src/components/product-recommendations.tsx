"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Category, Product } from "@/lib/catalog/types";
import { getRelatedProducts } from "@/lib/catalog/recommendations.mjs";
import { ProductFeatureCarousel } from "@/components/product-feature-carousel";
import { SectionHeading } from "@/components/section-heading";
import type { ProductDetailPageSettings } from "@/lib/storefront/product-detail-settings";

function readIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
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
    let active = true;
    const sync = () => {
      if (!active) return;
      const wishlist = readIds("naffeez-wishlist");
      const recent = readIds("naffeez-recently-viewed");
      const nextRecent = [
        currentProduct.id,
        ...recent.filter((id) => id !== currentProduct.id)
      ].slice(0, 12);
      try {
        window.localStorage.setItem("naffeez-recently-viewed", JSON.stringify(nextRecent));
      } catch {
        // Continue with category-only recommendations if storage is unavailable.
      }
      setWishlistIds(wishlist);
      setRecentIds(nextRecent);
    };
    const timer = window.setTimeout(sync, 0);
    const onWishlistUpdated = () => sync();
    window.addEventListener("naffeez:wishlist-updated", onWishlistUpdated);
    window.addEventListener("storage", onWishlistUpdated);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("naffeez:wishlist-updated", onWishlistUpdated);
      window.removeEventListener("storage", onWishlistUpdated);
    };
  }, [currentProduct.id]);

  const recommendations = useMemo(() => getRelatedProducts(
    currentProduct,
    products,
    categories,
    settings.recommendationsMaxProducts,
    {
      scope: settings.recommendationsScope,
      wishlistIds,
      recentIds
    }
  ), [
    currentProduct,
    products,
    categories,
    settings.recommendationsMaxProducts,
    settings.recommendationsScope,
    wishlistIds,
    recentIds
  ]);

  if (!settings.recommendationsEnabled || recommendations.length < 2) return null;
  const showCarousel = settings.recommendationsLayout === "automatic" && recommendations.length >= 4;

  return (
    <section className="product-recommendations page-section--compact" aria-label="Related products">
      <SectionHeading
        eyebrow={settings.recommendationsEyebrow}
        title={settings.recommendationsTitle}
        description={settings.recommendationsDescription}
      />
      {showCarousel ? (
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
