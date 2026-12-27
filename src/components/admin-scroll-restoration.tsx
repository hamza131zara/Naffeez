"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const ADMIN_SCROLL_KEY = "naffeez-admin-scroll-position";

type StoredScroll = {
  pathname: string;
  scrollY: number;
  savedAt: number;
};

export function AdminScrollRestoration() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(ADMIN_SCROLL_KEY);
      if (!raw) return;
      const stored = JSON.parse(raw) as StoredScroll;
      window.sessionStorage.removeItem(ADMIN_SCROLL_KEY);
      if (stored.pathname !== pathname || Date.now() - stored.savedAt > 30000) return;
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: Math.max(0, stored.scrollY), behavior: "auto" });
        });
      });
    } catch {
      try { window.sessionStorage.removeItem(ADMIN_SCROLL_KEY); } catch { /* Storage may be blocked. */ }
    }
  }, [pathname, search]);

  useEffect(() => {
    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (!form.closest(".admin-content, .admin-settings-page, .admin-settings-panel")) return;
      try {
        window.sessionStorage.setItem(ADMIN_SCROLL_KEY, JSON.stringify({
          pathname: window.location.pathname,
          scrollY: window.scrollY,
          savedAt: Date.now()
        } satisfies StoredScroll));
      } catch {
        // Saving should continue normally when browser storage is unavailable.
      }
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  return null;
}
