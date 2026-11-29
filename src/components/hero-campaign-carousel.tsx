"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { StoreIcon } from "@/components/store-icon";

export type HeroCampaignSlide = {
  id: string;
  eyebrow: string;
  showEyebrow: boolean;
  headline: string[];
  showHeadline: boolean;
  subheading: string;
  showSubheading: boolean;
  primaryLabel: string;
  showPrimaryCta: boolean;
  primaryHref: string;
  secondaryLabel: string;
  showSecondaryCta: boolean;
  secondaryHref: string;
  videoUrl: string | null;
  imageUrl: string | null;
  posterUrl: string | null;
  mediaAlt: string;
  mediaNote: string;
  showMediaNote: boolean;
};

const IMAGE_SLIDE_DURATION_MS = 9000;

export function HeroCampaignCarousel({ slides }: { slides: HeroCampaignSlide[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activeSlide = slides[activeIndex] ?? slides[0];
  const activeSlideId = activeSlide?.id;
  const activeVideoUrl = activeSlide?.videoUrl;
  const videoFailed = activeSlideId ? failedVideoId === activeSlideId : false;
  const poster = activeSlide ? activeSlide.posterUrl || activeSlide.imageUrl : null;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeSlide?.videoUrl || videoFailed) return;

    // Muted, inline video autoplays on supported browsers. If playback is rejected,
    // use the poster/image fallback instead of leaving the campaign stuck.
    void video.play().catch(() => setFailedVideoId(activeSlide.id));
  }, [activeSlide?.id, activeSlide?.videoUrl, videoFailed]);

  useEffect(() => {
    if (!activeSlideId || slides.length < 2) return;
    if (activeVideoUrl && !videoFailed) return;

    const timeout = window.setTimeout(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, IMAGE_SLIDE_DURATION_MS);

    return () => window.clearTimeout(timeout);
  }, [activeIndex, activeSlideId, activeVideoUrl, slides.length, videoFailed]);

  function advanceToNext() {
    setActiveIndex((current) => (current + 1) % slides.length);
  }

  function moveTo(index: number) {
    // Pagination dots let visitors select a campaign without stopping autoplay.
    setActiveIndex((index + slides.length) % slides.length);
  }

  if (!activeSlide) return null;

  return (
    <section
      className="campaign-carousel"
      aria-label="Naffeez campaign carousel"
      aria-roledescription="carousel"
    >
      <div className="campaign-carousel__slide" key={activeSlide.id}>
        <div className="campaign-carousel__copy">
          {activeSlide.showEyebrow && activeSlide.eyebrow && <p className="eyebrow">{activeSlide.eyebrow}</p>}
          {activeSlide.showHeadline && activeSlide.headline.length > 0 && (
            <h1>
              {activeSlide.headline.map((line, index) => (
                <span key={index}>{index > 0 && <br />}{line}</span>
              ))}
            </h1>
          )}
          {activeSlide.showSubheading && activeSlide.subheading && <p className="campaign-carousel__description">{activeSlide.subheading}</p>}

          {(activeSlide.showPrimaryCta || activeSlide.showSecondaryCta) && (
            <div className="campaign-carousel__actions">
              {activeSlide.showPrimaryCta && activeSlide.primaryLabel && (
                <Link className="button button--primary" href={activeSlide.primaryHref}>
                  {activeSlide.primaryLabel} <StoreIcon name="arrow-right" size={16} />
                </Link>
              )}
              {activeSlide.showSecondaryCta && activeSlide.secondaryLabel && (
                <Link className="button button--secondary" href={activeSlide.secondaryHref}>
                  {activeSlide.secondaryLabel}
                </Link>
              )}
            </div>
          )}

          {slides.length > 1 && (
            <div className="campaign-carousel__controls" aria-label="Campaign pagination">
              <span className="campaign-carousel__count" aria-live="polite">
                {String(activeIndex + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
              </span>
              <div className="campaign-carousel__dots" aria-label="Choose a campaign">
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
              preload="auto"
              poster={poster || undefined}
              aria-label={activeSlide.mediaAlt}
              onEnded={advanceToNext}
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
              <span>Add an image, or a direct MP4/WebM video file, in Admin → Store Settings.</span>
            </div>
          )}
          {activeSlide.showMediaNote && activeSlide.mediaNote && <span className="campaign-carousel__media-note">{activeSlide.mediaNote}</span>}
        </div>
      </div>
    </section>
  );
}
