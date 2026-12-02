"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        "expired-callback"?: () => void;
        "error-callback"?: () => void;
        theme?: "light" | "dark" | "auto";
      }) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

export function TurnstileWidget({ onToken }: { onToken: (token: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    function renderWidget() {
      if (!container.current || !window.turnstile || !siteKey || widgetId.current) return;
      widgetId.current = window.turnstile.render(container.current, {
        sitekey: siteKey,
        theme: "auto",
        callback: onToken,
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken("")
      });
    }
    renderWidget();
    return () => {
      widgetId.current = null;
      onToken("");
    };
  }, [siteKey, onToken]);

  if (!siteKey) {
    return <p className="auth-field-note">Human verification will appear here after the Staging Turnstile site key is configured.</p>;
  }

  return <>
    <Script
      src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      strategy="afterInteractive"
      onLoad={() => {
        if (container.current && window.turnstile && !widgetId.current) {
          widgetId.current = window.turnstile.render(container.current, {
            sitekey: siteKey,
            theme: "auto",
            callback: onToken,
            "expired-callback": () => onToken(""),
            "error-callback": () => onToken("")
          });
        }
      }}
    />
    <div ref={container} className="auth-turnstile" aria-label="Human verification challenge" />
  </>;
}
