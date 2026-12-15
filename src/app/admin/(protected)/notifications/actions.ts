"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export async function retryNotification(formData: FormData) {
  await requireAdminPermission("notifications.manage");
  const id = String(formData.get("notificationId") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/notifications?error=invalid");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data, error } = await (admin as any).from("notification_outbox")
    .update({
      status: "retry",
      attempts: 0,
      next_attempt_at: new Date().toISOString(),
      locked_at: null,
      last_error: null,
      updated_at: new Date().toISOString()
    })
    .eq("id", id)
    .eq("deployment_environment", environment)
    .in("status", ["blocked", "retry"])
    .select("id")
    .maybeSingle();
  if (error || !data) redirect("/admin/notifications?error=retry");
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?updated=retry");
}
