"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "./theme-toggle";
import { StoreIcon } from "./store-icon";
import type { StoreNavigationItem } from "@/lib/storefront/navigation";
import { DEFAULT_STORE_NAVIGATION } from "@/lib/storefront/navigation";
import { parseCartLines } from "@/lib/cart/cart-helpers.mjs";

export function StoreHeader({ announcementText, navigationItems = DEFAULT_STORE_NAVIGATION }: {
  announcementText: string;
  navigationItems?: StoreNavigationItem[];
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [bagCount, setBagCount] = useState(0);
  useEffect(() => {
    const refreshCounts = () => {
      try {
        const saved: unknown = JSON.parse(window.localStorage.getItem("naffeez-wishlist") ?? "[]");
        const ids = Array.isArray(saved)
          ? saved.filter((item): item is string => typeof item === "string" && item.length > 0)
          : [];
        setWishlistCount(new Set(ids).size);
      } catch {
        setWishlistCount(0);
      }

      try {
        const lines = parseCartLines(window.localStorage.getItem("naffeez-cart-v1") ?? "[]");
        setBagCount(lines.reduce((total, line) => total + line.quantity, 0));
      } catch {
        setBagCount(0);
      }
    };

    refreshCounts();
    window.addEventListener("naffeez:wishlist-updated", refreshCounts);
    window.addEventListener("naffeez:cart-updated", refreshCounts);
    window.addEventListener("storage", refreshCounts);
    return () => {
      window.removeEventListener("naffeez:wishlist-updated", refreshCounts);
      window.removeEventListener("naffeez:cart-updated", refreshCounts);
      window.removeEventListener("storage", refreshCounts);
    };
  }, []);

  const countLabel = (count: number) => count > 99 ? "99+" : String(count);

  const visibleNavigation = navigationItems.filter((item) => item.enabled).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <>
      {announcementText && <aside className="announcement-bar" aria-label="Store announcement"><span className="announcement-bar__content">{announcementText}</span></aside>}
      <header className="site-header">
        <div className="site-header__inner container">
          <Link className="wordmark" href="/" aria-label="Naffeez home">NAFFEEZ</Link>

          <nav className="desktop-nav" aria-label="Main navigation">
            {visibleNavigation.map((item) => <Link href={item.href} key={item.id}>{item.label}</Link>)}
          </nav>

          <div className="header-actions">
            <Link className="header-action" href="/shop?focus=search" aria-label="Search products" title="Search products">
              <StoreIcon name="search" size={19} />
            </Link>
            <Link className="header-action header-action--account" href="/account" aria-label="Account" title="Account">
              <StoreIcon name="user" size={19} />
            </Link>
            <Link
              className="header-action header-action--counted"
              href="/wishlist"
              aria-label={wishlistCount ? "Wishlist, " + wishlistCount + " saved " + (wishlistCount === 1 ? "item" : "items") : "Wishlist"}
              title={wishlistCount ? wishlistCount + " saved " + (wishlistCount === 1 ? "item" : "items") : "Wishlist"}
            >
              <StoreIcon name="heart" size={19} />
              {wishlistCount > 0 && <span className="header-action__count" aria-live="polite">{countLabel(wishlistCount)}</span>}
            </Link>
            <Link
              className="header-action header-action--counted"
              href="/cart"
              aria-label={bagCount ? "Shopping bag, " + bagCount + " " + (bagCount === 1 ? "item" : "items") : "Shopping bag"}
              title={bagCount ? bagCount + " " + (bagCount === 1 ? "item" : "items") + " in your bag" : "Shopping bag"}
            >
              <StoreIcon name="bag" size={19} />
              {bagCount > 0 && <span className="header-action__count" aria-live="polite">{countLabel(bagCount)}</span>}
            </Link>
            <ThemeToggle />
            <button
              className="menu-toggle"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <StoreIcon name={menuOpen ? "close" : "menu"} size={21} />
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="mobile-nav container" id="mobile-navigation" aria-label="Mobile navigation">
            {visibleNavigation.map((item) => (
              <Link href={item.href} key={item.id} onClick={() => setMenuOpen(false)}>{item.label}</Link>
            ))}
            <Link href="/account" onClick={() => setMenuOpen(false)}>Account</Link>
            <Link href="/wishlist" onClick={() => setMenuOpen(false)}>Wishlist</Link>
            <Link href="/compare" onClick={() => setMenuOpen(false)}>Compare</Link>
            <Link href="/contact" onClick={() => setMenuOpen(false)}>Contact support</Link>
          </nav>
        )}
      </header>
    </>
  );
}
