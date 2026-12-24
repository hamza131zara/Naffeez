"use client";

import { useState } from "react";
import { saveStoreNavigation } from "@/app/admin/(protected)/store-settings/actions";
import type { StoreNavigationItem } from "@/lib/storefront/navigation";

function newId() {
  return "nav-" + Math.random().toString(36).slice(2, 10);
}

export function AdminStoreNavigationManager({ initialItems, initialAiStyleStudioEnabled = true }: {
  initialItems: StoreNavigationItem[];
  initialAiStyleStudioEnabled?: boolean;
}) {
  const [items, setItems] = useState<StoreNavigationItem[]>(initialItems);
  const [aiStyleStudioEnabled, setAiStyleStudioEnabled] = useState(initialAiStyleStudioEnabled);

  function update(id: string, changes: Partial<StoreNavigationItem>) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
  }
  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next.map((item, i) => ({ ...item, sort_order: (i + 1) * 10 }));
    });
  }

  return (
    <form action={saveStoreNavigation} className="admin-store-navigation-manager">
      <input type="hidden" name="navigation_json" value={JSON.stringify(items.map((item, index) => ({ ...item, sort_order: (index + 1) * 10 })))} />
      <input type="hidden" name="ai_style_studio_enabled" value={String(aiStyleStudioEnabled)} />
      <div className="admin-store-navigation-manager__intro">
        <div>
          <p className="eyebrow">STOREFRONT NAVIGATION</p>
          <h3>Choose what customers see in the main menu</h3>
          <p>Rename links, change their destinations, hide items or reorder them. Changes apply to desktop and mobile navigation.</p>
        </div>
        <span className="admin-status-pill">{items.filter((item) => item.enabled).length} visible</span>
      </div>
      <section className="admin-settings-panel admin-store-navigation-manager__feature">
        <div className="admin-panel-heading">
          <div>
            <p className="eyebrow">COMING SOON FEATURE</p>
            <h3>AI Style Studio</h3>
            <p>Show or hide the “AI Style Studio · Soon” label in the desktop and mobile storefront navigation.</p>
          </div>
          <span className={"admin-status-pill " + (aiStyleStudioEnabled ? "is-published" : "")}>
            {aiStyleStudioEnabled ? "Visible" : "Hidden"}
          </span>
        </div>
        <label className="admin-checkbox">
          <input
            type="checkbox"
            checked={aiStyleStudioEnabled}
            onChange={(event) => setAiStyleStudioEnabled(event.target.checked)}
          />
          Show AI Style Studio in the customer navbar
        </label>
      </section>
      <div className="admin-store-navigation-manager__items">
        {items.map((item, index) => (
          <article className="admin-store-navigation-manager__item" key={item.id}>
            <div className="admin-store-navigation-manager__order">
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={"Move " + item.label + " up"}>↑</button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === items.length - 1} aria-label={"Move " + item.label + " down"}>↓</button>
            </div>
            <label className="admin-field">
              <span>Menu label</span>
              <input value={item.label} maxLength={48} required onChange={(event) => update(item.id, { label: event.target.value })} />
            </label>
            <label className="admin-field">
              <span>Internal page path</span>
              <input value={item.href} maxLength={160} required placeholder="/shop" onChange={(event) => update(item.id, { href: event.target.value })} />
            </label>
            <label className="admin-checkbox">
              <input type="checkbox" checked={item.enabled} onChange={(event) => update(item.id, { enabled: event.target.checked })} />
              Show in menu
            </label>
            <button type="button" className="text-action text-action--danger" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} aria-label={"Remove " + item.label}>Remove</button>
          </article>
        ))}
      </div>
      <div className="admin-store-navigation-manager__actions">
        <button type="button" className="button button--secondary" onClick={() => setItems((current) => current.length >= 8 ? current : [...current, {
          id: newId(), label: "New link", href: "/shop", enabled: true, sort_order: (current.length + 1) * 10
        }])} disabled={items.length >= 8}>+ Add menu link</button>
        <button type="submit" className="button button--primary" disabled={!items.some((item) => item.enabled) || items.length === 0}>Save storefront navigation</button>
      </div>
      <p className="admin-field-help">Use internal paths such as /shop, /collections, /journal or /contact. Maximum eight links. Customer account, wishlist, search, bag and theme controls remain in the header actions.</p>
    </form>
  );
}
