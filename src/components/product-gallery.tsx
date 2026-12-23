"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ProductMedia } from "@/lib/catalog/types";

export function ProductGallery({ images, productName }: { images: ProductMedia[]; productName: string }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [slideshow, setSlideshow] = useState(false);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const active = useMemo(() => images[viewerIndex] ?? images[0], [images, viewerIndex]);
  const mosaicImages = images.slice(0, 4);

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
    return <div className="product-gallery__empty image-empty"><span>NAFFEEZ</span><small>Product images and videos will appear when the gallery is populated.</small></div>;
  }

  return (
    <div className="product-gallery">
      <div className="product-gallery__mosaic">
        {mosaicImages.map((media, index) => (
          <button className="product-gallery__tile" type="button" key={media.id} onClick={() => openViewer(index)} aria-label={"Open " + media.mediaType + " " + (index + 1) + " of " + images.length}>
            {media.mediaType === "video" ? (
              <video
                className="product-gallery__video"
                muted
                playsInline
                preload="metadata"
                poster={media.posterSrc || undefined}
                aria-label={media.alt || productName}
              >
                <source src={media.src} type={media.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} />
              </video>
            ) : (
              <Image src={media.src} alt={media.alt || productName} fill priority={index === 0} unoptimized sizes="(max-width: 900px) 50vw, 32vw" />
            )}
            {media.mediaType === "video" && <span className="product-gallery__video-badge" aria-hidden="true">▶ VIDEO</span>}
            {media.detailLabel && <span>{media.detailLabel}</span>}
            <i aria-hidden="true">⌕</i>
          </button>
        ))}
      </div>
      {images.length > 4 && (
        <div className="product-gallery__thumbs" aria-label="More product media">
          {images.map((media, index) => (
            <button className="gallery-thumb" type="button" key={media.id} onClick={() => openViewer(index)} aria-label={"Open " + (media.detailLabel || media.mediaType + " " + (index + 1))}>
              {media.mediaType === "video" ? (
                media.posterSrc ? <Image src={media.posterSrc} alt="" fill unoptimized sizes="80px" /> :
                  <video muted playsInline preload="none"><source src={media.src} type={media.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} /></video>
              ) : (
                <Image src={media.src} alt="" fill unoptimized sizes="80px" />
              )}
              {media.mediaType === "video" && <span className="gallery-thumb__video-indicator" aria-hidden="true">▶</span>}
            </button>
          ))}
        </div>
      )}

      {viewerOpen && active && typeof document !== "undefined" && createPortal(
        <div className="product-lightbox" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) { setViewerOpen(false); setSlideshow(false); }
        }}>
          <section className="product-lightbox__panel" ref={viewerRef} role="dialog" aria-modal="true" aria-label={productName + " product gallery"}>
            <div className="product-lightbox__topbar">
              <span>{viewerIndex + 1} / {images.length} · {active.mediaType.toUpperCase()}</span>
              <div>
                {active.mediaType === "image" && <button type="button" onClick={() => setZoomed((value) => !value)} aria-label={zoomed ? "Fit image to screen" : "Zoom image"}>{zoomed ? "−" : "⌕"}</button>}
                {images.length > 1 && <button type="button" onClick={() => setSlideshow((value) => !value)} aria-label={slideshow ? "Pause slideshow" : "Play slideshow"}>{slideshow ? "Ⅱ" : "▶"}</button>}
                <button type="button" onClick={toggleFullscreen} aria-label="Toggle full screen">□</button>
                <button type="button" onClick={() => { setViewerOpen(false); setSlideshow(false); }} aria-label="Close gallery">×</button>
              </div>
            </div>
            <button type="button" className="product-lightbox__arrow product-lightbox__arrow--previous" onClick={() => moveBy(-1)} aria-label="Previous media">‹</button>
            <div className={"product-lightbox__image" + (zoomed && active.mediaType === "image" ? " is-zoomed" : "")}>
              {active.mediaType === "video" ? (
                <video key={active.id} controls autoPlay playsInline preload="auto" poster={active.posterSrc || undefined} aria-label={active.alt || productName}>
                  <source src={active.src} type={active.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} />
                  Your browser does not support this product video.
                </video>
              ) : (
                <Image key={active.id} src={zoomed && active.zoomSrc ? active.zoomSrc : active.src} alt={active.alt || productName} fill unoptimized sizes="100vw" />
              )}
            </div>
            <button type="button" className="product-lightbox__arrow product-lightbox__arrow--next" onClick={() => moveBy(1)} aria-label="Next media">›</button>
            <div className="product-lightbox__filmstrip">
              {images.map((media, index) => (
                <button type="button" key={media.id} className={index === viewerIndex ? "is-active" : ""} onClick={() => { setViewerIndex(index); setZoomed(false); }} aria-label={"Show " + media.mediaType + " " + (index + 1)}>
                  {media.mediaType === "video" ? (
                    media.posterSrc ? <Image src={media.posterSrc} alt="" fill unoptimized sizes="74px" /> :
                      <video muted playsInline preload="none"><source src={media.src} type={media.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} /></video>
                  ) : (
                    <Image src={media.src} alt="" fill unoptimized sizes="74px" />
                  )}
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
