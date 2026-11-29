import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminRole = "super_admin" | "admin" | "fulfillment" | "content_manager";

export async function requireAdmin() {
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
  return { supabase, user: authData.user, role: membership.role as AdminRole };
}
