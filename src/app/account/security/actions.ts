"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthSessionId } from "@/lib/auth/security";

export async function signOutOtherSessions() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login");
  const [{ data: userData, error: userError }, { data: sessionData, error: sessionError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getSession()
  ]);
  if (userError || !userData.user || sessionError || !sessionData.session) redirect("/account/login");
  const currentSessionId = getAuthSessionId(sessionData.session.access_token);
  if (!currentSessionId) redirect("/account/security?error=revoke");

  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) redirect("/account/security?error=revoke");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  await admin.from("auth_login_sessions").update({
    status: "revoked", ended_at: new Date().toISOString(), end_reason: "customer_signed_out_other_devices"
  }).eq("deployment_environment", environment)
    .eq("user_id", userData.user.id)
    .eq("status", "active")
    .neq("session_id", currentSessionId);

  revalidatePath("/account/security");
  redirect("/account/security?revoked=1");
}
