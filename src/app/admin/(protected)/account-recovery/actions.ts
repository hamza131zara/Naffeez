"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { recordAdminAudit } from "@/lib/admin/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";

export async function reviewAccountRecoveryRequest(formData: FormData) {
  const { user } = await requireAdminPermission("customers.manage");
  const parsed = z.object({
    requestId: z.string().uuid(),
    status: z.enum(["under_review", "verification_required", "approved", "rejected"]),
    staffNote: z.string().trim().max(2000)
  }).safeParse({
    requestId: formData.get("requestId"),
    status: formData.get("status"),
    staffNote: formData.get("staffNote") || ""
  });
  if (!parsed.success) redirect("/admin/account-recovery?error=validation");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: before } = await admin.from("account_recovery_requests").select("*")
    .eq("id", parsed.data.requestId).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/account-recovery?error=not-found");

  let resetEmailRequestedAt: string | null = before.reset_email_requested_at;
  if (parsed.data.status === "approved") {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
      || (environment === "staging" ? "https://naffeez-staging.onrender.com" : "https://naffeez.com");
    const redirectTo = new URL("/auth/callback?next=%2Faccount%2Freset-password", siteUrl).toString();
    const { error } = await admin.auth.resetPasswordForEmail(before.registered_email, { redirectTo });
    if (error) {
      console.error("[admin/account-recovery] Reset email request failed.", error.message);
      redirect("/admin/account-recovery?error=reset-email");
    }
    resetEmailRequestedAt = new Date().toISOString();
  }

  const update = {
    status: parsed.data.status,
    staff_note: parsed.data.staffNote || null,
    reviewed_by: user.id,
    reviewed_at: new Date().toISOString(),
    reset_email_requested_at: resetEmailRequestedAt,
    updated_at: new Date().toISOString()
  };
  const { error } = await admin.from("account_recovery_requests").update(update)
    .eq("id", parsed.data.requestId).eq("deployment_environment", environment);
  if (error) redirect("/admin/account-recovery?error=save");
  await recordAdminAudit({
    actorId: user.id,
    action: "account_recovery." + parsed.data.status,
    entityType: "account_recovery_request",
    entityId: parsed.data.requestId,
    before,
    after: update
  });
  revalidatePath("/admin/account-recovery");
  redirect("/admin/account-recovery?updated=1");
}
