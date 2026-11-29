import { AdminShell } from "@/components/admin-shell";
import { requireAdmin } from "@/lib/supabase/authorization";

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireAdmin();
  return <AdminShell email={user.email || "Staff account"} role={role}>{children}</AdminShell>;
}
