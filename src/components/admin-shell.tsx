"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AdminRole } from "@/lib/supabase/authorization";

type NavItem = {
  label: string;
  href?: string;
  phase?: string;
  roles?: AdminRole[];
};

const CONTENT_ROLES: AdminRole[] = ["super_admin", "admin", "content_manager"];
const INVENTORY_ROLES: AdminRole[] = ["super_admin", "admin"];
const ORDER_ROLES: AdminRole[] = ["super_admin", "admin", "fulfillment"];
const ADMIN_ROLES: AdminRole[] = ["super_admin", "admin"];
const OWNER_ROLES: AdminRole[] = ["super_admin"];

const NAVIGATION: NavItem[] = [
  { label: "Overview", href: "/admin" },
  { label: "Orders", href: "/admin/orders", roles: ORDER_ROLES },
  { label: "Products", href: "/admin/products", roles: CONTENT_ROLES },
  { label: "Inventory", href: "/admin/inventory", roles: INVENTORY_ROLES },
  { label: "Customers", href: "/admin/customers", roles: ORDER_ROLES },
  { label: "Collections", href: "/admin/collections", roles: CONTENT_ROLES },
  { label: "Journal & Pages", href: "/admin/journal", roles: CONTENT_ROLES },
  { label: "Store Settings", href: "/admin/store-settings", roles: CONTENT_ROLES },
  { label: "Payment Review", href: "/admin/payments", roles: ADMIN_ROLES },
  { label: "Checkout Settings", href: "/admin/checkout-settings", roles: ADMIN_ROLES },
  { label: "Promotions & Gift Cards", href: "/admin/promotions", roles: ADMIN_ROLES },
  { label: "Notifications", phase: "4.2E" },
  { label: "Staff & Permissions", phase: "4.2A+" },
  { label: "Activity Log", phase: "4.2A+" }
];

export function AdminShell({ children, email, role }: { children: React.ReactNode; email: string; role: AdminRole }) {
  const pathname = usePathname();
  const navigation = NAVIGATION.filter((item) => !item.roles || item.roles.includes(role));

  return <div className="admin-layout">
    <aside className="admin-sidebar">
      <Link className="admin-brand" href="/">NAFFEEZ <span>ADMIN</span></Link>
      <p className="admin-sidebar__eyebrow">WORKSPACE</p>
      <nav className="admin-nav" aria-label="Admin navigation">
        {navigation.map((item) => {
          if (!item.href) {
            return <span className="admin-nav__item admin-nav__item--disabled" key={item.label}>{item.label}<small>{item.phase}</small></span>;
          }
          const active = item.href === "/admin"
            ? pathname === "/admin"
            : pathname === item.href || pathname.startsWith(item.href + "/");
          return <Link
            className={"admin-nav__item" + (active ? " admin-nav__item--active" : "")}
            href={item.href}
            key={item.label}
            aria-current={active ? "page" : undefined}
          >{item.label}</Link>;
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
