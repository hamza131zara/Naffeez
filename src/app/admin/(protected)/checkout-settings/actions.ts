"use server";

import "server-only";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { recordAdminAudit } from "@/lib/admin/audit";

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

export async function saveCheckoutSettings(formData: FormData) {
  const { user } = await requireAdminPermission("payments.settings");
  const environment = await getDeploymentEnvironment();
  const checkoutEnabled = checked(formData, "checkout_enabled");
  const qrMinutes = Number(field(formData, "qr_reservation_minutes"));
  const codHours = Number(field(formData, "cod_reservation_hours"));
  const proofHours = Number(field(formData, "proof_review_hours"));

  if (!Number.isInteger(qrMinutes) || qrMinutes < 5 || qrMinutes > 1440 ||
      !Number.isInteger(codHours) || codHours < 1 || codHours > 168 ||
      !Number.isInteger(proofHours) || proofHours < 1 || proofHours > 168) {
    redirect("/admin/checkout-settings?error=settings");
  }

  const admin = createSupabaseAdminClient();
  if (checkoutEnabled) {
    const [{ data: zones }, { data: methods }] = await Promise.all([
      admin.from("delivery_zones").select("cod_enabled,prepaid_enabled")
        .eq("deployment_environment", environment).eq("is_active", true),
      admin.from("checkout_payment_methods").select("method_code")
        .eq("deployment_environment", environment).eq("is_active", true)
    ]);
    if (!zones?.length || !methods?.length) redirect("/admin/checkout-settings?error=coverage");

    const activeMethods = new Set(methods.map((item) => item.method_code));
    if ((activeMethods.has("cod") && !zones.some((zone) => zone.cod_enabled)) ||
        ([...activeMethods].some((code) => code === "easypaisa" || code === "bank_transfer") &&
          !zones.some((zone) => zone.prepaid_enabled))) {
      redirect("/admin/checkout-settings?error=coverage");
    }
  }

  const { data: before } = await admin.from("checkout_settings").select("*")
    .eq("deployment_environment", environment).maybeSingle();
  const { error } = await admin.from("checkout_settings").upsert({
    deployment_environment: environment,
    checkout_enabled: checkoutEnabled,
    qr_reservation_minutes: qrMinutes,
    cod_reservation_hours: codHours,
    proof_review_hours: proofHours,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }, { onConflict: "deployment_environment" });

  if (error) redirect("/admin/checkout-settings?error=save");
  await recordAdminAudit({
    actorId: user.id,
    action: "checkout.settings.update",
    entityType: "checkout_settings",
    before: before ? {
      checkout_enabled: before.checkout_enabled,
      qr_reservation_minutes: before.qr_reservation_minutes,
      cod_reservation_hours: before.cod_reservation_hours,
      proof_review_hours: before.proof_review_hours
    } : null,
    after: {
      checkout_enabled: checkoutEnabled,
      qr_reservation_minutes: qrMinutes,
      cod_reservation_hours: codHours,
      proof_review_hours: proofHours,
      deployment_environment: environment
    }
  });

  revalidatePath("/checkout");
  redirect("/admin/checkout-settings?updated=settings");
}

export async function saveDeliveryZone(formData: FormData) {
  const { user } = await requireAdminPermission("delivery.settings");
  const environment = await getDeploymentEnvironment();
  const id = field(formData, "zone_id");
  const zoneName = field(formData, "zone_name");
  const city = field(formData, "city_name");
  const province = field(formData, "province_name");
  const prefix = field(formData, "postal_prefix");
  const feeText = field(formData, "shipping_fee");
  const fee = feeText ? parsePkrMinor(feeText) : null;
  const freeText = field(formData, "free_shipping_min");
  const freeShippingMin = freeText ? parsePkrMinor(freeText) : null;
  const isCountrywide = checked(formData, "is_countrywide");

  if (!z.string().trim().min(2).max(100).safeParse(zoneName).success ||
      !z.string().trim().min(2).max(100).safeParse(city).success ||
      (feeText && fee === null) || (!feeText && !freeText) ||
      (freeText && freeShippingMin === null) ||
      province.length > 100 || prefix.length > 12 ||
      (id && !z.string().uuid().safeParse(id).success)) {
    redirect("/admin/checkout-settings?error=zone");
  }

  const priority = Number(field(formData, "priority") || "0");
  if (!Number.isInteger(priority) || priority < -1000 || priority > 1000) {
    redirect("/admin/checkout-settings?error=zone");
  }

  const admin = createSupabaseAdminClient();
  const payload = {
    deployment_environment: environment,
    zone_name: zoneName,
    city_name: city,
    is_countrywide: isCountrywide,
    province_name: isCountrywide ? null : province || null,
    postal_prefix: isCountrywide ? null : prefix || null,
    shipping_fee_minor: fee,
    free_shipping_min_minor: freeShippingMin,
    cod_enabled: checked(formData, "cod_enabled"),
    prepaid_enabled: checked(formData, "prepaid_enabled"),
    is_active: checked(formData, "is_active"),
    priority,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  };

  let before: unknown = null;
  let zoneId = id;
  if (id) {
    const { data } = await admin.from("delivery_zones").select("*")
      .eq("id", id).eq("deployment_environment", environment).maybeSingle();
    if (!data) redirect("/admin/checkout-settings?error=zone");
    before = {
      zone_name: data.zone_name,
      city_name: data.city_name,
      is_countrywide: data.is_countrywide,
      is_active: data.is_active,
      shipping_fee_minor: data.shipping_fee_minor,
      free_shipping_min_minor: data.free_shipping_min_minor
    };
    const { error } = await admin.from("delivery_zones").update(payload)
      .eq("id", id).eq("deployment_environment", environment);
    if (error) redirect("/admin/checkout-settings?error=zone-save");
  } else {
    const { data, error } = await admin.from("delivery_zones")
      .insert({ ...payload, created_by: user.id }).select("id").single();
    if (error || !data) redirect("/admin/checkout-settings?error=zone-save");
    zoneId = data.id;
  }

  await recordAdminAudit({
    actorId: user.id,
    action: "checkout.delivery_zone.save",
    entityType: "delivery_zone",
    entityId: zoneId,
    before,
    after: {
      zone_name: zoneName,
      city_name: city,
      is_countrywide: isCountrywide,
      shipping_fee_minor: fee,
      free_shipping_min_minor: freeShippingMin,
      is_active: payload.is_active,
      cod_enabled: payload.cod_enabled,
      prepaid_enabled: payload.prepaid_enabled,
      deployment_environment: environment
    }
  });

  revalidatePath("/admin/checkout-settings");
  revalidatePath("/checkout");
  redirect("/admin/checkout-settings?updated=zone");
}

