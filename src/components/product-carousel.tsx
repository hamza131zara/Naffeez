"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { ProductCard } from "@/components/product-card";

const INTERVAL_MS = 3000;

export function ProductCarousel({ products, forceCarousel = false }: { products: Product[]; forceCarousel?: boolean }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [animated, setAnimated] = useState(false);
  const shouldLoop = products.length > 1 && (products.length > 4 || forceCarousel);
  const loopedProducts = shouldLoop ? [...products, ...products, ...products] : products;

  useEffect(() => {
    const measure = () => {
      const first = trackRef.current?.firstElementChild as HTMLElement | null;
      if (!first || !trackRef.current) return;
      const gap = Number.parseFloat(window.getComputedStyle(trackRef.current).columnGap || "0");
      setStep(first.getBoundingClientRect().width + gap);
      setIndex(shouldLoop ? products.length : 0);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setAnimated(true)));
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (viewportRef.current) observer?.observe(viewportRef.current);
    return () => observer?.disconnect();
  }, [products.length, shouldLoop]);

  useEffect(() => {
    if (!shouldLoop || paused || step <= 0 || !animated) return;
    const timer = window.setInterval(() => setIndex((current) => current + 1), INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [shouldLoop, paused, step, animated]);

  function handleTransitionEnd(event: React.TransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !shouldLoop || index < products.length * 2) return;
    setAnimated(false);
    setIndex(products.length);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => setAnimated(true)));
  }

  if (!products.length) return null;
  if (!shouldLoop) {
    return <div className="product-grid">{products.map((product) => <ProductCard product={product} key={product.id} />)}</div>;
  }

  return (
    <div className="product-carousel" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
    }}>
      <div className="product-carousel__viewport" ref={viewportRef} aria-label="Selected products carousel">
        <div
          className={"product-carousel__track" + (animated ? " is-animated" : "")}
          ref={trackRef}
          style={{ transform: "translate3d(" + (-index * step) + "px, 0, 0)" }}
          onTransitionEnd={handleTransitionEnd}
        >
          {loopedProducts.map((product, itemIndex) => (
            <div className="product-carousel__item" key={product.id + "-" + itemIndex}>
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
