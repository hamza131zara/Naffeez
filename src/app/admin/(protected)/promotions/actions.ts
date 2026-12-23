"use server";

import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { recordAdminAudit } from "@/lib/admin/audit";

export type GiftCardCreateState = {
  status: "idle" | "error" | "success";
  message: string;
  code?: string;
};

function field(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function checked(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function parsePkrMinor(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

function parseLocalPakistaniDate(value: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00+05:00");
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}

function parseUuidList(formData: FormData, key: string): string[] | null {
  const entries = formData.getAll(key)
    .flatMap((value) => String(value).split(/[\r\n,;]+/))
    .map((value) => value.trim())
    .filter(Boolean);
  const parsed = z.array(z.string().uuid()).max(100).safeParse(entries);
  return parsed.success && new Set(parsed.data).size === parsed.data.length ? parsed.data : null;
}

async function validateIds(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  environment: string,
  table: "products" | "categories",
  ids: string[]
) {
  if (!ids.length) return true;
  const { data, error } = await admin.from(table).select("id")
    .eq("deployment_environment", environment).in("id", ids);
  return !error && (data || []).length === ids.length;
}

export async function createVoucher(formData: FormData) {
  const { user } = await requireAdminPermission("promotions.manage");
  const environment = await getDeploymentEnvironment();
  const code = field(formData, "code").toUpperCase();
  const title = field(formData, "title");
  const description = field(formData, "description");
  const category = z.enum(["next_purchase", "event", "gift", "other"]).safeParse(field(formData, "voucher_category"));
  const reward = z.enum(["percentage", "fixed_amount", "free_delivery"]).safeParse(field(formData, "reward_type"));
  const percentText = field(formData, "percent_off");
  const percent = percentText ? Number(percentText) : null;
  const fixed = parsePkrMinor(field(formData, "fixed_amount"));
  const minSubtotal = parsePkrMinor(field(formData, "min_subtotal"));
  const maxText = field(formData, "max_discount");
  const maxDiscount = maxText ? parsePkrMinor(maxText) : null;
  const totalText = field(formData, "total_redemption_limit");
  const totalLimit = totalText ? Number(totalText) : null;
  const perCustomerLimit = Number(field(formData, "per_customer_redemption_limit") || "1");
  const firstOrderOnly = checked(formData, "first_order_only");
  const eventName = field(formData, "event_name");
  const start = parseLocalPakistaniDate(field(formData, "starts_at")) || new Date().toISOString();
  const endText = field(formData, "ends_at");
  const end = endText ? parseLocalPakistaniDate(endText) : null;
  const allowedProducts = parseUuidList(formData, "allowed_product_ids");
  const excludedProducts = parseUuidList(formData, "excluded_product_ids");
  const allowedCategories = parseUuidList(formData, "allowed_category_ids");
  const excludedCategories = parseUuidList(formData, "excluded_category_ids");

  if (allowedProducts && excludedProducts && allowedProducts.some((id) => excludedProducts.includes(id))) {
    redirect("/admin/promotions?error=voucher-product-overlap");
  }
  if (allowedCategories && excludedCategories && allowedCategories.some((id) => excludedCategories.includes(id))) {
    redirect("/admin/promotions?error=voucher-category-overlap");
  }

  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) || title.length < 2 || title.length > 120 ||
      description.length > 1000 || !category.success || !reward.success || minSubtotal === null ||
      (reward.data === "percentage" && ![5, 10, 15, 25, 30].includes(percent || 0)) ||
      (reward.data === "fixed_amount" && (fixed === null || fixed <= 0)) ||
      (reward.data === "free_delivery" && field(formData, "fixed_amount") !== "") ||
      (reward.data === "percentage" && field(formData, "fixed_amount") !== "") ||
      (maxText !== "" && (maxDiscount === null || maxDiscount <= 0)) ||
      (totalText !== "" && (!Number.isInteger(totalLimit) || (totalLimit || 0) <= 0)) ||
      !Number.isInteger(perCustomerLimit) || perCustomerLimit < 1 || perCustomerLimit > 100 ||
      (category.data === "event" && eventName.length < 2) ||
      (endText !== "" && (!end || end <= start)) ||
      !allowedProducts || !excludedProducts || !allowedCategories || !excludedCategories ||
      allowedProducts.some((id) => excludedProducts.includes(id)) ||
      allowedCategories.some((id) => excludedCategories.includes(id))) {
    redirect("/admin/promotions?error=voucher-validation");
  }

  const admin = createSupabaseAdminClient();
  const valid = await Promise.all([
    validateIds(admin, environment, "products", allowedProducts),
    validateIds(admin, environment, "products", excludedProducts),
    validateIds(admin, environment, "categories", allowedCategories),
    validateIds(admin, environment, "categories", excludedCategories)
  ]);
  if (valid.some((result) => !result)) redirect("/admin/promotions?error=scope");

  const { data: existingCode, error: existingCodeError } = await admin.from("promotion_vouchers")
    .select("id").eq("deployment_environment", environment).eq("code", code).maybeSingle();
  if (existingCodeError) redirect("/admin/promotions?error=voucher-check");
  if (existingCode) redirect("/admin/promotions?error=voucher-code-taken");

  const { data, error } = await admin.from("promotion_vouchers").insert({
    deployment_environment: environment,
    code,
    title,
    description: description || null,
    voucher_category: category.data,
    event_name: eventName || null,
    reward_type: reward.data,
    percent_off: reward.data === "percentage" ? percent : null,
    fixed_amount_minor: reward.data === "fixed_amount" ? fixed : null,
    min_subtotal_minor: minSubtotal,
    max_discount_minor: maxDiscount,
    total_redemption_limit: totalLimit,
    per_customer_redemption_limit: perCustomerLimit,
    first_order_only: firstOrderOnly,
    allowed_product_ids: allowedProducts,
    excluded_product_ids: excludedProducts,
    allowed_category_ids: allowedCategories,
    excluded_category_ids: excludedCategories,
    starts_at: start,
    ends_at: end,
    is_active: checked(formData, "is_active"),
    created_by: user.id,
    updated_by: user.id
  }).select("id").single();

  if (error || !data) redirect("/admin/promotions?error=voucher-save");
  await recordAdminAudit({
    actorId: user.id,
    action: "promotion.voucher.create",
    entityType: "promotion_voucher",
    entityId: data.id,
    after: {
      code, title, category: category.data, reward_type: reward.data,
      percent_off: percent, min_subtotal_minor: minSubtotal,
      starts_at: start, ends_at: end, is_active: checked(formData, "is_active"),
      deployment_environment: environment
    }
  });

  revalidatePath("/admin/promotions");
  revalidatePath("/checkout");
  redirect("/admin/promotions?created=voucher");
}

export async function updateVoucher(formData: FormData) {
  const { user } = await requireAdminPermission("promotions.manage");
  const environment = await getDeploymentEnvironment();
  const id = field(formData, "voucher_id");
  if (!z.string().uuid().safeParse(id).success) redirect("/admin/promotions?error=voucher");

  const code = field(formData, "code").toUpperCase();
  const title = field(formData, "title");
  const description = field(formData, "description");
  const category = z.enum(["next_purchase", "event", "gift", "other"]).safeParse(field(formData, "voucher_category"));
  const reward = z.enum(["percentage", "fixed_amount", "free_delivery"]).safeParse(field(formData, "reward_type"));
  const percentText = field(formData, "percent_off");
  const percent = percentText ? Number(percentText) : null;
  const fixed = parsePkrMinor(field(formData, "fixed_amount"));
  const minSubtotal = parsePkrMinor(field(formData, "min_subtotal"));
  const maxText = field(formData, "max_discount");
  const maxDiscount = maxText ? parsePkrMinor(maxText) : null;
  const totalText = field(formData, "total_redemption_limit");
  const totalLimit = totalText ? Number(totalText) : null;
  const perCustomerLimit = Number(field(formData, "per_customer_redemption_limit") || "1");
  const firstOrderOnly = checked(formData, "first_order_only");
  const eventName = field(formData, "event_name");
  const startText = field(formData, "starts_at");
  const start = startText ? parseLocalPakistaniDate(startText) : null;
  const endText = field(formData, "ends_at");
  const end = endText ? parseLocalPakistaniDate(endText) : null;
  const allowedProducts = parseUuidList(formData, "allowed_product_ids");
  const excludedProducts = parseUuidList(formData, "excluded_product_ids");
  const allowedCategories = parseUuidList(formData, "allowed_category_ids");
  const excludedCategories = parseUuidList(formData, "excluded_category_ids");

  if (allowedProducts && excludedProducts && allowedProducts.some((item) => excludedProducts.includes(item))) {
    redirect("/admin/promotions/" + id + "?error=voucher-product-overlap");
  }
  if (allowedCategories && excludedCategories && allowedCategories.some((item) => excludedCategories.includes(item))) {
    redirect("/admin/promotions/" + id + "?error=voucher-category-overlap");
  }
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) || title.length < 2 || title.length > 120 ||
      description.length > 1000 || !category.success || !reward.success || minSubtotal === null ||
      (reward.data === "percentage" && ![5, 10, 15, 25, 30].includes(percent || 0)) ||
      (reward.data === "fixed_amount" && (fixed === null || fixed <= 0)) ||
      (reward.data === "free_delivery" && field(formData, "fixed_amount") !== "") ||
      (reward.data === "percentage" && field(formData, "fixed_amount") !== "") ||
      (maxText !== "" && (maxDiscount === null || maxDiscount <= 0)) ||
      (totalText !== "" && (!Number.isInteger(totalLimit) || (totalLimit || 0) <= 0)) ||
      !Number.isInteger(perCustomerLimit) || perCustomerLimit < 1 || perCustomerLimit > 100 ||
      (category.data === "event" && eventName.length < 2) ||
      (startText !== "" && !start) ||
      (endText !== "" && (!end || !start || end <= start)) ||
      !allowedProducts || !excludedProducts || !allowedCategories || !excludedCategories) {
    redirect("/admin/promotions/" + id + "?error=voucher-validation");
  }

  const admin = createSupabaseAdminClient();
  const [{ data: before }, { data: duplicate }] = await Promise.all([
    admin.from("promotion_vouchers").select("*").eq("id", id).eq("deployment_environment", environment).maybeSingle(),
    admin.from("promotion_vouchers").select("id").eq("deployment_environment", environment).eq("code", code).neq("id", id).maybeSingle()
  ]);
  if (!before) redirect("/admin/promotions?error=voucher");
  if (duplicate) redirect("/admin/promotions/" + id + "?error=voucher-code-taken");

  const valid = await Promise.all([
    validateIds(admin, environment, "products", allowedProducts),
    validateIds(admin, environment, "products", excludedProducts),
    validateIds(admin, environment, "categories", allowedCategories),
    validateIds(admin, environment, "categories", excludedCategories)
  ]);
  if (valid.some((result) => !result)) redirect("/admin/promotions/" + id + "?error=scope");

  const nextValues = {
    code,
    title,
    description: description || null,
    voucher_category: category.data,
    event_name: eventName || null,
    reward_type: reward.data,
    percent_off: reward.data === "percentage" ? percent : null,
    fixed_amount_minor: reward.data === "fixed_amount" ? fixed : null,
    min_subtotal_minor: minSubtotal,
    max_discount_minor: maxDiscount,
    total_redemption_limit: totalLimit,
    per_customer_redemption_limit: perCustomerLimit,
    first_order_only: firstOrderOnly,
    allowed_product_ids: allowedProducts,
    excluded_product_ids: excludedProducts,
    allowed_category_ids: allowedCategories,
    excluded_category_ids: excludedCategories,
    starts_at: start || new Date().toISOString(),
    ends_at: end,
    is_active: checked(formData, "is_active"),
    updated_by: user.id,
    updated_at: new Date().toISOString()
  };
  const { error } = await admin.from("promotion_vouchers").update(nextValues)
    .eq("id", id).eq("deployment_environment", environment);
  if (error) {
    console.error("[admin/promotions] Voucher update failed", { code: error.code, message: error.message, voucherId: id });
    redirect("/admin/promotions/" + id + "?error=voucher-save");
  }

  await recordAdminAudit({
    actorId: user.id,
    action: "promotion.voucher.update",
    entityType: "promotion_voucher",
    entityId: id,
    before: {
      code: before.code, title: before.title, reward_type: before.reward_type,
      percent_off: before.percent_off, min_subtotal_minor: before.min_subtotal_minor,
      is_active: before.is_active
    },
    after: {
      code, title, reward_type: reward.data, percent_off: nextValues.percent_off,
      min_subtotal_minor: minSubtotal, is_active: nextValues.is_active,
      deployment_environment: environment
    }
  });

  revalidatePath("/admin/promotions");
  revalidatePath("/checkout");
  redirect("/admin/promotions?updated=voucher");
}