export async function saveCheckoutPaymentMethod(formData: FormData) {
  const { user } = await requireAdminPermission("payments.settings");
  const environment = await getDeploymentEnvironment();
  const code = z.enum(["cod", "easypaisa", "bank_transfer"]).safeParse(field(formData, "method_code"));
  const displayName = field(formData, "display_name");
  const accountTitle = field(formData, "account_title");
  const accountReference = field(formData, "account_reference");
  const bankName = field(formData, "bank_name");
  const providerName = field(formData, "provider_name");
  const instructions = field(formData, "instructions");
  const sortOrder = Number(field(formData, "sort_order") || "0");

  if (!code.success || displayName.length < 2 || displayName.length > 80 ||
      accountTitle.length > 120 || accountReference.length > 120 || bankName.length > 100 ||
      providerName.length > 80 || instructions.length > 2000 ||
      !Number.isInteger(sortOrder) || sortOrder < -1000 || sortOrder > 1000) {
    redirect("/admin/checkout-settings?error=payment-method");
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin.from("checkout_payment_methods").select("*")
    .eq("deployment_environment", environment).eq("method_code", code.data).maybeSingle();

  let qrPath = existing?.qr_storage_path || null;
  const upload = formData.get("qr_file");
  if (upload instanceof File && upload.size > 0) {
    const extensions: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp"
    };
    if (!extensions[upload.type] || upload.size > 2 * 1024 * 1024) {
      redirect("/admin/checkout-settings?error=qr-file");
    }
    const nextPath = environment + "/" + code.data + "/" + randomUUID() + "." + extensions[upload.type];
    const { error: uploadError } = await admin.storage.from("payment-qr").upload(
      nextPath,
      await upload.arrayBuffer(),
      { contentType: upload.type, upsert: false, cacheControl: "3600" }
    );
    if (uploadError) redirect("/admin/checkout-settings?error=qr-upload");
    qrPath = nextPath;
  }

  const active = checked(formData, "is_active");
  if (active && code.data !== "cod" &&
      (!accountTitle || accountReference.length < 4 || !qrPath)) {
    if (qrPath && qrPath !== existing?.qr_storage_path) {
      await admin.storage.from("payment-qr").remove([qrPath]);
    }
    redirect("/admin/checkout-settings?error=payment-incomplete");
  }

  const payload = {
    deployment_environment: environment,
    method_code: code.data,
    display_name: displayName,
    provider_name: providerName || null,
    account_title: accountTitle || null,
    account_reference: accountReference || null,
    bank_name: bankName || null,
    instructions: instructions || null,
    qr_storage_path: qrPath,
    is_active: active,
    sort_order: sortOrder,
    created_by: existing?.created_by || user.id,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  };

  const { error } = await admin.from("checkout_payment_methods").upsert(payload, {
    onConflict: "deployment_environment,method_code"
  });
  if (error) {
    if (qrPath && qrPath !== existing?.qr_storage_path) {
      await admin.storage.from("payment-qr").remove([qrPath]);
    }
    redirect("/admin/checkout-settings?error=payment-save");
  }

  await recordAdminAudit({
    actorId: user.id,
    action: "checkout.payment_method.save",
    entityType: "checkout_payment_method",
    before: existing ? {
      is_active: existing.is_active,
      display_name: existing.display_name,
      has_qr: Boolean(existing.qr_storage_path)
    } : null,
    after: {
      method_code: code.data,
      display_name: displayName,
      is_active: active,
      has_qr: Boolean(qrPath),
      deployment_environment: environment
    }
  });

  revalidatePath("/admin/checkout-settings");
  revalidatePath("/checkout");
  redirect("/admin/checkout-settings?updated=payment-method");
}
