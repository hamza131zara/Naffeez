"use client";

import { useEffect, useRef, type ChangeEvent } from "react";
import { StoreIcon } from "./store-icon";
import { normalizeThemePreference } from "@/lib/theme-preference.mjs";

function applyTheme(preference: "light" | "dark") {
  document.documentElement.dataset.theme = preference;
  document.documentElement.dataset.themePreference = preference;
  try {
    window.localStorage.setItem("naffeez-theme", preference);
  } catch {
    // The visual theme still works when storage is unavailable; it just won't persist.
  }
}

export function ThemeToggle() {
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The head bootstrap applies the saved theme before first paint.
    // Read that resolved root state so Dark mode never flashes a Light switch.
    let savedPreference: string | null = null;
    try {
      savedPreference = window.localStorage.getItem("naffeez-theme");
    } catch {
      // The pre-paint bootstrap already falls back to Light if storage is unavailable.
    }
    const preference = document.documentElement.dataset.theme === "dark"
      ? "dark"
      : normalizeThemePreference(savedPreference);
    if (inputRef.current) inputRef.current.checked = preference === "dark";
    document.documentElement.dataset.theme = preference;
    document.documentElement.dataset.themePreference = preference;
    wrapperRef.current?.setAttribute("data-ready", "true");
  }, []);

  function onThemeChange(event: ChangeEvent<HTMLInputElement>) {
    applyTheme(event.currentTarget.checked ? "dark" : "light");
  }

  return (
    <div ref={wrapperRef} className="theme-toggle" data-ready="false" title="Switch between day and night themes">
      <input
        ref={inputRef}
        id="naffeez-theme-toggle"
        className="theme-toggle__input"
        type="checkbox"
        defaultChecked={false}
        onChange={onThemeChange}
        aria-label="Toggle day and night mode"
      />
      <label className="theme-toggle__track" htmlFor="naffeez-theme-toggle">
        <span className="theme-toggle__thumb" aria-hidden="true">
          <span className="theme-toggle__sun"><StoreIcon name="sun" size={18} /></span>
          <span className="theme-toggle__moon"><StoreIcon name="moon" size={16} /></span>
          <span className="theme-toggle__crater theme-toggle__crater--one" />
          <span className="theme-toggle__crater theme-toggle__crater--two" />
          <span className="theme-toggle__crater theme-toggle__crater--three" />
        </span>
      </label>
    </div>
  );
}
