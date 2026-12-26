"use server";

import "server-only";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Json } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdminPermission } from "@/lib/supabase/permissions";

type CartItem = { variant_id: string; quantity: number };
export type CheckoutQuote = {
  lines: Array<{
    product_id: string; variant_id: string; title: string; sku: string | null;
    size: string | null; color: string | null; quantity: number;
    unit_price_minor: number; line_total_minor: number;
  }>;
  delivery_zone_id: string; delivery_zone_name: string; subtotal_minor: number;
  shipping_minor: number; discount_minor: number; gift_card_minor: number;
  total_minor: number; voucher_id: string | null; voucher_code: string | null;
  voucher_title: string | null; gift_card_id: string | null;
  gift_card_suffix: string | null; payment_method_code: string;
};
export type CheckoutActionState = {
  status: "idle" | "error" | "success";
  message: string;
  quote?: CheckoutQuote;
  fingerprint?: string;
};

const uuid = z.string().uuid();

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function hashGiftCard(value: string) {
  return value
    ? createHash("sha256").update(value.toUpperCase().replace(/\s+/g, "")).digest("hex")
    : null;
}

async function requireCustomer() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login?reason=not-configured&next=/checkout");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/account/login?next=/checkout");
  return { user: data.user };
}

function parseItems(value: string): CartItem[] | null {
  try {
    const raw: unknown = JSON.parse(value);
    const parsed = z.array(z.object({
      variant_id: uuid,
      quantity: z.number().int().min(1).max(10)
    })).min(1).max(20).safeParse(raw);
    if (!parsed.success) return null;
    if (new Set(parsed.data.map((item) => item.variant_id)).size !== parsed.data.length) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function parseCheckoutForm(formData: FormData) {
  const items = parseItems(field(formData, "items_json"));
  const addressId = uuid.safeParse(field(formData, "address_id"));
  const payment = z.enum(["cod", "easypaisa", "bank_transfer"]).safeParse(field(formData, "payment_method_code"));
  const voucher = field(formData, "voucher_code").toUpperCase().slice(0, 32);
  const giftCard = field(formData, "gift_card_code").replace(/\s+/g, "").toUpperCase().slice(0, 64);

  if (!items || !addressId.success || !payment.success ||
      (giftCard && !/^[A-Z0-9-]{8,64}$/.test(giftCard))) return null;

  return {
    items,
    addressId: addressId.data,
    payment: payment.data,
    voucher: voucher || null,
    giftCardHash: hashGiftCard(giftCard)
  };
}

function publicCheckoutError(message: string | undefined) {
  if (!message) return "We could not verify this checkout. Please review your bag and try again.";
  const safePrefixes = [
    "Customer checkout", "Complete your customer profile", "Select one of your saved",
    "The selected address", "Naffeez does not currently", "Your bag must contain",
    "The bag contains", "Each product quantity", "A bag item has", "A product in your bag",
    "Only ", "A product category", "That voucher", "This voucher", "This gift card",
    "You have already", "The selected payment method", "Cash on Delivery",
    "Prepaid QR", "This voucher requires", "Checkout settings"
  ];
  return safePrefixes.some((prefix) => message.startsWith(prefix))
    ? message
    : "We could not verify this checkout. Please review your details and try again.";
}

export async function previewCheckoutQuote(
  _previous: CheckoutActionState,
  formData: FormData
): Promise<CheckoutActionState> {
  const { user } = await requireCustomer();
  const parsed = parseCheckoutForm(formData);
  if (!parsed) return { status: "error", message: "Your bag, delivery address or payment selection is invalid." };

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("checkout_preview_quote", {
    p_user_id: user.id,
    p_environment: environment,
    p_address_id: parsed.addressId,
    p_payment_method_code: parsed.payment,
    p_items: parsed.items as unknown as Json,
    p_voucher_code: parsed.voucher,
    p_gift_card_hash: parsed.giftCardHash
  });

  if (error || !data || typeof data !== "object") {
    return { status: "error", message: publicCheckoutError(error?.message) };
  }

  return {
    status: "success",
    message: "Prices, stock, delivery coverage and offer eligibility are verified.",
    quote: data as unknown as CheckoutQuote,
    fingerprint: field(formData, "quote_fingerprint")
  };
}

export async function createCustomerCheckoutOrder(formData: FormData) {
  const { user } = await requireCustomer();
  const parsed = parseCheckoutForm(formData);
  const idempotency = uuid.safeParse(field(formData, "idempotency_key"));
  if (!parsed || !idempotency.success) redirect("/checkout?error=invalid");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("checkout_create_order", {
    p_user_id: user.id,
    p_environment: environment,
    p_idempotency_key: idempotency.data,
    p_address_id: parsed.addressId,
    p_payment_method_code: parsed.payment,
    p_items: parsed.items as unknown as Json,
    p_voucher_code: parsed.voucher,
    p_gift_card_hash: parsed.giftCardHash
  });

  let orderId: string | undefined;
  if (data && typeof data === "object" && !Array.isArray(data) && "order_id" in data) {
    orderId = String((data as { order_id: string }).order_id);
  }

  if (error?.code === "23505") {
    const { data: existing } = await admin.from("orders")
      .select("id")
      .eq("deployment_environment", environment)
      .eq("user_id", user.id)
      .eq("idempotency_key", idempotency.data)
      .maybeSingle();
    orderId = existing?.id;
  }

  if (error && !orderId) {
    console.error("[checkout] Order creation failed", { code: error.code, message: error.message });
    redirect("/checkout?error=checkout");
  }
  if (!orderId || !uuid.safeParse(orderId).success) redirect("/checkout?error=checkout");

  revalidatePath("/account/orders");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/payments");
  redirect("/account/orders/" + orderId + "?created=1");
}

export async function submitCheckoutPaymentProof(formData: FormData) {
  const { user } = await requireCustomer();
  const orderId = field(formData, "order_id");
  const storagePath = field(formData, "storage_path");
  const reference = field(formData, "customer_reference");

  if (!uuid.safeParse(orderId).success ||
      !storagePath.startsWith(user.id + "/" + orderId + "/") ||
      reference.length > 120) {
    redirect("/account/orders?error=proof");
  }

  const admin = createSupabaseAdminClient();
  const fileName = storagePath.split("/").pop() || "";
  const folder = user.id + "/" + orderId;
  const { data: files, error: listError } = await admin.storage
    .from("payment-proofs").list(folder, { limit: 50 });
  const file = (files || []).find((item) => item.name === fileName);
  if (listError || !file) redirect("/account/orders/" + orderId + "?error=proof");

  const metadata = (file as { metadata?: Record<string, unknown> }).metadata || {};
  const mime = String(metadata.mimetype || metadata.contentType || "");
  const size = Number(metadata.size || metadata.contentLength || 0);
  if (!["image/jpeg", "image/png", "application/pdf"].includes(mime) ||
      !Number.isInteger(size) || size < 1 || size > 5 * 1024 * 1024) {
    await admin.storage.from("payment-proofs").remove([storagePath]);
    redirect("/account/orders/" + orderId + "?error=proof");
  }

  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("checkout_submit_payment_proof", {
    p_user_id: user.id,
    p_environment: environment,
    p_order_id: orderId,
    p_storage_path: storagePath,
    p_mime_type: mime,
    p_file_size_bytes: size,
    p_customer_reference: reference || null
  });

  if (error) {
    await admin.storage.from("payment-proofs").remove([storagePath]);
    redirect("/account/orders/" + orderId + "?error=proof");
  }

  revalidatePath("/account/orders/" + orderId);
  revalidatePath("/account/orders");
  revalidatePath("/admin/payments");
  redirect("/account/orders/" + orderId + "?proof=received");
}

export async function reviewCheckoutPayment(formData: FormData) {
  const { user } = await requireAdminPermission("payments.review");
  const paymentId = field(formData, "payment_id");
  const decision = z.enum(["verified", "rejected", "cod_collected"]).safeParse(field(formData, "decision"));
  const reason = field(formData, "reason");

  if (!uuid.safeParse(paymentId).success || !decision.success ||
      reason.length > 1000 || (decision.data === "rejected" && reason.trim().length < 3)) {
    redirect("/admin/payments?error=validation");
  }

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("admin_review_checkout_payment", {
    p_actor_id: user.id,
    p_environment: environment,
    p_payment_id: paymentId,
    p_decision: decision.data,
    p_reason: reason || null
  });

  if (error) {
    console.error("[admin/payments] Review failed", { code: error.code, message: error.message });
    redirect("/admin/payments?error=review");
  }

  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath("/account/orders");
  redirect("/admin/payments?updated=" + decision.data);
}
