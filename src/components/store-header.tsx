"use client";

import Link from "next/link";
import { useState } from "react";
import { ThemeToggle } from "./theme-toggle";
import { StoreIcon } from "./store-icon";
import type { StoreNavigationItem } from "@/lib/storefront/navigation";
import { DEFAULT_STORE_NAVIGATION } from "@/lib/storefront/navigation";

export function StoreHeader({ announcementText, navigationItems = DEFAULT_STORE_NAVIGATION, aiStyleStudioEnabled = true }: {
  announcementText: string;
  navigationItems?: StoreNavigationItem[];
  aiStyleStudioEnabled?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const visibleNavigation = navigationItems.filter((item) => item.enabled).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <>
      {announcementText && <aside className="announcement-bar" aria-label="Store announcement"><span className="announcement-bar__content">{announcementText}</span></aside>}
      <header className="site-header">
        <div className="site-header__inner container">
          <Link className="wordmark" href="/" aria-label="Naffeez home">NAFFEEZ</Link>

          <nav className="desktop-nav" aria-label="Main navigation">
            {visibleNavigation.map((item) => <Link href={item.href} key={item.id}>{item.label}</Link>)}
            {aiStyleStudioEnabled && <span className="nav-coming-soon" aria-label="AI Style Studio coming soon">AI STYLE STUDIO <small>SOON</small></span>}
          </nav>

          <div className="header-actions">
            <Link className="header-action" href="/shop?focus=search" aria-label="Search products" title="Search products">
              <StoreIcon name="search" size={19} />
            </Link>
            <Link className="header-action header-action--account" href="/account" aria-label="Account" title="Account">
              <StoreIcon name="user" size={19} />
            </Link>
            <Link className="header-action" href="/wishlist" aria-label="Wishlist" title="Wishlist">
              <StoreIcon name="heart" size={19} />
            </Link>
            <Link className="header-action" href="/cart" aria-label="Shopping bag" title="Shopping bag">
              <StoreIcon name="bag" size={19} />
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
            {aiStyleStudioEnabled && <span className="nav-coming-soon" aria-label="AI Style Studio coming soon">AI STYLE STUDIO <small>SOON</small></span>}
            {aiStyleStudioEnabled && <span className="nav-coming-soon" aria-label="AI Style Studio coming soon">AI STYLE STUDIO <small>SOON</small></span>}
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