export async function deleteVoucher(formData: FormData) {
  const { user } = await requireAdminPermission("promotions.manage");
  const id = field(formData, "voucher_id");
  if (!z.string().uuid().safeParse(id).success || field(formData, "confirm_delete") !== "yes") {
    redirect("/admin/promotions?error=voucher");
  }

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: before } = await admin.from("promotion_vouchers")
    .select("id,code,title,is_active")
    .eq("id", id).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/promotions?error=voucher");

  const { count, error: redemptionError } = await admin.from("voucher_redemptions")
    .select("id", { count: "exact", head: true }).eq("voucher_id", id);
  if (redemptionError) {
    console.error("[admin/promotions] Voucher redemption count failed", {
      code: redemptionError.code, message: redemptionError.message, voucherId: id
    });
    redirect("/admin/promotions?error=voucher-delete");
  }
  if ((count || 0) > 0) redirect("/admin/promotions?error=voucher-used-delete");

  const { error } = await admin.from("promotion_vouchers")
    .delete().eq("id", id).eq("deployment_environment", environment);
  if (error) {
    console.error("[admin/promotions] Voucher delete failed", { code: error.code, message: error.message, voucherId: id });
    redirect("/admin/promotions?error=voucher-delete");
  }

  await recordAdminAudit({
    actorId: user.id,
    action: "promotion.voucher.delete",
    entityType: "promotion_voucher",
    entityId: id,
    before: { code: before.code, title: before.title, is_active: before.is_active, deployment_environment: environment }
  });
  revalidatePath("/admin/promotions");
  revalidatePath("/checkout");
  redirect("/admin/promotions?deleted=voucher");
}

