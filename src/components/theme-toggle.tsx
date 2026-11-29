"use client";

import { useEffect } from "react";
import { StoreIcon } from "./store-icon";

type ThemePreference = "light" | "dark" | "system";
const ORDER: ThemePreference[] = ["light", "dark", "system"];

function getPreference(): ThemePreference {
  const value = window.localStorage.getItem("naffeez-theme");
  return value === "dark" || value === "system" ? value : "light";
}

function applyTheme(preference: ThemePreference) {
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = preference;
  window.localStorage.setItem("naffeez-theme", preference);
}

export function ThemeToggle() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const initial = getPreference();
    applyTheme(initial);

    const onSystemChange = () => {
      if (getPreference() === "system") applyTheme("system");
    };

    media.addEventListener("change", onSystemChange);
    return () => media.removeEventListener("change", onSystemChange);
  }, []);

  function cycleTheme() {
    const current = getPreference();
    const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
    applyTheme(next);
  }

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={cycleTheme}
      aria-label="Change theme preference"
      title="Change theme: Light, Dark, System"
    >
      <StoreIcon name="sun" size={16} />
      <span className="theme-toggle__label">Theme</span>
    </button>
  );
}
