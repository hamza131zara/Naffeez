import "server-only";

import { redirect } from "next/navigation";
import { requireAdmin, type AdminRole } from "@/lib/supabase/authorization";

export type AdminPermission =
  | "dashboard.view"
  | "orders.view"
  | "orders.create"
  | "orders.manage"
  | "orders.fulfill"
  | "customers.view"
  | "customers.manage"
  | "products.view"
  | "products.manage"
  | "inventory.view"
  | "inventory.manage"
  | "collections.manage"
  | "journal.manage"
  | "pages.manage"
  | "storefront.manage"
  | "store_settings.manage"
  | "payments.review"
  | "payments.settings"
  | "delivery.settings"
  | "invoices.manage"
  | "dispatch.manage"
  | "notifications.manage"
  | "integrations.view"
  | "staff.manage"
  | "activity.view"
  | "promotions.manage";

const PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  super_admin: [
    "dashboard.view", "orders.view", "orders.create", "orders.manage", "orders.fulfill",
    "customers.view", "customers.manage", "products.view", "products.manage",
    "inventory.view", "inventory.manage", "collections.manage", "journal.manage", "pages.manage",
    "storefront.manage", "store_settings.manage", "payments.review", "payments.settings", "delivery.settings",
    "invoices.manage", "dispatch.manage", "notifications.manage", "integrations.view",
    "staff.manage", "activity.view", "promotions.manage"
  ],
  admin: [
    "dashboard.view", "orders.view", "orders.create", "orders.manage", "orders.fulfill",
    "customers.view", "customers.manage", "products.view", "products.manage",
    "inventory.view", "inventory.manage", "collections.manage", "journal.manage", "pages.manage",
    "storefront.manage", "payments.review", "delivery.settings", "invoices.manage", "dispatch.manage",
    "notifications.manage", "integrations.view", "activity.view", "promotions.manage"
  ],
  fulfillment: [
    "dashboard.view", "orders.view", "orders.fulfill", "customers.view",
    "inventory.view", "invoices.manage", "dispatch.manage"
  ],
  content_manager: [
    "dashboard.view", "products.view", "products.manage", "collections.manage",
    "journal.manage", "pages.manage", "storefront.manage", "notifications.manage", "integrations.view"
  ]
};

export function hasAdminPermission(role: AdminRole, permission: AdminPermission): boolean {
  return PERMISSIONS[role].includes(permission);
}

export async function requireAdminPermission(permission: AdminPermission) {
  const access = await requireAdmin();
  if (!hasAdminPermission(access.role, permission)) redirect("/admin/no-access");
  return access;
}
