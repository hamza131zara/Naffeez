"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  getProductGalleryZoomOrigin,
  panProductGalleryZoomOrigin,
  type ProductGalleryZoomOrigin
} from "@/lib/catalog/product-gallery-zoom.mjs";
import type { ProductMedia } from "@/lib/catalog/types";

type GalleryPointerDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  width: number;
  height: number;
  origin: ProductGalleryZoomOrigin;
  moved: boolean;
};

const CENTER_ORIGIN: ProductGalleryZoomOrigin = { x: 50, y: 50 };

export function ProductGallery({ images, productName }: { images: ProductMedia[]; productName: string }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<ProductGalleryZoomOrigin>(CENTER_ORIGIN);
  const [slideshow, setSlideshow] = useState(false);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const imageFrameRef = useRef<HTMLDivElement | null>(null);
  const pointerDragRef = useRef<GalleryPointerDrag | null>(null);
  const suppressClickRef = useRef(false);
  const active = useMemo(() => images[viewerIndex] ?? images[0], [images, viewerIndex]);
  const mosaicImages = images.slice(0, 4);

  function resetZoom() {
    setZoomed(false);
    setZoomOrigin(CENTER_ORIGIN);
    pointerDragRef.current = null;
    suppressClickRef.current = false;
  }

  function closeViewer() {
    resetZoom();
    setViewerOpen(false);
    setSlideshow(false);
  }

  function openViewer(index: number) {
    resetZoom();
    setViewerIndex(index);
    setViewerOpen(true);
  }

  function moveBy(amount: -1 | 1) {
    resetZoom();
    setViewerIndex((current) => (current + amount + images.length) % images.length);
  }

  function selectViewerIndex(index: number) {
    resetZoom();
    setViewerIndex(index);
  }

  function toggleZoom(origin?: ProductGalleryZoomOrigin) {
    if (active?.mediaType !== "image") return;
    if (zoomed) {
      resetZoom();
      return;
    }
    setZoomOrigin(origin ?? CENTER_ORIGIN);
    setZoomed(true);
  }

  function handleImageClick(event: React.MouseEvent<HTMLDivElement>) {
    if (active?.mediaType !== "image") return;
    if (event.detail === 0) {
      toggleZoom();
      return;
    }
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (zoomed) {
      resetZoom();
      return;
    }
    const rect = imageFrameRef.current?.getBoundingClientRect();
    setZoomOrigin(rect
      ? getProductGalleryZoomOrigin(event.clientX, event.clientY, rect)
      : CENTER_ORIGIN);
    setZoomed(true);
  }

  function handleImageKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (active?.mediaType !== "image" || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    toggleZoom();
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!zoomed || active?.mediaType !== "image" || event.button !== 0) return;
    const frame = event.currentTarget;
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    pointerDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: rect.width,
      height: rect.height,
      origin: zoomOrigin,
      moved: false
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 3) return;

    event.preventDefault();
    drag.moved = true;
    setZoomOrigin(panProductGalleryZoomOrigin(
      drag.origin,
      deltaX,
      deltaY,
      drag.width,
      drag.height,
      2
    ));
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    pointerDragRef.current = null;
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  useEffect(() => {
    if (!viewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setZoomed(false);
        setZoomOrigin(CENTER_ORIGIN);
        pointerDragRef.current = null;
        setViewerOpen(false);
        setSlideshow(false);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        setZoomed(false);
        setZoomOrigin(CENTER_ORIGIN);
        pointerDragRef.current = null;
        setViewerIndex((current) => (current + (event.key === "ArrowLeft" ? -1 : 1) + images.length) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [viewerOpen, images.length]);

  useEffect(() => {
    if (!viewerOpen || !slideshow || images.length < 2) return;
    const timer = window.setInterval(() => {
      setZoomed(false);
      setZoomOrigin(CENTER_ORIGIN);
      pointerDragRef.current = null;
      setViewerIndex((current) => (current + 1) % images.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [viewerOpen, slideshow, images.length]);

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
              <Image src={media.src} alt={media.alt || productName} fill priority={index < 2} sizes="(max-width: 900px) 50vw, 32vw" unoptimized />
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
                media.posterSrc ? <Image src={media.posterSrc} alt="" fill sizes="80px" unoptimized /> :
                  <video muted playsInline preload="none"><source src={media.src} type={media.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} /></video>
              ) : (
                <Image src={media.src} alt="" fill sizes="80px" unoptimized />
              )}
              {media.mediaType === "video" && <span className="gallery-thumb__video-indicator" aria-hidden="true">▶</span>}
            </button>
          ))}
        </div>
      )}

      {viewerOpen && active && typeof document !== "undefined" && createPortal(
        <div className="product-lightbox" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeViewer();
        }}>
          <section className="product-lightbox__panel" ref={viewerRef} role="dialog" aria-modal="true" aria-label={productName + " product gallery"}>
            <div className="product-lightbox__topbar">
              <span>{viewerIndex + 1} / {images.length} · {active.mediaType.toUpperCase()}</span>
              <div>
                {active.mediaType === "image" && (
                  <button
                    type="button"
                    className="product-lightbox__zoom-button"
                    onClick={() => toggleZoom()}
                    aria-label={zoomed ? "Fit image to screen at 100 percent" : "Zoom image to 200 percent"}
                    aria-pressed={zoomed}
                    title={zoomed ? "Fit image · 100%" : "Zoom image · 200%"}
                  >
                    <span aria-hidden="true">{zoomed ? "−" : "⌕"}</span>
                    <span>{zoomed ? "100%" : "200%"}</span>
                  </button>
                )}
                {images.length > 1 && <button type="button" onClick={() => setSlideshow((value) => !value)} aria-label={slideshow ? "Pause slideshow" : "Play slideshow"}>{slideshow ? "Ⅱ" : "▶"}</button>}
                <button type="button" onClick={toggleFullscreen} aria-label="Toggle full screen">□</button>
                <button type="button" onClick={closeViewer} aria-label="Close gallery">×</button>
              </div>
            </div>
            <button type="button" className="product-lightbox__arrow product-lightbox__arrow--previous" onClick={() => moveBy(-1)} aria-label="Previous media">‹</button>
            <div
              ref={imageFrameRef}
              className={"product-lightbox__image" + (zoomed && active.mediaType === "image" ? " is-zoomed" : "")}
              role={active.mediaType === "image" ? "button" : undefined}
              tabIndex={active.mediaType === "image" ? 0 : undefined}
              aria-label={active.mediaType === "image" ? (zoomed ? "Image zoomed to 200 percent. Activate to fit to 100 percent." : "Activate to zoom image to 200 percent.") : undefined}
              onClick={handleImageClick}
              onKeyDown={handleImageKeyDown}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDragStart={(event) => event.preventDefault()}
            >
              {active.mediaType === "video" ? (
                <video key={active.id} controls autoPlay playsInline preload="auto" poster={active.posterSrc || undefined} aria-label={active.alt || productName}>
                  <source src={active.src} type={active.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} />
                  Your browser does not support this product video.
                </video>
              ) : (
                <Image
                  key={active.id}
                  src={zoomed && active.zoomSrc ? active.zoomSrc : active.src}
                  alt={active.alt || productName}
                  fill
                  sizes="100vw"
                  unoptimized
                  draggable={false}
                  style={{ transformOrigin: zoomOrigin.x + "% " + zoomOrigin.y + "%" }}
                />
              )}
            </div>
            <button type="button" className="product-lightbox__arrow product-lightbox__arrow--next" onClick={() => moveBy(1)} aria-label="Next media">›</button>
            <div className="product-lightbox__filmstrip">
              {images.map((media, index) => (
                <button type="button" key={media.id} className={index === viewerIndex ? "is-active" : ""} onClick={() => selectViewerIndex(index)} aria-label={"Show " + media.mediaType + " " + (index + 1)}>
                  {media.mediaType === "video" ? (
                    media.posterSrc ? <Image src={media.posterSrc} alt="" fill sizes="74px" unoptimized /> :
                      <video muted playsInline preload="none"><source src={media.src} type={media.src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} /></video>
                  ) : (
                    <Image src={media.src} alt="" fill sizes="74px" unoptimized />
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
