"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import type { AdminRole } from "@/lib/supabase/authorization";

type NavLink = {
  label: string;
  href: string;
  roles?: AdminRole[];
  exact?: boolean;
};
type NavGroup = {
  label: string;
  items: NavLink[];
  roles?: AdminRole[];
};
type NavEntry = NavLink | NavGroup;

const CONTENT_ROLES: AdminRole[] = ["super_admin", "admin", "content_manager"];
const INVENTORY_ROLES: AdminRole[] = ["super_admin", "admin"];
const ORDER_ROLES: AdminRole[] = ["super_admin", "admin", "fulfillment"];
const ADMIN_ROLES: AdminRole[] = ["super_admin", "admin"];

const NAVIGATION: NavEntry[] = [
  { label: "Overview", href: "/admin" },
  {
    label: "Orders",
    items: [
      { label: "All orders", href: "/admin/orders", roles: ORDER_ROLES },
      { label: "Create manual order", href: "/admin/orders/new", roles: ADMIN_ROLES },
      { label: "Payment review", href: "/admin/payments", roles: ADMIN_ROLES },
      { label: "Customers", href: "/admin/customers", roles: ORDER_ROLES }
    ]
  },
  {
    label: "Products",
    items: [
      { label: "All products", href: "/admin/products/all", roles: CONTENT_ROLES },
      { label: "Add new product", href: "/admin/products/new", roles: CONTENT_ROLES },
      { label: "Categories & sub-categories", href: "/admin/products/categories", roles: CONTENT_ROLES },
      { label: "Product details page", href: "/admin/products/product-details-page", roles: CONTENT_ROLES },
      { label: "Collections", href: "/admin/collections", roles: CONTENT_ROLES },
      { label: "Journal & Pages", href: "/admin/journal", roles: CONTENT_ROLES }
    ]
  },
  {
    label: "Inventory",
    items: [
      { label: "Stock overview", href: "/admin/inventory", roles: INVENTORY_ROLES },
      { label: "Receive stock", href: "/admin/inventory/volumes", roles: INVENTORY_ROLES },
      { label: "Sales & profit", href: "/admin/inventory/reports", roles: INVENTORY_ROLES }
    ],
    roles: INVENTORY_ROLES
  },
  {
    label: "Security & Support",
    roles: ADMIN_ROLES,
    items: [
      { label: "Account recovery", href: "/admin/account-recovery", roles: ADMIN_ROLES },
      { label: "Security settings", href: "/admin/security", roles: ["super_admin"] }
    ]
  },
  {
    label: "Site Settings",
    roles: CONTENT_ROLES,
    items: [
      { label: "Homepage Settings", href: "/admin/store-settings", roles: CONTENT_ROLES, exact: true },
      { label: "Homepage section editor", href: "/admin/store-settings/homepage-sections", roles: CONTENT_ROLES, exact: true },
      { label: "Store Navigation", href: "/admin/store-settings/navigation", roles: CONTENT_ROLES, exact: true },
      { label: "Category Size Guides", href: "/admin/store-settings/size-guides", roles: CONTENT_ROLES, exact: true },
      { label: "Store Identity & Contact", href: "/admin/store-settings/identity", roles: ["super_admin"], exact: true },
      { label: "Delivery & Policies", href: "/admin/store-settings/delivery", roles: ["super_admin"], exact: true },
      { label: "COD, Bank & Easypaisa", href: "/admin/store-settings/payments", roles: ["super_admin"], exact: true },
      { label: "Checkout Operations", href: "/admin/checkout-settings", roles: ADMIN_ROLES }
    ]
  },
  { label: "Notifications & Email", href: "/admin/notifications", roles: ADMIN_ROLES },
  { label: "Promotions & Gift Cards", href: "/admin/promotions", roles: ADMIN_ROLES }
];

function isGroup(entry: NavEntry): entry is NavGroup {
  return "items" in entry;
}

