"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
  letterSpacing: { eyebrow: number; headline: number; subheading: number; primaryCta: number; secondaryCta: number; mediaNote: number };
  fontSizes: { eyebrow: number; headline: number; subheading: number; cta: number };
  textHighlights: string;
  overlayColor: string;
  overlayOpacity: number;
};

type HighlightRule = { word: string; color: string };

function getHighlightRules(value: unknown): HighlightRule[] {
  const source = typeof value === "string" ? value : "";
  return source.split(/\r?\n/).flatMap((line) => {
    const separator = line.lastIndexOf("|");
    if (separator < 1) return [];
    const word = line.slice(0, separator).trim();
    const color = line.slice(separator + 1).trim();
    return word && /^#[0-9a-f]{6}$/i.test(color) ? [{ word, color }] : [];
  }).slice(0, 40);
}

function renderHighlightedText(value: unknown, rules: HighlightRule[]): ReactNode {
  const text = typeof value === "string" ? value : "";
  if (!rules.length) return text;
  const matches: Array<{ start: number; end: number; color: string }> = [];
  const lower = text.toLocaleLowerCase();
  for (const rule of rules) {
    const needle = rule.word.toLocaleLowerCase();
    let from = 0;
    while (from < text.length) {
      const found = lower.indexOf(needle, from);
      if (found < 0) break;
      matches.push({ start: found, end: found + rule.word.length, color: rule.color });
      from = found + rule.word.length;
    }
  }
  matches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const segments: ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    if (match.start > cursor) segments.push(text.slice(cursor, match.start));
    segments.push(<span key={match.start + "-" + match.end} style={{ color: match.color }}>{text.slice(match.start, match.end)}</span>);
    cursor = match.end;
  }
  if (cursor < text.length) segments.push(text.slice(cursor));
  return segments;
}

function rgbFromHex(value: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return "0, 0, 0";
  const number = Number.parseInt(match[1], 16);
  return [number >> 16, (number >> 8) & 255, number & 255].join(", ");
}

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
  const highlightRules = activeSlide ? getHighlightRules(activeSlide.textHighlights) : [];
  const overlayStyle = activeSlide ? ({
    "--campaign-overlay-rgb": rgbFromHex(activeSlide.overlayColor),
    "--campaign-overlay-opacity": String(Math.max(0, Math.min(100, activeSlide.overlayOpacity)) / 100)
  } as CSSProperties) : undefined;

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
      style={{
        "--hero-font-eyebrow": activeSlide.fontSizes.eyebrow + "px",
        "--hero-font-headline": activeSlide.fontSizes.headline + "px",
        "--hero-font-subheading": activeSlide.fontSizes.subheading + "px",
        "--hero-font-cta": activeSlide.fontSizes.cta + "px"
      } as CSSProperties}
    >
      <div className="campaign-carousel__slide" key={activeSlide.id}>
        <div className="campaign-carousel__copy">
          {activeSlide.showEyebrow && activeSlide.eyebrow && <p className="eyebrow" style={{ letterSpacing: activeSlide.letterSpacing.eyebrow + "em" }}>{renderHighlightedText(activeSlide.eyebrow, highlightRules)}</p>}
          {activeSlide.showHeadline && activeSlide.headline.length > 0 ? (
            <h1>
              {activeSlide.headline.map((line, index) => (
                <span key={index} style={{ letterSpacing: activeSlide.letterSpacing.headline + "em" }}>{index > 0 && <br />}{renderHighlightedText(line, highlightRules)}</span>
              ))}
            </h1>
          ) : (
            <h1 className="sr-only">Naffeez — considered modern menswear for everyday style</h1>
          )}
          {activeSlide.showSubheading && activeSlide.subheading && <p className="campaign-carousel__description" style={{ letterSpacing: activeSlide.letterSpacing.subheading + "em" }}>{renderHighlightedText(activeSlide.subheading, highlightRules)}</p>}

          {(activeSlide.showPrimaryCta || activeSlide.showSecondaryCta) && (
            <div className="campaign-carousel__actions">
              {activeSlide.showPrimaryCta && activeSlide.primaryLabel && (
                <Link className="button button--primary" href={activeSlide.primaryHref} style={{ letterSpacing: activeSlide.letterSpacing.primaryCta + "em" }}>
                  {renderHighlightedText(activeSlide.primaryLabel, highlightRules)} <StoreIcon name="arrow-right" size={16} />
                </Link>
              )}
              {activeSlide.showSecondaryCta && activeSlide.secondaryLabel && (
                <Link className="button button--secondary" href={activeSlide.secondaryHref} style={{ letterSpacing: activeSlide.letterSpacing.secondaryCta + "em" }}>
                  {renderHighlightedText(activeSlide.secondaryLabel, highlightRules)}
                </Link>
              )}
            </div>
          )}

          {slides.length > 1 && (
            <div className="campaign-carousel__controls" aria-label="Campaign pagination">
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

        <div className="campaign-carousel__media" style={overlayStyle}>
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
              unoptimized
              priority={activeIndex === 0}
             
              sizes="(max-width: 900px) 100vw, 58vw"
            />
          ) : (
            <div className="campaign-carousel__placeholder">
              <strong>YOUR CAMPAIGN MEDIA</strong>
              <span>Add an image, or a direct MP4/WebM video file, in Admin → Store Settings.</span>
            </div>
          )}
          {activeSlide.showMediaNote && activeSlide.mediaNote && <span className="campaign-carousel__media-note" style={{ letterSpacing: activeSlide.letterSpacing.mediaNote + "em" }}>{renderHighlightedText(activeSlide.mediaNote, highlightRules)}</span>}
        </div>
      </div>
    </section>
  );
}
