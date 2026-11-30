"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ProductImage } from "@/lib/catalog/types";

export function ProductGallery({ images, productName }: { images: ProductImage[]; productName: string }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [slideshow, setSlideshow] = useState(false);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const active = useMemo(() => images[viewerIndex] ?? images[0], [images, viewerIndex]);
  const mosaicImages = images.slice(0, 4);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!viewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setViewerOpen(false); setSlideshow(false); }
      if (event.key === "ArrowLeft") setViewerIndex((current) => (current - 1 + images.length) % images.length);
      if (event.key === "ArrowRight") setViewerIndex((current) => (current + 1) % images.length);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [viewerOpen, images.length]);

  useEffect(() => {
    if (!viewerOpen || !slideshow || images.length < 2) return;
    const timer = window.setInterval(() => setViewerIndex((current) => (current + 1) % images.length), 3200);
    return () => window.clearInterval(timer);
  }, [viewerOpen, slideshow, images.length]);

  function openViewer(index: number) {
    setViewerIndex(index);
    setZoomed(false);
    setViewerOpen(true);
  }

  function moveBy(amount: -1 | 1) {
    setViewerIndex((current) => (current + amount + images.length) % images.length);
    setZoomed(false);
  }

  async function toggleFullscreen() {
    const element = viewerRef.current;
    if (!element) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      window.dispatchEvent(new CustomEvent("naffeez:notice", { detail: "Full-screen viewing is not available in this browser." }));
    }
  }

  if (!images.length) {
    return <div className="product-gallery__empty image-empty"><span>NAFFEEZ</span><small>Product images will appear when the catalog is populated.</small></div>;
  }

  return (
    <div className="product-gallery">
      <div className="product-gallery__mosaic">
        {mosaicImages.map((image, index) => (
          <button className="product-gallery__tile" type="button" key={image.id} onClick={() => openViewer(index)} aria-label={"Open image " + (index + 1) + " of " + images.length}>
            <Image src={image.src} alt={image.alt || productName} fill priority={index < 2} sizes="(max-width: 900px) 50vw, 32vw" unoptimized />
            {image.detailLabel && <span>{image.detailLabel}</span>}
            <i aria-hidden="true">⌕</i>
          </button>
        ))}
      </div>
      {images.length > 4 && (
        <div className="product-gallery__thumbs" aria-label="More product images">
          {images.map((image, index) => (
            <button className="gallery-thumb" type="button" key={image.id} onClick={() => openViewer(index)} aria-label={"Open " + (image.detailLabel || "image " + (index + 1))}>
              <Image src={image.src} alt="" fill sizes="80px" unoptimized />
            </button>
          ))}
        </div>
      )}

      {mounted && viewerOpen && active && createPortal(
        <div className="product-lightbox" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) { setViewerOpen(false); setSlideshow(false); }
        }}>
          <section className="product-lightbox__panel" ref={viewerRef} role="dialog" aria-modal="true" aria-label={productName + " image gallery"}>
            <div className="product-lightbox__topbar">
              <span>{viewerIndex + 1} / {images.length}</span>
              <div>
                <button type="button" onClick={() => setZoomed((value) => !value)} aria-label={zoomed ? "Fit image to screen" : "Zoom image"}>{zoomed ? "−" : "⌕"}</button>
                {images.length > 1 && <button type="button" onClick={() => setSlideshow((value) => !value)} aria-label={slideshow ? "Pause slideshow" : "Play slideshow"}>{slideshow ? "Ⅱ" : "▶"}</button>}
                <button type="button" onClick={toggleFullscreen} aria-label="Toggle full screen">□</button>
                <button type="button" onClick={() => { setViewerOpen(false); setSlideshow(false); }} aria-label="Close gallery">×</button>
              </div>
            </div>
            <button type="button" className="product-lightbox__arrow product-lightbox__arrow--previous" onClick={() => moveBy(-1)} aria-label="Previous image">‹</button>
            <div className={"product-lightbox__image" + (zoomed ? " is-zoomed" : "")}>
              <Image key={active.id} src={zoomed && active.zoomSrc ? active.zoomSrc : active.src} alt={active.alt || productName} fill sizes="100vw" unoptimized />
            </div>
            <button type="button" className="product-lightbox__arrow product-lightbox__arrow--next" onClick={() => moveBy(1)} aria-label="Next image">›</button>
            <div className="product-lightbox__filmstrip">
              {images.map((image, index) => (
                <button type="button" key={image.id} className={index === viewerIndex ? "is-active" : ""} onClick={() => { setViewerIndex(index); setZoomed(false); }} aria-label={"Show image " + (index + 1)}>
                  <Image src={image.src} alt="" fill sizes="74px" unoptimized />
                </button>
              ))}
            </div>
          </section>
        </div>,
        document.body
      )}
    </div>
  );
}
