"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FocusEvent } from "react";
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

const IMAGE_SLIDE_DURATION_MS = 9000;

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
  const pendingVideoAdvance = useRef(false);

  const activeSlide = slides[activeIndex] ?? slides[0];
  const reducedMotionPause = prefersReducedMotion && !motionOverride;
  const rotationPaused = manualPaused || hoverPaused || focusPaused || reducedMotionPause;
  const videoPaused = manualPaused || pageHidden || reducedMotionPause;
  const videoFailed = activeSlide ? failedVideoId === activeSlide.id : false;
  const poster = activeSlide ? activeSlide.posterUrl || activeSlide.imageUrl : null;
  const manualPlaybackPaused = manualPaused || reducedMotionPause;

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
    if (!video || !activeSlide?.videoUrl || videoFailed) return;
    if (videoPaused) {
      video.pause();
      return;
    }
    void video.play().catch(() => setFailedVideoId(activeSlide.id));
  }, [activeSlide?.id, activeSlide?.videoUrl, videoFailed, videoPaused]);

  useEffect(() => {
    if (!activeSlide || slides.length < 2 || rotationPaused) return;
    if (activeSlide.videoUrl && !videoFailed) return;

    const timeout = window.setTimeout(() => {
      pendingVideoAdvance.current = false;
      setActiveIndex((current) => (current + 1) % slides.length);
    }, IMAGE_SLIDE_DURATION_MS);

    return () => window.clearTimeout(timeout);
  }, [activeIndex, activeSlide?.id, activeSlide?.videoUrl, rotationPaused, slides.length, videoFailed]);

  function advanceToNext() {
    pendingVideoAdvance.current = false;
    setActiveIndex((current) => (current + 1) % slides.length);
  }

  function handleVideoEnded() {
    if (rotationPaused) {
      pendingVideoAdvance.current = true;
      return;
    }
    advanceToNext();
  }

  function handleMouseLeave() {
    setHoverPaused(false);
    if (pendingVideoAdvance.current && !focusPaused && !manualPaused && !reducedMotionPause) {
      advanceToNext();
    }
  }

  function handleBlur(event: FocusEvent<HTMLElement>) {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && event.currentTarget.contains(nextTarget)) return;

    setFocusPaused(false);
    if (pendingVideoAdvance.current && !hoverPaused && !manualPaused && !reducedMotionPause) {
      advanceToNext();
    }
  }

  function moveTo(index: number) {
    pendingVideoAdvance.current = false;
    setActiveIndex((index + slides.length) % slides.length);
    setManualPaused(true);
    setMotionOverride(false);
  }

  function togglePlayback() {
    if (manualPlaybackPaused) {
      setManualPaused(false);
      if (prefersReducedMotion) setMotionOverride(true);
      setHoverPaused(false);
      setFocusPaused(false);
      if (pendingVideoAdvance.current) advanceToNext();
      return;
    }
    setManualPaused(true);
    setMotionOverride(false);
  }

  if (!activeSlide) return null;

  return (
    <section
      className="campaign-carousel"
      aria-label="Naffeez campaign carousel"
      aria-roledescription="carousel"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={() => setFocusPaused(true)}
      onBlurCapture={handleBlur}
    >
      <div className="campaign-carousel__slide" key={activeSlide.id}>
        <div className="campaign-carousel__copy">
          <p className="eyebrow">{activeSlide.eyebrow}</p>
          <h1>
            {activeSlide.headline.map((line, index) => (
              <span key={index}>{index > 0 && <br />}{line}</span>
            ))}
          </h1>
          {activeSlide.subheading && <p className="campaign-carousel__description">{activeSlide.subheading}</p>}

          <div className="campaign-carousel__actions">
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
            <div className="campaign-carousel__controls" aria-label="Campaign carousel controls">
              <button type="button" className="campaign-carousel__arrow" aria-label="Previous campaign" onClick={() => moveTo(activeIndex - 1)}>←</button>
              <span className="campaign-carousel__count">{String(activeIndex + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
              <button type="button" className="campaign-carousel__arrow" aria-label="Next campaign" onClick={() => moveTo(activeIndex + 1)}>→</button>
              <button
                type="button"
                className="campaign-carousel__play"
                aria-label={manualPlaybackPaused ? "Play automatic campaign rotation" : "Pause automatic campaign rotation"}
                aria-pressed={!manualPlaybackPaused}
                onClick={togglePlayback}
              >
                {manualPlaybackPaused ? "Play" : "Pause"}
              </button>
              <div className="campaign-carousel__dots" aria-label="Choose campaign">
                {slides.map((slide, index) => (
                  <button
                    key={slide.id}
                    type="button"
                    className={"campaign-carousel__dot" + (index === activeIndex ? " is-active" : "")}
                    aria-label={"Show campaign " + (index + 1)}
                    aria-current={index === activeIndex ? "true" : undefined}
                    onClick={() => moveTo(index)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="campaign-carousel__media">
          {activeSlide.videoUrl && !videoFailed ? (
            <video
              ref={videoRef}
              className="campaign-carousel__asset"
              autoPlay
              muted
              playsInline
              preload="metadata"
              poster={poster || undefined}
              aria-label={activeSlide.mediaAlt}
              onEnded={handleVideoEnded}
              onError={() => setFailedVideoId(activeSlide.id)}
            >
              <source src={activeSlide.videoUrl} />
            </video>
          ) : activeSlide.imageUrl || poster ? (
            <Image
              className="campaign-carousel__asset"
              src={activeSlide.imageUrl || poster || ""}
              alt={activeSlide.mediaAlt}
              fill
              priority={activeIndex === 0}
              unoptimized
              sizes="(max-width: 900px) 100vw, 58vw"
            />
          ) : (
            <div className="campaign-carousel__placeholder">
              <strong>YOUR CAMPAIGN MEDIA</strong>
              <span>Add an image, or a muted video with a poster, in Admin → Store Settings.</span>
            </div>
          )}
          {activeSlide.mediaNote && <span className="campaign-carousel__media-note">{activeSlide.mediaNote}</span>}
        </div>
      </div>
    </section>
  );
}
