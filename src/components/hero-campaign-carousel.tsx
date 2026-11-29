"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { StoreIcon } from "@/components/store-icon";

export type HeroCampaignSlide = {
  id: string;
  eyebrow: string;
  headline: string[];
  subheading: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  videoUrl: string | null;
  imageUrl: string | null;
  posterUrl: string | null;
  mediaAlt: string;
  mediaNote: string;
};

export function HeroCampaignCarousel({ slides }: { slides: HeroCampaignSlide[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [manualPaused, setManualPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [motionOverride, setMotionOverride] = useState(false);
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);
  const [pageHidden, setPageHidden] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activeSlide = slides[activeIndex] ?? slides[0];
  const isPaused = manualPaused || hoverPaused || focusPaused || (prefersReducedMotion && !motionOverride);
  const videoFailed = activeSlide ? failedVideoId === activeSlide.id : false;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => {
      setPrefersReducedMotion(mediaQuery.matches);
      if (mediaQuery.matches) {
        setMotionOverride(false);
        setManualPaused(true);
      }
    };
    updatePreference();
    mediaQuery.addEventListener?.("change", updatePreference);
    return () => mediaQuery.removeEventListener?.("change", updatePreference);
  }, []);

  useEffect(() => {
    const updateVisibility = () => setPageHidden(document.visibilityState === "hidden");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isPaused || pageHidden || prefersReducedMotion) {
      video.pause();
      return;
    }
    void video.play().catch(() => undefined);
  }, [activeIndex, isPaused, pageHidden, prefersReducedMotion, videoFailed]);

  useEffect(() => {
    if (slides.length < 2 || isPaused) return;
    const interval = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 9000);
    return () => window.clearInterval(interval);
  }, [isPaused, slides.length]);

  function moveTo(index: number) {
    setActiveIndex((index + slides.length) % slides.length);
    setManualPaused(true);
    setMotionOverride(false);
  }

  function togglePlayback() {
    setManualPaused((paused) => !paused);
    if (prefersReducedMotion) setMotionOverride((override) => !override);
  }

  const manualPlaybackPaused = manualPaused || (prefersReducedMotion && !motionOverride);

  if (!activeSlide) return null;

  const poster = activeSlide.posterUrl || activeSlide.imageUrl;

  return (
    <section
      className="hero hero-carousel"
      aria-label="Naffeez campaign carousel"
      aria-roledescription="carousel"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocusCapture={() => setFocusPaused(true)}
      onBlurCapture={() => setFocusPaused(false)}
    >
      <div className="hero__copy" key={activeSlide.id}>
        <p className="eyebrow">{activeSlide.eyebrow}</p>
        <h1>
          {activeSlide.headline.map((line, index) => (
            <span key={index}>{index > 0 && <br />}{line}</span>
          ))}
        </h1>
        {activeSlide.subheading && <p>{activeSlide.subheading}</p>}
        <div className="hero__actions">
          <Link className="button button--primary" href={activeSlide.primaryHref}>
            {activeSlide.primaryLabel} <StoreIcon name="arrow-right" size={16} />
          </Link>
          {activeSlide.secondaryLabel && (
            <Link className="button button--secondary" href={activeSlide.secondaryHref}>
              {activeSlide.secondaryLabel}
            </Link>
          )}
        </div>

        {slides.length > 1 && (
          <div className="hero__carousel-controls" aria-label="Campaign carousel controls">
            <button type="button" className="hero__carousel-arrow" aria-label="Previous campaign" onClick={() => moveTo(activeIndex - 1)}>←</button>
            <span className="hero__carousel-count">{String(activeIndex + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
            <button type="button" className="hero__carousel-arrow" aria-label="Next campaign" onClick={() => moveTo(activeIndex + 1)}>→</button>
            <button
              type="button"
              className="hero__carousel-play"
              aria-label={manualPlaybackPaused ? "Play automatic campaign rotation" : "Pause automatic campaign rotation"}
              aria-pressed={!manualPlaybackPaused}
              onClick={togglePlayback}
            >
              {manualPlaybackPaused ? "Play" : "Pause"}
            </button>
            <div className="hero__carousel-dots" aria-label="Choose campaign">
              {slides.map((slide, index) => (
                <button
                  key={slide.id}
                  type="button"
                  className={"hero__carousel-dot" + (index === activeIndex ? " is-active" : "")}
                  aria-label={`Show campaign ${index + 1}`}
                  aria-current={index === activeIndex ? "true" : undefined}
                  onClick={() => moveTo(index)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="hero__media" key={activeSlide.id}>
        {activeSlide.videoUrl && !videoFailed ? (
          <video
            ref={videoRef}
            className="hero__media-asset"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster={poster || undefined}
            aria-label={activeSlide.mediaAlt}
            onError={() => setFailedVideoId(activeSlide.id)}
          >
            <source src={activeSlide.videoUrl} />
          </video>
        ) : activeSlide.imageUrl || poster ? (
          <Image
            className="hero__media-asset"
            src={activeSlide.imageUrl || poster || ""}
            alt={activeSlide.mediaAlt}
            fill
            priority={activeIndex === 0}
            unoptimized
            sizes="(max-width: 900px) 100vw, 58vw"
          />
        ) : (
          <div className="hero__media-placeholder">
            <strong>YOUR CAMPAIGN MEDIA</strong>
            <span>Add an image, or a muted looping video with a poster, in Admin → Store Settings.</span>
          </div>
        )}
        {activeSlide.mediaNote && <span className="hero__media-note">{activeSlide.mediaNote}</span>}
      </div>
    </section>
  );
}
