"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { ProductCard } from "@/components/product-card";

const INTERVAL_MS = 3000;

export function ProductCarousel({ products, forceCarousel = false, showMedia = true, ariaLabel = "Selected products carousel" }: { products: Product[]; forceCarousel?: boolean; showMedia?: boolean; ariaLabel?: string }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [animated, setAnimated] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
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
    const timer = window.setTimeout(() => setIndex((current) => current + 1), INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [shouldLoop, paused, step, animated, index]);

  function handleTransitionEnd(event: React.TransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !shouldLoop) return;
    if (index >= products.length * 2) {
      setAnimated(false); setIndex(products.length);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setAnimated(true)));
    } else if (index < products.length) {
      setAnimated(false); setIndex(products.length * 2 - 1);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => setAnimated(true)));
    }
  }

  function moveBy(amount: -1 | 1) { if (shouldLoop) setIndex((current) => current + amount); }
  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    if (touchStartX === null) return;
    const delta = event.changedTouches[0]?.clientX - touchStartX;
    if (typeof delta === "number" && Math.abs(delta) > 44) moveBy(delta < 0 ? 1 : -1);
    setTouchStartX(null);
  }

  if (!products.length) return null;
  if (!shouldLoop) {
    return <div className="product-grid">{products.map((product) => <ProductCard product={product} key={product.id} showMedia={showMedia} />)}</div>;
  }

  return (
    <div className="product-carousel" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
    }}>
      <div className="product-carousel__controls" aria-label="Product carousel controls">
        <button type="button" className="product-carousel__nav" onClick={() => moveBy(-1)} aria-label="Previous products">‹</button>
        <button type="button" className="product-carousel__nav" onClick={() => moveBy(1)} aria-label="Next products">›</button>
      </div>
      <div className="product-carousel__viewport" ref={viewportRef} aria-label={ariaLabel} onTouchStart={(event) => setTouchStartX(event.touches[0]?.clientX ?? null)} onTouchEnd={handleTouchEnd}>
        <div
          className={"product-carousel__track" + (animated ? " is-animated" : "")}
          ref={trackRef}
          style={{ transform: "translate3d(" + (-index * step) + "px, 0, 0)" }}
          onTransitionEnd={handleTransitionEnd}
        >
          {loopedProducts.map((product, itemIndex) => (
            <div className="product-carousel__item" key={product.id + "-" + itemIndex}>
              <ProductCard product={product} showMedia={showMedia} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
