export type StoreNavigationItem = {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
  sort_order: number;
};

export type StoreNavigationConfig = {
  items: StoreNavigationItem[];
  aiStyleStudioEnabled: boolean;
};

export const DEFAULT_STORE_NAVIGATION: StoreNavigationItem[] = [
  { id: "shop", label: "Shop", href: "/shop", enabled: true, sort_order: 10 },
  { id: "collections", label: "Collections", href: "/collections", enabled: true, sort_order: 20 },
  { id: "new-arrivals", label: "New Arrivals", href: "/new-arrivals", enabled: true, sort_order: 30 },
  { id: "journal", label: "Journal", href: "/journal", enabled: true, sort_order: 40 }
];

export const DEFAULT_AI_STYLE_STUDIO_ENABLED = true;

function normalizeItems(raw: unknown): StoreNavigationItem[] {
  if (!Array.isArray(raw)) return DEFAULT_STORE_NAVIGATION;
  const items = raw.flatMap((entry, index): StoreNavigationItem[] => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    const label = typeof item.label === "string" ? item.label.trim() : "";
    const href = typeof item.href === "string" ? item.href.trim() : "";
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !label || label.length > 48
      || !href.startsWith("/") || href.startsWith("//") || href.length > 160) return [];
    return [{
      id,
      label,
      href,
      enabled: item.enabled === true,
      sort_order: typeof item.sort_order === "number" && Number.isFinite(item.sort_order) ? item.sort_order : (index + 1) * 10
    }];
  }).slice(0, 8);
  return items.length ? items.sort((a, b) => a.sort_order - b.sort_order) : DEFAULT_STORE_NAVIGATION;
}

export function normalizeStoreNavigationConfig(value: unknown): StoreNavigationConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { items: DEFAULT_STORE_NAVIGATION, aiStyleStudioEnabled: DEFAULT_AI_STYLE_STUDIO_ENABLED };
  }
  const raw = value as Record<string, unknown>;
  return {
    items: normalizeItems(raw.items),
    // Older saved navigation records did not have this property; keep their current visible default.
    aiStyleStudioEnabled: typeof raw.ai_style_studio_enabled === "boolean"
      ? raw.ai_style_studio_enabled
      : DEFAULT_AI_STYLE_STUDIO_ENABLED
  };
}

export function normalizeStoreNavigation(value: unknown): StoreNavigationItem[] {
  return normalizeStoreNavigationConfig(value).items;
}
