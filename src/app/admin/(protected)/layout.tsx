import { Suspense } from "react";
import { AdminShell } from "@/components/admin-shell";
import { AdminScrollRestoration } from "@/components/admin-scroll-restoration";
import { requireAdmin } from "@/lib/supabase/authorization";
import { hasAdminPermission } from "@/lib/supabase/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireAdmin();
  const environment = await getDeploymentEnvironment();
  let newOrderCount = 0;
  if (hasAdminPermission(role, "orders.view")) {
    const admin = createSupabaseAdminClient();
    const { count } = await admin.from("orders")
      .select("id", { count: "exact", head: true })
      .eq("deployment_environment", environment)
      .eq("status", "new");
    newOrderCount = count ?? 0;
  }
  return <AdminShell email={user.email || "Staff account"} role={role} newOrderCount={newOrderCount}><Suspense fallback={null}><AdminScrollRestoration /></Suspense>{children}</AdminShell>;
}
