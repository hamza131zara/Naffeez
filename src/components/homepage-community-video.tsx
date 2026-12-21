"use client";

import { useEffect, useRef } from "react";

type HomepageCommunityVideoProps = {
  src: string;
  poster?: string | null;
  label?: string;
};

export function HomepageCommunityVideo({ src, poster, label }: HomepageCommunityVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let isVisible = false;
    let observer: IntersectionObserver | null = null;

    const playWhenVisible = () => {
      if (reducedMotion || !isVisible || document.visibilityState !== "visible") return;
      // Muted playback is required by browser autoplay policies on mobile and desktop.
      video.muted = true;
      const playback = video.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {
          // Keep native controls available so the visitor can start playback manually.
        });
      }
    };

    const handleDocumentVisibility = () => {
      if (document.visibilityState === "hidden") {
        video.pause();
      } else {
        playWhenVisible();
      }
    };

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver((entries) => {
        const entry = entries.find((item) => item.target === video);
        if (!entry) return;

        isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
        if (isVisible) {
          playWhenVisible();
        } else {
          video.pause();
        }
      }, {
        threshold: [0, 0.2, 0.5],
        rootMargin: "0px 0px -8% 0px"
      });
      observer.observe(video);
    } else {
      // Older browsers without IntersectionObserver still get the requested autoplay.
      isVisible = true;
      playWhenVisible();
    }

    document.addEventListener("visibilitychange", handleDocumentVisibility);

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleDocumentVisibility);
      video.pause();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      controls
      muted
      loop
      playsInline
      preload="metadata"
      poster={poster ?? undefined}
      aria-label={label || "Naffeez community story video"}
    >
      <source src={src} type={src.toLowerCase().includes(".webm") ? "video/webm" : "video/mp4"} />
      Your browser does not support the Naffeez community video.
    </video>
  );
}
