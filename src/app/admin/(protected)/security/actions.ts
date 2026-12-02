"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { recordAdminAudit } from "@/lib/admin/audit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/authorization";

const schema = z.object({
  loginProtectionEnabled: z.boolean(),
  secondAttemptCooldownSeconds: z.number().int().min(1).max(3600),
  thirdAttemptCooldownSeconds: z.number().int().min(60).max(86400),
  ipAttemptLimit: z.number().int().min(3).max(1000),
  ipWindowSeconds: z.number().int().min(60).max(86400),
  ipBlockSeconds: z.number().int().min(60).max(86400),
  sessionHistoryDays: z.number().int().min(7).max(365),
  requireAdminTurnstile: z.boolean(),
  requireRecoveryTurnstile: z.boolean()
});

export async function updateAuthSecuritySettings(formData: FormData) {
  const { user, role } = await requireAdmin();
  if (role !== "super_admin") redirect("/admin/no-access");
  const parsed = schema.safeParse({
    loginProtectionEnabled: formData.get("loginProtectionEnabled") === "on",
    secondAttemptCooldownSeconds: Number(formData.get("secondAttemptCooldownSeconds")),
    thirdAttemptCooldownSeconds: Number(formData.get("thirdAttemptCooldownSeconds")),
    ipAttemptLimit: Number(formData.get("ipAttemptLimit")),
    ipWindowSeconds: Number(formData.get("ipWindowSeconds")),
    ipBlockSeconds: Number(formData.get("ipBlockSeconds")),
    sessionHistoryDays: Number(formData.get("sessionHistoryDays")),
    requireAdminTurnstile: formData.get("requireAdminTurnstile") === "on",
    requireRecoveryTurnstile: formData.get("requireRecoveryTurnstile") === "on"
  });
  if (!parsed.success) redirect("/admin/security?error=validation");
  if ((parsed.data.requireAdminTurnstile || parsed.data.requireRecoveryTurnstile) &&
      (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || !process.env.TURNSTILE_SECRET_KEY)) {
    redirect("/admin/security?error=captcha-config");
  }

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: before } = await admin.from("auth_security_settings")
    .select("*").eq("deployment_environment", environment).maybeSingle();
  const update = {
    login_protection_enabled: parsed.data.loginProtectionEnabled,
    second_attempt_cooldown_seconds: parsed.data.secondAttemptCooldownSeconds,
    third_attempt_cooldown_seconds: parsed.data.thirdAttemptCooldownSeconds,
    ip_attempt_limit: parsed.data.ipAttemptLimit,
    ip_window_seconds: parsed.data.ipWindowSeconds,
    ip_block_seconds: parsed.data.ipBlockSeconds,
    session_history_days: parsed.data.sessionHistoryDays,
    require_admin_turnstile: parsed.data.requireAdminTurnstile,
    require_recovery_turnstile: parsed.data.requireRecoveryTurnstile,
    updated_at: new Date().toISOString(),
    updated_by: user.id
  };
  const { error } = await admin.from("auth_security_settings").update(update)
    .eq("deployment_environment", environment);
  if (error) redirect("/admin/security?error=save");
  await recordAdminAudit({
    actorId: user.id, action: "auth.security_settings.update",
    entityType: "auth_security_settings", entityId: environment, before, after: update
  });
  revalidatePath("/admin/security");
  revalidatePath("/admin/account-recovery");
  redirect("/admin/security?updated=1");
}