export async function createGiftCard(
  _previous: GiftCardCreateState,
  formData: FormData
): Promise<GiftCardCreateState> {
  const { user } = await requireAdminPermission("promotions.manage");
  const environment = await getDeploymentEnvironment();
  const balance = parsePkrMinor(field(formData, "initial_balance"));
  const recipient = field(formData, "recipient_email");
  const expiresText = field(formData, "expires_at");
  const expiresAt = expiresText ? parseLocalPakistaniDate(expiresText) : null;

  if (balance === null || balance < 100 ||
      (recipient && !z.string().email().max(254).safeParse(recipient).success) ||
      (expiresText && !expiresAt) || (expiresAt && expiresAt <= new Date().toISOString())) {
    return { status: "error", message: "Enter a gift-card amount of at least PKR 1, a valid email and a future expiry date." };
  }

  const code = "NAF-GC-" + randomBytes(6).toString("hex").toUpperCase();
  const codeHash = createHash("sha256").update(code).digest("hex");
  const codeSuffix = code.slice(-4);
  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("admin_issue_gift_card", {
    p_actor_id: user.id,
    p_environment: environment,
    p_code_hash: codeHash,
    p_code_suffix: codeSuffix,
    p_balance_minor: balance,
    p_recipient_email: recipient || null,
    p_expires_at: expiresAt
  });

  if (error) {
    console.error("[admin/promotions] Gift card issue failed", { code: error.code, message: error.message });
    return { status: "error", message: "The gift card could not be issued. No card or balance was created." };
  }

  revalidatePath("/admin/promotions");
  return {
    status: "success",
    message: "Gift card created. Copy this code now; it is stored as a one-way hash and cannot be shown again.",
    code
  };
}

