import Link from "next/link";
import type { AdminRole } from "@/lib/supabase/authorization";

const NAVIGATION = [
  { label: "Overview", href: "/admin", active: true },
  { label: "Orders", phase: "4.2C" },
  { label: "Products", phase: "4.2B" },
  { label: "Inventory", phase: "4.2B" },
  { label: "Customers", phase: "4.2C" },
  { label: "Collections", phase: "4.2B" },
  { label: "Journal & Pages", phase: "4.2B" },
  { label: "Store Settings", phase: "4.2B" },
  { label: "Payments", phase: "4.2D" },
  { label: "Notifications", phase: "4.2E" },
  { label: "Staff & Permissions", phase: "4.2A+" },
  { label: "Activity Log", phase: "4.2A+" }
];

export function AdminShell({ children, email, role }: { children: React.ReactNode; email: string; role: AdminRole }) {
  return <div className="admin-layout">
    <aside className="admin-sidebar">
      <Link className="admin-brand" href="/">NAFFEEZ <span>ADMIN</span></Link>
      <p className="admin-sidebar__eyebrow">WORKSPACE</p>
      <nav className="admin-nav" aria-label="Admin navigation">
        {NAVIGATION.map((item) => item.active
          ? <Link className="admin-nav__item admin-nav__item--active" href={item.href} key={item.label} aria-current="page">{item.label}</Link>
          : <span className="admin-nav__item admin-nav__item--disabled" key={item.label}>{item.label}<small>{item.phase}</small></span>)}
      </nav>
      <div className="admin-sidebar__account">
        <strong>{email}</strong><span>{role.replaceAll("_", " ")}</span>
        <Link href="/account">Customer account</Link>
      </div>
    </aside>
    <main className="admin-main">{children}</main>
  </div>;
}
