"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export async function markCustomerNotificationRead(formData: FormData) {
  const id = String(formData.get("notificationId") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/account/notifications?error=invalid");
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/account/login");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { error: updateError } = await (admin as any).from("customer_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", data.user.id)
    .eq("deployment_environment", environment);
  if (updateError) redirect("/account/notifications?error=save");
  revalidatePath("/account/notifications");
  redirect("/account/notifications?updated=read");
}