export async function toggleVoucherStatus(formData: FormData) {
  const { user } = await requireAdminPermission("promotions.manage");
  const id = field(formData, "voucher_id");
  const nextActive = field(formData, "next_status") === "active";
  if (!z.string().uuid().safeParse(id).success) redirect("/admin/promotions?error=voucher");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: before } = await admin.from("promotion_vouchers").select("code,is_active")
    .eq("id", id).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/promotions?error=voucher");

  const { error } = await admin.from("promotion_vouchers").update({
    is_active: nextActive,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }).eq("id", id).eq("deployment_environment", environment);
  if (error) redirect("/admin/promotions?error=voucher-save");

  await recordAdminAudit({
    actorId: user.id,
    action: "promotion.voucher.toggle",
    entityType: "promotion_voucher",
    entityId: id,
    before: { code: before.code, is_active: before.is_active },
    after: { code: before.code, is_active: nextActive, deployment_environment: environment }
  });
  revalidatePath("/admin/promotions");
  revalidatePath("/checkout");
  redirect("/admin/promotions?updated=voucher");
}

export async function toggleGiftCardStatus(formData: FormData) {
  const { user } = await requireAdminPermission("promotions.manage");
  const id = field(formData, "gift_card_id");
  const next = z.enum(["active", "paused", "expired"]).safeParse(field(formData, "next_status"));
  if (!z.string().uuid().safeParse(id).success || !next.success) redirect("/admin/promotions?error=gift-card");

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: before } = await admin.from("gift_cards").select("code_suffix,status")
    .eq("id", id).eq("deployment_environment", environment).maybeSingle();
  if (!before) redirect("/admin/promotions?error=gift-card");

  const { error } = await admin.from("gift_cards").update({
    status: next.data,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }).eq("id", id).eq("deployment_environment", environment);
  if (error) redirect("/admin/promotions?error=gift-card-save");

  await recordAdminAudit({
    actorId: user.id,
    action: "promotion.gift_card.status",
    entityType: "gift_card",
    entityId: id,
    before: { suffix: before.code_suffix, status: before.status },
    after: { suffix: before.code_suffix, status: next.data, deployment_environment: environment }
  });
  revalidatePath("/admin/promotions");
  revalidatePath("/checkout");
  redirect("/admin/promotions?updated=gift-card");
}