export function AdminShell({ children, email, role, newOrderCount = 0 }: {
  children: React.ReactNode;
  email: string;
  role: AdminRole;
  newOrderCount?: number;
}) {
  const pathname = usePathname();

  useEffect(() => {
    const storageKey = "naffeez-admin-scroll-position";
    let observer: MutationObserver | null = null;
    let cleanupTimer: number | null = null;

    const stopWatching = () => {
      observer?.disconnect();
      observer = null;
      if (cleanupTimer !== null) window.clearTimeout(cleanupTimer);
      cleanupTimer = null;
    };

    const restore = () => {
      try {
        const raw = window.sessionStorage.getItem(storageKey);
        if (!raw) return true;
        const saved = JSON.parse(raw) as { path?: string; search?: string; top?: number; left?: number; at?: number };
        if (saved.path !== window.location.pathname || !Number.isFinite(saved.at) || Date.now() - Number(saved.at) > 30000) {
          window.sessionStorage.removeItem(storageKey);
          return true;
        }
        if (!document.querySelector(".admin-main .auth-message--success, .admin-main .auth-message--error, .admin-main [role='alert'].auth-message, .admin-main [role='status'].auth-message")) return false;
        window.sessionStorage.removeItem(storageKey);
        window.requestAnimationFrame(() => window.scrollTo({
          top: Number(saved.top) || 0,
          left: Number(saved.left) || 0,
          behavior: "auto"
        }));
        return true;
      } catch {
        window.sessionStorage.removeItem(storageKey);
        return true;
      }
    };

    const watchForSaveResult = () => {
      stopWatching();
      observer = new MutationObserver(() => {
        if (restore()) stopWatching();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      cleanupTimer = window.setTimeout(stopWatching, 30000);
    };

    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !form.closest(".admin-main")) return;
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify({
          path: window.location.pathname,
          search: window.location.search,
          top: window.scrollY,
          left: window.scrollX,
          at: Date.now()
        }));
        watchForSaveResult();
      } catch {
        // Scroll preservation is a convenience; it must never block a save.
      }
    };

    document.addEventListener("submit", onSubmit, true);
    try {
      if (window.sessionStorage.getItem(storageKey) && !restore()) watchForSaveResult();
    } catch {
      // Storage may be disabled by browser privacy settings.
    }
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      stopWatching();
    };
  }, []);

  const visibleNavigation = NAVIGATION.filter((entry) => !entry.roles || entry.roles.includes(role));

  function isActiveLink(item: NavLink) {
    const hrefPath = item.href.split("#")[0];
    const directMatch = item.exact
      ? pathname === hrefPath
      : hrefPath === "/admin"
        ? pathname === "/admin"
        : pathname === hrefPath || pathname.startsWith(hrefPath + "/");
    const productDetailMatch = hrefPath === "/admin/products/all"
      && pathname.startsWith("/admin/products/")
      && !["/admin/products/all", "/admin/products/new", "/admin/products/categories"].some((route) =>
        pathname === route || pathname.startsWith(route + "/")
      );
    return directMatch || productDetailMatch;
  }

  function renderLink(item: NavLink) {
    const hrefPath = item.href.split("#")[0];
    const active = isActiveLink(item);
    return <Link
      className={"admin-nav__item" + (active ? " admin-nav__item--active" : "")}
      href={item.href}
      key={item.label}
      aria-current={active ? "page" : undefined}
    >{item.label}</Link>;
  }

  return <div className="admin-layout">
    <aside className="admin-sidebar">
      <Link className="admin-brand" href="/">NAFFEEZ <span>ADMIN</span></Link>
      <p className="admin-sidebar__eyebrow">WORKSPACE</p>
      <nav className="admin-nav" aria-label="Admin navigation">
        {visibleNavigation.map((entry) => {
          if (!isGroup(entry)) return renderLink(entry);
          const links = entry.items.filter((item) => !item.roles || item.roles.includes(role));
          if (!links.length) return null;
          const groupActive = links.some(isActiveLink);
          return <details className="admin-nav__group" key={entry.label} open={groupActive}>
            <summary className="admin-nav__group-summary">
              <span>{entry.label}{entry.label === "Orders" && newOrderCount > 0 && <span className="admin-nav__count" aria-label={newOrderCount + " new orders"}>{newOrderCount > 99 ? "99+" : newOrderCount}</span>}</span><span className="admin-nav__chevron" aria-hidden="true" />
            </summary>
            <div className="admin-nav__submenu">{links.map(renderLink)}</div>
          </details>;
        })}
      </nav>
      <div className="admin-sidebar__account">
        <strong>{email}</strong><span>{role.replaceAll("_", " ")}</span>
        <Link href="/account">Customer account</Link>
      </div>
    </aside>
    <div className="admin-main">{children}</div>
  </div>;
}
