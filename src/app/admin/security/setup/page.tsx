import { redirect } from "next/navigation";
import { AdminTotpSetup } from "@/components/admin-totp-setup";
import { requireAdmin } from "@/lib/supabase/authorization";

export const metadata = { title: "Set up Super Admin MFA" };

export default async function AdminSecuritySetupPage() {
  const { supabase, role } = await requireAdmin({ allowSuperAdminMfaPending: true });
  if (role !== "super_admin") redirect("/admin/no-access");
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) redirect("/admin/login?reason=mfa-status");
  if (factors.totp.some((factor) => factor.status === "verified")) redirect("/admin/security/verify");
  return <div className="container auth-page admin-auth-page"><AdminTotpSetup /></div>;
}
