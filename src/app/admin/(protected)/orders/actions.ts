"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Json } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { dispatchNotificationOutbox } from "@/lib/notifications/dispatch";

const uuid = z.string().uuid();

function field(data: FormData, name: string) {
  return String(data.get(name) ?? "").trim();
}

function parsePkrMinor(value: unknown): number | null {
  const raw = String(value ?? "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor >= 0 ? minor : null;
}

function refreshOrderPaths(orderId?: string, customerId?: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/customers");
  if (orderId) revalidatePath("/admin/orders/" + orderId);
  if (customerId) revalidatePath("/admin/customers/" + customerId);
}

const manualLineSchema = z.object({
  productId: z.string().uuid().or(z.literal("")),
  variantId: z.string().uuid().or(z.literal("")),
  quantity: z.number().int().min(1).max(1000),
  customTitle: z.string().trim().max(180),
  customSku: z.string().trim().max(80),
  customSize: z.string().trim().max(40),
  customColor: z.string().trim().max(80),
  customPrice: z.string().trim().max(24)
});

export async function resendAdminOrderNotification(formData: FormData) {
  await requireAdminPermission("orders.manage");
  const orderId = field(formData, "orderId");
  if (!uuid.safeParse(orderId).success) redirect("/admin/orders?error=invalid");

  const recipientEmail = process.env.SUPPORT_INBOX_EMAIL?.trim().toLowerCase();
  if (!recipientEmail) redirect("/admin/orders/" + orderId + "?notification=not-configured");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin.from("orders")
    .select("id")
    .eq("id", orderId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!order) redirect("/admin/orders?error=not-found");

  const { data: recent } = await admin.from("notification_outbox")
    .select("id,status,created_at")
    .eq("order_id", orderId)
    .eq("deployment_environment", environment)
    .eq("event_type", "admin_new_order")
    .eq("recipient_type", "admin")
    .eq("recipient_email", recipientEmail)
    .in("status", ["pending", "processing", "retry"])
    .gte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString())
    .limit(1)
    .maybeSingle();
  if (recent) redirect("/admin/orders/" + orderId + "?notification=queued");

  const { data: inserted, error } = await admin.from("notification_outbox")
    .insert({
      deployment_environment: environment,
      channel: "email",
      event_type: "admin_new_order",
      recipient_type: "admin",
      recipient_email: recipientEmail,
      order_id: orderId,
      payload_json: { manual_resend: true },
      dedupe_key: "admin-new-order-resend-" + randomUUID(),
      status: "pending",
      attempts: 0,
      next_attempt_at: new Date().toISOString()
    })
    .select("id")
    .single();
  if (error || !inserted?.id) {
    console.error("[admin/orders] Could not queue admin order alert", { code: error?.code });
    redirect("/admin/orders/" + orderId + "?notification=error");
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://naffeezz.com";
  await dispatchNotificationOutbox(environment, origin, 5);
  const { data: current } = await admin.from("notification_outbox")
    .select("status")
    .eq("id", inserted.id)
    .eq("deployment_environment", environment)
    .maybeSingle();
  revalidatePath("/admin/orders/" + orderId);
  revalidatePath("/admin/notifications");
  redirect("/admin/orders/" + orderId + (current?.status === "sent" ? "?notification=sent" : "?notification=queued"));
}

export async function createManualOrder(formData: FormData) {
  const { user } = await requireAdminPermission("orders.create");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();

  const idempotencyKey = uuid.safeParse(field(formData, "idempotencyKey"));
  const source = z.enum(["whatsapp", "phone", "social", "in_person", "other"]).safeParse(field(formData, "source"));
  const customer = z.object({
    full_name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(24).regex(/^[+0-9() .-]+$/),
    email: z.string().trim().email().max(254).or(z.literal("")),
    address_line1: z.string().trim().min(5).max(240),
    address_line2: z.string().trim().max(240),
    city: z.string().trim().min(2).max(100),
    province: z.string().trim().max(100),
    postal_code: z.string().trim().max(24),
    delivery_instructions: z.string().trim().max(500)
  }).safeParse({
    full_name: field(formData, "full_name"),
    phone: field(formData, "phone"),
    email: field(formData, "email"),
    address_line1: field(formData, "address_line1"),
    address_line2: field(formData, "address_line2"),
    city: field(formData, "city"),
    province: field(formData, "province"),
    postal_code: field(formData, "postal_code"),
    delivery_instructions: field(formData, "delivery_instructions")
  });
  const shippingMinor = parsePkrMinor(field(formData, "shipping"));
  const customerNote = field(formData, "customerNote");
  const internalNote = field(formData, "internalNote");

  let rawLines: unknown;
  try {
    rawLines = JSON.parse(field(formData, "items_json"));
  } catch {
    redirect("/admin/orders/new?error=items");
  }
  const parsedLines = z.array(manualLineSchema).min(1).max(50).safeParse(rawLines);

  if (!idempotencyKey.success || !source.success || !customer.success || shippingMinor === null ||
      customerNote.length > 2000 || internalNote.length > 4000 || !parsedLines.success) {
    redirect("/admin/orders/new?error=validation");
  }

  const productIds = [...new Set(parsedLines.data.map((line) => line.productId).filter(Boolean))];
  const [{ data: products, error: productError }, { data: variants, error: variantError }] = productIds.length
    ? await Promise.all([
        admin.from("products")
          .select("id,title,status,base_price_minor")
          .eq("deployment_environment", environment)
          .in("id", productIds),
        admin.from("product_variants")
          .select("id,product_id,sku,size_label,color_name,price_override_minor,is_active")
          .eq("deployment_environment", environment)
          .in("product_id", productIds)
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  if (productError || variantError) redirect("/admin/orders/new?error=catalog");
  const productMap = new Map((products || []).map((product) => [product.id, product]));
  const variantMap = new Map((variants || []).map((variant) => [variant.id, variant]));
  const rpcItems: Json[] = [];

  for (const line of parsedLines.data) {
    if (line.productId) {
      const product = productMap.get(line.productId);
      if (!product || product.status === "archived") redirect("/admin/orders/new?error=product");
      const productVariants = (variants || []).filter((variant) => variant.product_id === product.id && variant.is_active);
      type VariantOption = NonNullable<typeof variants>[number];
      let variant: VariantOption | null = null;

      if (line.variantId) {
        const found = variantMap.get(line.variantId);
        if (!found || found.product_id !== product.id || !found.is_active) redirect("/admin/orders/new?error=variant");
        variant = found;
      } else if (productVariants.length > 0) {
        redirect("/admin/orders/new?error=variant-required");
      }

      const unitPriceMinor = variant?.price_override_minor ?? product.base_price_minor;
      rpcItems.push({
        product_id: product.id,
        variant_id: variant?.id ?? null,
        quantity: line.quantity,
        unit_price_minor: unitPriceMinor,
        title: product.title,
        sku: variant?.sku ?? null,
        size: variant?.size_label ?? null,
        color: variant?.color_name ?? null
      });
    } else {
      const customPriceMinor = parsePkrMinor(line.customPrice);
      if (!line.customTitle || customPriceMinor === null) redirect("/admin/orders/new?error=custom-item");
      rpcItems.push({
        product_id: null,
        variant_id: null,
        quantity: line.quantity,
        unit_price_minor: customPriceMinor,
        title: line.customTitle,
        sku: line.customSku || null,
        size: line.customSize || null,
        color: line.customColor || null
      });
    }
  }

  const customerJson: Json = {
    full_name: customer.data.full_name,
    phone: customer.data.phone,
    email: customer.data.email || null,
    address_line1: customer.data.address_line1,
    address_line2: customer.data.address_line2 || null,
    city: customer.data.city,
    province: customer.data.province || null,
    postal_code: customer.data.postal_code || null,
    delivery_instructions: customer.data.delivery_instructions || null
  };

  const { data, error } = await admin.rpc("admin_create_manual_order", {
    p_actor_id: user.id,
    p_environment: environment,
    p_idempotency_key: idempotencyKey.data,
    p_source: source.data,
    p_customer: customerJson,
    p_shipping_minor: shippingMinor,
    p_customer_note: customerNote || "",
    p_internal_note: internalNote || "",
    p_items: rpcItems
  });

  let result = data && typeof data === "object" && !Array.isArray(data) ? data as { id?: string } : null;
  if (error?.code === "23505") {
    // A simultaneous retry with the same idempotency key may win the unique insert.
    const { data: existing } = await admin.from("orders")
      .select("id")
      .eq("deployment_environment", environment)
      .eq("idempotency_key", idempotencyKey.data)
      .maybeSingle();
    if (existing) result = { id: existing.id };
  }
  if (error && !result) {
    console.error("[admin/orders] Manual order creation failed", { code: error.code, message: error.message });
    redirect("/admin/orders/new?error=save");
  }
  if (!result?.id || !uuid.safeParse(result.id).success) redirect("/admin/orders?error=save");
  refreshOrderPaths(result.id);
  redirect("/admin/orders/" + result.id + "?created=1");
}

export async function updateManualOrderStatus(formData: FormData) {
  const { user } = await requireAdminPermission("orders.fulfill");
  const orderId = field(formData, "orderId");
  const status = z.enum(["confirmed", "processing", "packed", "ready_for_dispatch", "dispatched", "delivered", "cancelled", "returned"])
    .safeParse(field(formData, "status"));
  const note = field(formData, "note");
  if (!uuid.safeParse(orderId).success || !status.success || note.length > 2000) {
    redirect("/admin/orders?error=transition");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_transition_manual_order", {
    p_actor_id: user.id,
    p_environment: environment,
    p_order_id: orderId,
    p_target_status: status.data,
    p_note: note || null
  });
  if (error) {
    console.error("[admin/orders] Status transition rejected", { code: error.code, message: error.message });
    redirect("/admin/orders/" + orderId + "?error=transition");
  }
  refreshOrderPaths(orderId);
  redirect("/admin/orders/" + orderId + "?updated=1");
}

export async function addManualOrderInternalNote(formData: FormData) {
  const { user } = await requireAdminPermission("orders.manage");
  const orderId = field(formData, "orderId");
  const note = field(formData, "internalNote");
  if (!uuid.safeParse(orderId).success || note.length > 4000) redirect("/admin/orders?error=note");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_update_manual_order_note", {
    p_actor_id: user.id,
    p_environment: environment,
    p_order_id: orderId,
    p_internal_note: note
  });
  if (error) redirect("/admin/orders/" + orderId + "?error=note");
  refreshOrderPaths(orderId);
  redirect("/admin/orders/" + orderId + "?updated=1");
}

export async function updateManualCustomer(formData: FormData) {
  const { user } = await requireAdminPermission("customers.manage");
  const customerId = field(formData, "customerId");
  const parsed = z.object({
    full_name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(24).regex(/^[+0-9() .-]+$/),
    email: z.string().trim().email().max(254).or(z.literal("")),
    internal_note: z.string().trim().max(2000)
  }).safeParse({
    full_name: field(formData, "full_name"),
    phone: field(formData, "phone"),
    email: field(formData, "email"),
    internal_note: field(formData, "internal_note")
  });
  if (!uuid.safeParse(customerId).success || !parsed.success) redirect("/admin/customers?error=validation");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_update_manual_customer", {
    p_actor_id: user.id,
    p_environment: environment,
    p_customer_id: customerId,
    p_full_name: parsed.data.full_name,
    p_phone: parsed.data.phone,
    p_email: parsed.data.email || null,
    p_internal_note: parsed.data.internal_note || null
  });
  if (error) {
    console.error("[admin/customers] Customer update rejected", { code: error.code, message: error.message });
    redirect("/admin/customers/" + customerId + "?error=save");
  }
  refreshOrderPaths(undefined, customerId);
  redirect("/admin/customers/" + customerId + "?updated=1");
}
