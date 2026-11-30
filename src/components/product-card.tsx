"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@/lib/catalog/types";
import { formatPKR } from "@/lib/format";
import { StoreIcon } from "@/components/store-icon";

type Props = { product: Product };

function readIds(key: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function ProductCard({ product }: Props) {
  const [saved, setSaved] = useState(false);
  const [compared, setCompared] = useState(false);
  const [quickView, setQuickView] = useState(false);
  const [quickViewIndex, setQuickViewIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const isStagingSample = product.slug.startsWith("sample-");
  const primary = product.images[0];
  const secondary = product.images.find((image) => image.id !== primary?.id && image.mediaRole !== "zoom");
  const quickViewImage = product.images[quickViewIndex] ?? primary;
  const compareAtPrice = product.compareAtPriceMinor && product.compareAtPriceMinor > product.basePriceMinor ? product.compareAtPriceMinor : null;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!quickView) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setQuickView(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [quickView]);

  useEffect(() => {
    let active = true;

    async function syncSavedState() {
      await Promise.resolve();
      if (!active) return;
      setSaved(readIds("naffeez-wishlist").includes(product.id));
      setCompared(readIds("naffeez-compare").includes(product.id));
    }

    void syncSavedState();
    window.addEventListener("naffeez:wishlist-updated", syncSavedState);
    window.addEventListener("naffeez:compare-updated", syncSavedState);

    return () => {
      active = false;
      window.removeEventListener("naffeez:wishlist-updated", syncSavedState);
      window.removeEventListener("naffeez:compare-updated", syncSavedState);
    };
  }, [product.id]);

  function toggleList(key: string, value: boolean, setter: (next: boolean) => void, max?: number) {
    const ids = readIds(key);
    if (value) {
      window.localStorage.setItem(key, JSON.stringify(ids.filter((id) => id !== product.id)));
      window.dispatchEvent(new Event(key === "naffeez-wishlist" ? "naffeez:wishlist-updated" : "naffeez:compare-updated"));
      setter(false);
      return;
    }
    if (max && ids.filter((id) => id !== product.id).length >= max) {
      window.dispatchEvent(new CustomEvent("naffeez:notice", { detail: "Compare is limited to " + max + " products." }));
      return;
    }
    window.localStorage.setItem(key, JSON.stringify([...ids.filter((id) => id !== product.id), product.id]));
    window.dispatchEvent(new Event(key === "naffeez-wishlist" ? "naffeez:wishlist-updated" : "naffeez:compare-updated"));
    setter(true);
  }

  return (
    <>
      <article className="product-card" onPointerEnter={(event) => {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && !event.currentTarget.contains(focused) && focused.closest(".product-card")) focused.blur();
      }}>
        <div className="product-card__media">
          <Link className="product-card__image-link" href={"/products/" + product.slug} aria-label={"View " + product.title}>
            {primary ? (
              <>
                <Image className="product-card__image product-card__image--primary" src={primary.src} alt={primary.alt} fill sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw" unoptimized />
                {secondary && <Image className="product-card__image product-card__image--secondary" src={secondary.src} alt={secondary.alt} fill sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw" unoptimized />}
              </>
            ) : (
              <span className="image-empty"><span>NAFFEEZ</span><small>Product photography will appear here</small></span>
            )}
          </Link>
          {isStagingSample && <span className="sample-content-badge">STAGING SAMPLE · NOT FOR SALE</span>}
          <button className={"icon-action product-card__wishlist " + (saved ? "is-active" : "")} type="button" onClick={() => toggleList("naffeez-wishlist", saved, setSaved)} aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}><StoreIcon name="heart" size={18} /></button>
          <div className="product-card__hover-actions">
            <button type="button" className="icon-action" onClick={() => toggleList("naffeez-compare", compared, setCompared, 4)} aria-label="Toggle compare" aria-pressed={compared}><StoreIcon name="arrow-left-right" size={17} /></button>
            <button type="button" className="icon-action" onClick={() => { setQuickViewIndex(0); setQuickView(true); }} aria-label={"Quick view " + product.title}><StoreIcon name="eye" size={17} /></button>
          </div>
          <Link className="product-card__select" href={"/products/" + product.slug}>Select options</Link>
          {product.variants.length > 0 && product.variants.every((variant) => !variant.isActive || variant.isInStock === false) && (
            <span className="stock-badge">Sold out</span>
          )}
        </div>
        <div className="product-card__details">
          <Link href={"/products/" + product.slug} className="product-card__title">{product.title}</Link>
          <div className="product-card__price-line"><span className="product-card__price">{formatPKR(product.basePriceMinor)}</span>{compareAtPrice && <del className="product-card__compare-price">{formatPKR(compareAtPrice)}</del>}</div>
          {isStagingSample && <small className="sample-content-note">Demo price · staging only</small>}
        </div>
      </article>

      {mounted && quickView ? createPortal(
        <div className="dialog-backdrop quick-view-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuickView(false); }}>
          <section className="quick-view dialog-panel" role="dialog" aria-modal="true" aria-labelledby={"quick-view-" + product.id}>
            <button className="dialog-close" type="button" onClick={() => setQuickView(false)} aria-label="Close quick view"><StoreIcon name="close" size={18} /></button>
            <div className="quick-view__image">
              {quickViewImage ? <Image key={quickViewImage.id} src={quickViewImage.src} alt={quickViewImage.alt} fill sizes="(max-width: 720px) 95vw, 58vw" unoptimized /> : <span className="image-empty">NAFFEEZ</span>}
              {product.images.length > 1 && <>
                <button type="button" className="quick-view__image-control quick-view__image-control--previous" onClick={() => setQuickViewIndex((current) => (current - 1 + product.images.length) % product.images.length)} aria-label="Previous product image">‹</button>
                <button type="button" className="quick-view__image-control quick-view__image-control--next" onClick={() => setQuickViewIndex((current) => (current + 1) % product.images.length)} aria-label="Next product image">›</button>
                <span className="quick-view__image-count">{quickViewIndex + 1} / {product.images.length}</span>
              </>}
            </div>
            <div className="quick-view__details">
              <p className="eyebrow">QUICK VIEW</p>
              <h2 id={"quick-view-" + product.id}>{product.title}</h2>
              <div className="quick-view__price-line"><strong>{formatPKR(product.basePriceMinor)}</strong>{compareAtPrice && <del>{formatPKR(compareAtPrice)}</del>}</div>
              <p>{product.description || "Explore product details, available options and gallery images in Naffeez Product Studio."}</p>
              <Link className="button button--primary" href={"/products/" + product.slug}>Open Product Studio</Link>
            </div>
          </section>
        </div>, document.body
      ) : null}
    </>
  );
}