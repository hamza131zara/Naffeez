import { redirect } from "next/navigation";
import { AdminTotpVerify } from "@/components/admin-totp-verify";
import { requireAdmin } from "@/lib/supabase/authorization";

export const metadata = { title: "Verify Super Admin identity" };

export default async function AdminSecurityVerifyPage() {
  const { supabase, role } = await requireAdmin({ allowSuperAdminMfaPending: true });
  if (role !== "super_admin") redirect("/admin/no-access");
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) redirect("/admin/login?reason=mfa-status");
  if (!factors.totp.some((factor) => factor.status === "verified")) redirect("/admin/security/setup");
  return <div className="container auth-page admin-auth-page"><AdminTotpVerify /></div>;
}
