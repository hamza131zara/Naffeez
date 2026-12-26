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
import { dispatchNotificationOutbox } from "@/lib/notifications/dispatch";

type CartItem = { variant_id: string; quantity: number };
type GuestCheckoutDetails = {
  recipientName: string;
  phone: string;
  secondPhone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  province: string;
  postalCode: string;
  note: string;
};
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
// PostgreSQL accepts canonical UUID values even when their version nibble is not RFC 4122.
// Production catalogue variant IDs include those valid database UUID values.
const postgresUuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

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
  if (error || !data.user) redirect("/checkout?error=guest-session");
  return { user: data.user };
}

async function dispatchOrderEmails(environment: "staging" | "production") {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!origin) return;
  try {
    const result = await dispatchNotificationOutbox(environment, origin, 5);
    if (!result.configReady) {
      console.warn("[checkout] Email provider is not configured; order emails remain queued.");
    }
  } catch (error) {
    console.error("[checkout] Immediate email dispatch failed", {
      message: error instanceof Error ? error.message : "Unknown email error"
    });
  }
}

function parseItems(value: string): CartItem[] | null {
  try {
    const raw: unknown = JSON.parse(value);
    const parsed = z.array(z.object({
      variant_id: postgresUuid.transform((value) => value.toLowerCase()),
      quantity: z.number().int().min(1).max(10)
    })).min(1).max(20).safeParse(raw);
    if (!parsed.success) return null;
    if (new Set(parsed.data.map((item) => item.variant_id.toLowerCase())).size !== parsed.data.length) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

const phonePattern = /^[+0-9() .-]{7,24}$/;
const isValidGuestPhone = (value: string) =>
  phonePattern.test(value) && value.replace(/\D/g, "").length >= 7;

const guestCheckoutDetailsSchema = z.object({
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().refine(isValidGuestPhone, "Enter a valid phone number with at least 7 digits"),
  secondPhone: z.string().trim().max(24).refine((value) => !value || isValidGuestPhone(value)),
  email: z.string().trim().email().max(254),
  addressLine1: z.string().trim().min(5).max(240),
  addressLine2: z.string().trim().max(240),
  city: z.string().trim().min(2).max(100),
  province: z.string().trim().max(100),
  postalCode: z.string().trim().regex(/^\d{5}$/, "Enter a valid 5-digit postal code"),
  note: z.string().trim().max(500)
});

type ParsedCheckout = {
  items: CartItem[];
  addressId: null;
  guestDetails: GuestCheckoutDetails;
  payment: "cod" | "easypaisa" | "bank_transfer";
  voucher: string | null;
  giftCardHash: string | null;
};

type CheckoutParseResult =
  | { ok: true; data: ParsedCheckout }
  | { ok: false; message: string };

function parseCheckoutForm(formData: FormData): CheckoutParseResult {
  const items = parseItems(field(formData, "items_json"));
  if (!items) {
    return { ok: false, message: "Your bag could not be verified. Return to your bag, remove the affected item and add it again." };
  }

  const payment = z.enum(["cod", "easypaisa", "bank_transfer"]).safeParse(field(formData, "payment_method_code"));
  if (!payment.success) {
    return { ok: false, message: "Please select an available payment method and try again. Your details are still here." };
  }

  const voucher = field(formData, "voucher_code").toUpperCase().slice(0, 32);
  const giftCard = field(formData, "gift_card_code").replace(/\s+/g, "").toUpperCase().slice(0, 64);
  const guestDetails = guestCheckoutDetailsSchema.safeParse({
    recipientName: field(formData, "recipient_name"),
    phone: field(formData, "phone"),
    secondPhone: field(formData, "second_phone"),
    email: field(formData, "contact_email"),
    addressLine1: field(formData, "address_line1"),
    addressLine2: field(formData, "address_line2"),
    city: field(formData, "city"),
    province: field(formData, "province"),
    postalCode: field(formData, "postal_code"),
    note: field(formData, "delivery_note")
  });

  if (!guestDetails.success) {
    const labels: Record<string, string> = {
      recipientName: "Full name",
      phone: "Phone / WhatsApp",
      secondPhone: "Second phone",
      email: "Email address",
      addressLine1: "Delivery address",
      addressLine2: "Address line 2",
      city: "City",
      province: "Province",
      postalCode: "5-digit postal code",
      note: "Delivery note"
    };
    const invalidFields = [...new Set(guestDetails.error.issues.map((issue) =>
      labels[String(issue.path[0])] ?? "delivery details"
    ))];
    return {
      ok: false,
      message: "Please check these fields: " + invalidFields.join(", ") + ". Your entries have been kept."
    };
  }

  if (giftCard && !/^[A-Z0-9-]{8,64}$/.test(giftCard)) {
    return { ok: false, message: "The gift card code format is invalid. Check the code and try again. Your entries have been kept." };
  }

  return {
    ok: true,
    data: {
      items,
      addressId: null,
      guestDetails: guestDetails.data,
      payment: payment.data,
      voucher: voucher || null,
      giftCardHash: hashGiftCard(giftCard)
    }
  };
}

async function resolveCheckoutAddress(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  userId: string,
  details: GuestCheckoutDetails | null
): Promise<string | null> {
  if (!details) return null;

  const { error: profileError } = await admin.from("customer_profiles").upsert({
    user_id: userId,
    full_name: details.recipientName,
    phone: details.phone
  }, { onConflict: "user_id" });
  if (profileError) {
    console.error("[checkout] Guest customer profile could not be saved", {
      code: profileError.code,
      message: profileError.message
    });
    return null;
  }

  const address = {
    label: "Checkout delivery",
    recipient_name: details.recipientName,
    phone: details.phone,
    second_phone: details.secondPhone || null,
    contact_email: details.email || null,
    address_line1: details.addressLine1,
    address_line2: details.addressLine2 || null,
    city: details.city,
    province: details.province || null,
    postal_code: details.postalCode || null,
    delivery_instructions: details.note || null,
    is_default: false
  };
  const saved = await admin.from("customer_addresses")
    .insert({ ...address, user_id: userId })
    .select("id").single();

  if (saved.error || !saved.data?.id) {
    console.error("[checkout] Guest delivery details could not be saved", {
      code: saved.error?.code,
      message: saved.error?.message
    });
    return null;
  }
  return saved.data.id;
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
  const parseResult = parseCheckoutForm(formData);
  if (!parseResult.ok) return { status: "error", message: parseResult.message };
  const parsed = parseResult.data;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const resolvedAddressId = parsed.guestDetails
    ? await resolveCheckoutAddress(admin, user.id, parsed.guestDetails)
    : parsed.addressId;
  if (!resolvedAddressId) return {
    status: "error",
    message: "We could not save your delivery details. Please review the form and try again."
  };
  const { data, error } = await admin.rpc("checkout_preview_quote", {
    p_user_id: user.id,
    p_environment: environment,
    p_address_id: resolvedAddressId,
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

export async function createCustomerCheckoutOrder(
  _previous: CheckoutActionState,
  formData: FormData
): Promise<CheckoutActionState> {
  const { user } = await requireCustomer();
  const parseResult = parseCheckoutForm(formData);
  if (!parseResult.ok) return { status: "error", message: parseResult.message };

  const parsed = parseResult.data;
  const idempotency = uuid.safeParse(field(formData, "idempotency_key"));
  if (!idempotency.success) {
    return {
      status: "error",
      message: "This checkout session has expired. Your entries are still here; please press Place order again."
    };
  }

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const resolvedAddressId = parsed.guestDetails
    ? await resolveCheckoutAddress(admin, user.id, parsed.guestDetails)
    : parsed.addressId;
  if (!resolvedAddressId) {
    return {
      status: "error",
      message: "We could not save your delivery details. Your entries are still here. Please try again; if the problem continues, contact Naffeez support."
    };
  }

  const { data, error } = await admin.rpc("checkout_create_order", {
    p_user_id: user.id,
    p_environment: environment,
    p_idempotency_key: idempotency.data,
    p_address_id: resolvedAddressId,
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
    return { status: "error", message: publicCheckoutError(error.message) };
  }
  if (!orderId || !uuid.safeParse(orderId).success) {
    return {
      status: "error",
      message: "We could not confirm the order. No order confirmation was created. Your entries are still here; please try again."
    };
  }

  await dispatchOrderEmails(environment);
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
