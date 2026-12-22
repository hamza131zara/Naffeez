"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@/lib/catalog/types";
import { formatPKR } from "@/lib/format";
import { StoreIcon } from "@/components/store-icon";

type Props = { product: Product; showMedia?: boolean };

function readIds(key: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function ProductCard({ product, showMedia = true }: Props) {
  const [saved, setSaved] = useState(false);
  const [compared, setCompared] = useState(false);
  const [quickView, setQuickView] = useState(false);
  const [quickViewIndex, setQuickViewIndex] = useState(0);
  const [showSecondary, setShowSecondary] = useState(false);
  const cardImages = product.images.filter((image) => image.mediaRole !== "zoom");
  const primary = cardImages[0];
  const primaryVideo = !primary ? product.gallery.find((media) => media.mediaType === "video") : undefined;
  const secondary = cardImages[1];
  const quickViewMedia = product.gallery[quickViewIndex] ?? product.gallery[0];
  const compareAtPrice = product.compareAtPriceMinor && product.compareAtPriceMinor > product.basePriceMinor ? product.compareAtPriceMinor : null;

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
        setShowSecondary(true);
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && !event.currentTarget.contains(focused) && focused.closest(".product-card")) focused.blur();
      }} onFocusCapture={() => setShowSecondary(true)}>
        {showMedia && <div className="product-card__media">
          <Link className="product-card__image-link" href={"/products/" + product.slug} prefetch={false} aria-label={"View " + product.title}>
            {primary ? (
              <>
                <Image className="product-card__image product-card__image--primary" src={primary.src} alt={primary.alt} fill unoptimized sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw" />
                {secondary && showSecondary && <Image className="product-card__image product-card__image--secondary" src={secondary.src} alt={secondary.alt} fill unoptimized sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw" />}
              </>
            ) : primaryVideo ? (
              <>
                <video className="product-card__image product-card__image--primary" muted playsInline preload="metadata" aria-label={primaryVideo.alt || product.title}>
                  <source src={primaryVideo.src} type={primaryVideo.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} />
                </video>
                <span className="product-card__video-badge" aria-hidden="true">▶ VIDEO</span>
              </>
            ) : (
              <span className="image-empty"><span>NAFFEEZ</span><small>Product photography will appear here</small></span>
            )}
          </Link>
          <button className={"icon-action product-card__wishlist " + (saved ? "is-active" : "")} type="button" onClick={() => toggleList("naffeez-wishlist", saved, setSaved)} aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}><StoreIcon name="heart" size={18} /></button>
          <div className="product-card__hover-actions">
            <button type="button" className="icon-action" onClick={() => toggleList("naffeez-compare", compared, setCompared, 4)} aria-label="Toggle compare" aria-pressed={compared}><StoreIcon name="arrow-left-right" size={17} /></button>
            <button type="button" className="icon-action" onClick={() => { setQuickViewIndex(0); setQuickView(true); }} aria-label={"Quick view " + product.title}><StoreIcon name="eye" size={17} /></button>
          </div>
          <Link className="product-card__select" href={"/products/" + product.slug} prefetch={false}>Select options</Link>
          {product.variants.length > 0 && product.variants.every((variant) => !variant.isActive || variant.isInStock === false) && (
            <span className="stock-badge">Sold out</span>
          )}
        </div>}
        <div className="product-card__details">
          <Link href={"/products/" + product.slug} prefetch={false} className="product-card__title">{product.title}</Link>
          <div className="product-card__price-line"><span className="product-card__price">{formatPKR(product.basePriceMinor)}</span>{compareAtPrice && <del className="product-card__compare-price">{formatPKR(compareAtPrice)}</del>}</div>
        </div>
      </article>

      {quickView && typeof document !== "undefined" ? createPortal(
        <div className="dialog-backdrop quick-view-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuickView(false); }}>
          <section className="quick-view dialog-panel" role="dialog" aria-modal="true" aria-labelledby={"quick-view-" + product.id}>
            <button className="dialog-close" type="button" onClick={() => setQuickView(false)} aria-label="Close quick view"><StoreIcon name="close" size={18} /></button>
            <div className="quick-view__image">
              {quickViewMedia ? (
                quickViewMedia.mediaType === "video" ? (
                  <video key={quickViewMedia.id} controls autoPlay playsInline preload="metadata" aria-label={quickViewMedia.alt || product.title}>
                    <source src={quickViewMedia.src} type={quickViewMedia.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} />
                  </video>
                ) : (
                  <Image key={quickViewMedia.id} src={quickViewMedia.src} alt={quickViewMedia.alt} fill unoptimized sizes="(max-width: 720px) 95vw, 58vw" />
                )
              ) : <span className="image-empty">NAFFEEZ</span>}
              {product.gallery.length > 1 && <>
                <button type="button" className="quick-view__image-control quick-view__image-control--previous" onClick={() => setQuickViewIndex((current) => (current - 1 + product.gallery.length) % product.gallery.length)} aria-label="Previous product media">‹</button>
                <button type="button" className="quick-view__image-control quick-view__image-control--next" onClick={() => setQuickViewIndex((current) => (current + 1) % product.gallery.length)} aria-label="Next product media">›</button>
                <span className="quick-view__image-count">{quickViewIndex + 1} / {product.gallery.length}</span>
              </>}
            </div>
            <div className="quick-view__details">
              <p className="eyebrow">QUICK VIEW</p>
              <h2 id={"quick-view-" + product.id}>{product.title}</h2>
              <div className="quick-view__price-line"><strong>{formatPKR(product.basePriceMinor)}</strong>{compareAtPrice && <del>{formatPKR(compareAtPrice)}</del>}</div>
              <p>{product.description || "Explore product details, available options and gallery images in Naffeez Product Studio."}</p>
              <Link className="button button--primary" href={"/products/" + product.slug} prefetch={false}>Open Product Studio</Link>
            </div>
          </section>
        </div>, document.body
      ) : null}
    </>
  );
}