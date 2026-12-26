"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { dispatchNotificationOutbox } from "@/lib/notifications/dispatch";

export async function resendGuestOrderAccessEmail(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) redirect("/account/orders?error=order");

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login");
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user || !auth.user.is_anonymous) redirect("/account/orders/" + orderId + "?error=link");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin.from("orders")
    .select("id,customer_email_snapshot")
    .eq("id", orderId)
    .eq("user_id", auth.user.id)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!order?.customer_email_snapshot) redirect("/account/orders/" + orderId + "?error=link");

  const { error } = await admin.from("notification_outbox").insert({
    deployment_environment: environment,
    channel: "email",
    event_type: "order_received",
    recipient_type: "customer",
    recipient_email: order.customer_email_snapshot,
    order_id: order.id,
    payload_json: { secure_order_link_resend: true },
    dedupe_key: "guest-order-link-" + randomUUID(),
    status: "pending",
    attempts: 0,
    next_attempt_at: new Date().toISOString()
  });
  if (error) {
    console.error("[checkout] Could not queue guest order link resend", { code: error.code });
    redirect("/account/orders/" + orderId + "?error=link");
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://naffeezz.com";
  const result = await dispatchNotificationOutbox(environment, origin, 5);
  revalidatePath("/account/orders/" + orderId);
  redirect("/account/orders/" + orderId + (result.sent > 0 ? "?link=sent" : "?link=queued"));
}
