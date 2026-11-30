"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Product } from "@/lib/catalog/types";

export function ProductFeatureCarousel({ products }: { products: Product[] }) {
  const [activeIndex, setActiveIndex] = useState(Math.min(2, Math.max(0, products.length - 1)));
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setActiveIndex(Math.min(2, Math.max(0, products.length - 1)));
  }, [products.length]);

  useEffect(() => {
    if (paused || products.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % products.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [paused, products.length]);

  if (!products.length) return null;

  return (
    <div
      className="product-feature-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <button
        className="product-feature-carousel__control"
        type="button"
        onClick={() => setActiveIndex((current) => (current - 1 + products.length) % products.length)}
        aria-label="Previous recommended product"
      >‹</button>
      <div className="product-feature-carousel__track" role="list" aria-label="Recommended products">
        {products.map((product, index) => {
          const image = product.images[0];
          const active = index === activeIndex;
          return (
            <Link
              className={"product-feature-carousel__item" + (active ? " is-center" : "")}
              href={"/products/" + product.slug}
              key={product.id}
              role="listitem"
              aria-label={"View " + product.title}
              aria-current={active ? "true" : undefined}
              onPointerEnter={() => setActiveIndex(index)}
              onFocus={() => setActiveIndex(index)}
              data-active={active ? "true" : "false"}
            >
              <span className="product-feature-carousel__image">
                {image
                  ? <Image src={image.src} alt={image.alt || product.title} fill sizes="(max-width: 767px) 30vw, 20vw" unoptimized />
                  : <span className="image-empty"><strong>NAFFEEZ</strong></span>}
              </span>
            </Link>
          );
        })}
      </div>
      <button
        className="product-feature-carousel__control"
        type="button"
        onClick={() => setActiveIndex((current) => (current + 1) % products.length)}
        aria-label="Next recommended product"
      >›</button>
    </div>
  );
}
