"use client";

import { useEffect, useState } from "react";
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
  const [preference, setPreference] = useState<ThemePreference>("light");

  useEffect(() => {
    let active = true;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (getPreference() === "system") applyTheme("system");
    };

    const initial = getPreference();
    if (active) {
      setPreference(initial);
      applyTheme(initial);
    }

    media.addEventListener("change", onSystemChange);
    return () => {
      active = false;
      media.removeEventListener("change", onSystemChange);
    };
  }, []);

  function cycleTheme() {
    const current = getPreference();
    const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
    setPreference(next);
    applyTheme(next);
  }

  const icon = preference === "dark" ? "moon" : preference === "light" ? "sun" : "monitor";

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={cycleTheme}
      aria-label={"Theme preference: " + preference + ". Activate to change theme."}
      title={"Theme: " + preference}
    >
      <StoreIcon name={icon} size={16} />
      <span className="theme-toggle__label">{preference === "system" ? "System" : preference === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}
