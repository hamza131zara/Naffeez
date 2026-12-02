import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminRole = "super_admin" | "admin" | "fulfillment" | "content_manager";

type RequireAdminOptions = { allowSuperAdminMfaPending?: boolean };

export async function requireAdmin(options: RequireAdminOptions = {}) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin/login?reason=not-configured");

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) redirect("/admin/login");

  const { data: membership, error: membershipError } = await supabase
    .from("current_admin_membership")
    .select("role,is_active")
    .maybeSingle();

  if (membershipError || !membership?.is_active) redirect("/admin/no-access");
  const validRoles: AdminRole[] = ["super_admin", "admin", "fulfillment", "content_manager"];
  if (!validRoles.includes(membership.role as AdminRole)) redirect("/admin/no-access");

  const role = membership.role as AdminRole;
  if (role === "super_admin" && !options.allowSuperAdminMfaPending) {
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    if (factorsError) redirect("/admin/security/setup?reason=mfa-status");
    const hasVerifiedTotp = factors.totp.some((factor) => factor.status === "verified");
    if (!hasVerifiedTotp) redirect("/admin/security/setup");

    const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || assurance?.currentLevel !== "aal2") {
      redirect("/admin/security/verify");
    }
  }
  return { supabase, user: authData.user, role };
}
