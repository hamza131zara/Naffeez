import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type OutboxItem = {
  id: string;
  deployment_environment: "staging" | "production";
  event_type: string;
  recipient_type: "customer" | "admin";
  recipient_email: string | null;
  order_id: string;
  payload_json: Record<string, unknown> | null;
  attempts: number;
};

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character] || character));
}

function publicOrigin(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}

function formatPkr(minor: number): string {
  return "PKR " + (Math.max(0, Number(minor) || 0) / 100).toLocaleString("en-PK", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
}

function messageFor(
  item: OutboxItem,
  order: Record<string, unknown>,
  payment: Record<string, unknown> | null,
  invoiceNumber: string | null,
  origin: string
) {
  const number = String(order.order_number || "Naffeez order");
  const name = String(order.customer_name_snapshot || "Customer");
  const amount = formatPkr(Number(order.total_minor || 0));
  const status = String(payment?.payment_status || order.status || "pending").replaceAll("_", " ");
  const paymentMethod = String(payment?.method_code || "unknown").replaceAll("_", " ");
  const isAdmin = item.recipient_type === "admin";
  const deliveryAddress = [
    order.address_line1_snapshot,
    order.address_line2_snapshot,
    order.city_snapshot,
    order.province_snapshot,
    order.postal_code_snapshot
  ].filter(Boolean).map(String).join(", ");
  const orderLink = origin + (item.recipient_type === "admin"
    ? "/admin/orders/" + item.order_id
    : "/account/orders/" + item.order_id);
  const invoiceLink = origin + (item.recipient_type === "admin"
    ? "/admin/orders/" + item.order_id + "/invoice"
    : "/account/orders/" + item.order_id + "/invoice");

  let title = "Naffeez order update";
  let intro = "There is an update about your Naffeez order.";
  switch (item.event_type) {
    case "order_received":
      title = "We received your Naffeez order";
      intro = "Hello " + name + ", your order " + number + " has been received. Payment method: " + paymentMethod + ". You do not need a customer account. Keep this order number for any questions; the Naffeez team will contact you if anything is needed.";
      break;
    case "invoice_ready":
      title = "Your Naffeez invoice is ready";
      intro = "Invoice " + (invoiceNumber || "") + " is available for order " + number + ".";
      break;
    case "payment_proof_received":
      title = "Your payment receipt was received";
      intro = "We received the payment receipt for order " + number + ". It is waiting for a manual account check. Uploading a receipt does not itself confirm payment.";
      break;
    case "payment_verified":
      title = "Your Naffeez payment was verified";
      intro = "The payment for order " + number + " has been verified by the Naffeez team.";
      break;
    case "payment_rejected":
      title = "An update is needed for your Naffeez payment";
      intro = "The submitted payment proof for order " + number + " could not be accepted. Please reply to this email or contact Naffeez support and quote your order number.";
      break;
    case "cod_collected":
      title = "Cash on Delivery was recorded";
      intro = "The Cash on Delivery collection for order " + number + " was recorded by the Naffeez team.";
      break;
    case "order_status": {
      const next = String(item.payload_json?.to_status || "updated").replaceAll("_", " ");
      title = "Your Naffeez order is " + next;
      intro = next === "dispatched"
        ? "Order " + number + " has been handed to the courier. The courier will send tracking updates to the phone number and email provided at checkout."
        : "Order " + number + " has moved to " + next + ".";
      break;
    }
    case "admin_new_order":
      title = "New Naffeez order · " + number;
      intro = "A new " + String(order.source || "online") + " order was placed. Review the customer contact and delivery details below, then confirm the order and book the parcel manually with Leopards when it is ready.";
      break;
    case "admin_payment_review":
      title = "Payment proof needs review · " + number;
      intro = "A customer submitted a payment proof for manual review.";
      break;
  }
  const detailRows = [
    ["Order", number],
    ["Customer", name],
    ["Amount", amount],
    ["Payment method", paymentMethod],
    ["Payment status", status],
    ...(isAdmin ? [
      ["Customer phone", String(order.customer_phone_snapshot || "Not provided")],
      ["Customer email", String(order.customer_email_snapshot || "Not provided")],
      ["Delivery address", deliveryAddress || "Not provided"],
      ["Delivery instructions", String(order.delivery_instructions_snapshot || "None")],
      ["Order source", String(order.source || "online")]
    ] : [])
  ].map(([label, value]) => "<tr><td style='padding:8px 12px;color:#666'>" + escapeHtml(label) +
    "</td><td style='padding:8px 12px;font-weight:600'>" + escapeHtml(value) + "</td></tr>").join("");
  const actionUrl = item.event_type === "invoice_ready" ? invoiceLink : orderLink;
  const actionLabel = item.event_type === "invoice_ready" ? "View invoice" : "Open Admin order";
  const showAction = isAdmin || item.event_type === "invoice_ready";
  const html = "<div style='font-family:Arial,sans-serif;color:#111;max-width:620px;margin:auto;padding:28px'>" +
    "<p style='font-size:22px;font-weight:800;letter-spacing:2px'>NAFFEEZ</p>" +
    "<h1 style='font-size:22px'>" + escapeHtml(title) + "</h1>" +
    "<p style='line-height:1.6'>" + escapeHtml(intro) + "</p>" +
    "<table style='width:100%;border-collapse:collapse;background:#f5f5f5'>" + detailRows + "</table>" +
    (showAction ? "<p style='margin:24px 0'><a style='display:inline-block;background:#111;color:#fff;padding:12px 18px;text-decoration:none' href='" +
      escapeHtml(actionUrl) + "'>" + escapeHtml(actionLabel) + "</a></p>" : "") +
    "<p style='font-size:12px;color:#777'>This is a transactional message related to an order or account activity. It is not a marketing subscription.</p>" +
    "</div>";
  const text = title + "\n\n" + intro + "\nOrder: " + number + "\nAmount: " + amount + "\nPayment/status: " + status + "\n" + actionUrl;
  return { subject: title, html, text };
}

async function updateOutbox(
  id: string,
  environment: string,
  values: Record<string, unknown>
) {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("notification_outbox")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("deployment_environment", environment);
  if (error) console.error("[notifications] Outbox update failed", { code: error.code });
}

export async function dispatchNotificationOutbox(
  environment: "staging" | "production",
  originValue: string,
  batchSize = 10
): Promise<{ claimed: number; sent: number; retried: number; blocked: number; configReady: boolean }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) return { claimed: 0, sent: 0, retried: 0, blocked: 0, configReady: false };

  const origin = publicOrigin(originValue);
  if (!origin) return { claimed: 0, sent: 0, retried: 0, blocked: 0, configReady: false };

  const adminInbox = process.env.SUPPORT_INBOX_EMAIL?.trim();
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("claim_notification_outbox", {
    p_environment: environment,
    p_limit: Math.min(50, Math.max(1, batchSize))
  });
  if (error) {
    console.error("[notifications] Could not claim outbox", { code: error.code });
    return { claimed: 0, sent: 0, retried: 0, blocked: 0, configReady: true };
  }
  const items = (Array.isArray(data) ? data : []) as OutboxItem[];
  let sent = 0, retried = 0, blocked = 0;

  for (const item of items) {
    const recipient = item.recipient_email?.trim() ||
      (item.recipient_type === "admin" ? adminInbox : "");
    if (!recipient) {
      await updateOutbox(item.id, environment, {
        status: "blocked", locked_at: null, last_error: "No configured recipient mailbox"
      });
      blocked += 1;
      continue;
    }

    const [{ data: order }, { data: payment }, { data: invoice }] = await Promise.all([
      admin.from("orders").select("id,order_number,customer_name_snapshot,customer_phone_snapshot,customer_second_phone_snapshot,customer_email_snapshot,address_line1_snapshot,address_line2_snapshot,city_snapshot,province_snapshot,postal_code_snapshot,delivery_instructions_snapshot,total_minor,status,source")
        .eq("id", item.order_id).eq("deployment_environment", environment).maybeSingle(),
      admin.from("order_payments").select("payment_status,method_code")
        .eq("order_id", item.order_id).eq("deployment_environment", environment).maybeSingle(),
      admin.from("order_invoices").select("invoice_number")
        .eq("order_id", item.order_id).eq("deployment_environment", environment).maybeSingle()
    ]);
    if (!order) {
      await updateOutbox(item.id, environment, {
        status: "blocked", locked_at: null, last_error: "Order snapshot was not found"
      });
      blocked += 1;
      continue;
    }

    const email = messageFor(item, order as Record<string, unknown>, payment as Record<string, unknown> | null,
      invoice?.invoice_number || null, origin);
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
          "Idempotency-Key": "naffeez-notification-" + item.id
        },
        body: JSON.stringify({ from, to: [recipient], subject: email.subject, html: email.html, text: email.text }),
        signal: AbortSignal.timeout(12000)
      });
      const responseData = await response.json().catch(() => ({})) as { id?: string; message?: string };
      if (!response.ok) {
        const canRetry = response.status === 408 || response.status === 429 || response.status >= 500;
        if (!canRetry || item.attempts >= 8) {
          await updateOutbox(item.id, environment, {
            status: "blocked", locked_at: null,
            last_error: "Email provider returned HTTP " + response.status
          });
          blocked += 1;
        } else {
          const delay = Math.min(6 * 60 * 60, 60 * Math.pow(2, Math.max(0, item.attempts - 1)));
          await updateOutbox(item.id, environment, {
            status: "retry", locked_at: null,
            next_attempt_at: new Date(Date.now() + delay * 1000).toISOString(),
            last_error: "Email provider returned HTTP " + response.status
          });
          retried += 1;
        }
        continue;
      }
      await updateOutbox(item.id, environment, {
        status: "sent", locked_at: null, sent_at: new Date().toISOString(),
        provider_message_id: responseData.id || null, last_error: null
      });
      sent += 1;
    } catch (error) {
      const retryable = item.attempts < 8;
      if (retryable) {
        const delay = Math.min(6 * 60 * 60, 60 * Math.pow(2, Math.max(0, item.attempts - 1)));
        await updateOutbox(item.id, environment, {
          status: "retry", locked_at: null,
          next_attempt_at: new Date(Date.now() + delay * 1000).toISOString(),
          last_error: error instanceof Error && error.name === "TimeoutError" ? "Email provider timed out" : "Email provider request failed"
        });
        retried += 1;
      } else {
        await updateOutbox(item.id, environment, { status: "blocked", locked_at: null, last_error: "Retry limit reached" });
        blocked += 1;
      }
    }
  }
  return { claimed: items.length, sent, retried, blocked, configReady: true };
}
