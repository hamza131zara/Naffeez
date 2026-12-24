"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { getAuthSessionId } from "@/lib/auth/security";

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[+0-9() .-]{7,24}$/),
  marketingOptIn: z.boolean()
});
const addressSchema = z.object({
  label: z.string().trim().min(1).max(40),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[+0-9() .-]{7,24}$/),
  addressLine1: z.string().trim().min(5).max(240),
  addressLine2: z.string().trim().max(240),
  city: z.string().trim().min(2).max(100),
  province: z.string().trim().max(100),
  postalCode: z.string().trim().max(24),
  deliveryInstructions: z.string().trim().max(500)
});

async function requireCustomer() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login?reason=not-configured");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/account/login");
  return { supabase, user: data.user };
}

export async function updateCustomerProfile(formData: FormData) {
  const { supabase, user } = await requireCustomer();
  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
    marketingOptIn: formData.get("marketingOptIn") === "on"
  });
  if (!parsed.success) redirect("/account?error=profile");
  const { data: previousConsent, error: consentReadError } = await supabase.from("customer_profiles")
    .select("marketing_email_opt_in,marketing_opted_in_at,marketing_opt_in_source")
    .eq("user_id", user.id).maybeSingle();
  if (consentReadError) redirect("/account?error=profile");
  const { error } = await supabase.from("customer_profiles").update({
    full_name: parsed.data.fullName,
    phone: parsed.data.phone,
    marketing_email_opt_in: parsed.data.marketingOptIn,
    marketing_opted_in_at: parsed.data.marketingOptIn
      ? previousConsent?.marketing_email_opt_in
        ? previousConsent.marketing_opted_in_at
        : new Date().toISOString()
      : null,
    marketing_opt_in_source: parsed.data.marketingOptIn
      ? previousConsent?.marketing_email_opt_in
        ? previousConsent.marketing_opt_in_source
        : "account_settings"
      : null
  }).eq("user_id", user.id);
  if (error) redirect("/account?error=profile");
  revalidatePath("/account");
  redirect("/account?updated=profile");
}

export async function addCustomerAddress(formData: FormData) {
  const { supabase, user } = await requireCustomer();
  const parsed = addressSchema.safeParse({
    label: formData.get("label"),
    recipientName: formData.get("recipientName"),
    phone: formData.get("phone"),
    addressLine1: formData.get("addressLine1"),
    addressLine2: String(formData.get("addressLine2") || ""),
    city: formData.get("city"),
    province: String(formData.get("province") || ""),
    postalCode: String(formData.get("postalCode") || ""),
    deliveryInstructions: String(formData.get("deliveryInstructions") || "")
  });
  if (!parsed.success) redirect("/account?error=address");
  const { data: defaultAddress } = await supabase.from("customer_addresses")
    .select("id").eq("user_id", user.id).eq("is_default", true).maybeSingle();
  const { error } = await supabase.from("customer_addresses").insert({
    user_id: user.id, label: parsed.data.label, recipient_name: parsed.data.recipientName,
    phone: parsed.data.phone, address_line1: parsed.data.addressLine1,
    address_line2: parsed.data.addressLine2 || null, city: parsed.data.city,
    province: parsed.data.province || null, postal_code: parsed.data.postalCode || null,
    delivery_instructions: parsed.data.deliveryInstructions || null, is_default: !defaultAddress
  });
  if (error) redirect("/account?error=address");
  revalidatePath("/account");
  redirect("/account?updated=address");
}

export async function setDefaultCustomerAddress(formData: FormData) {
  const { supabase, user } = await requireCustomer();
  const addressId = String(formData.get("addressId") || "");
  if (!z.string().uuid().safeParse(addressId).success) redirect("/account?error=address");
  const { error: clearError } = await supabase.from("customer_addresses")
    .update({ is_default: false }).eq("user_id", user.id);
  if (clearError) redirect("/account?error=address");
  const { error } = await supabase.from("customer_addresses")
    .update({ is_default: true }).eq("user_id", user.id).eq("id", addressId);
  if (error) redirect("/account?error=address");
  revalidatePath("/account");
  redirect("/account?updated=address");
}

export async function deleteCustomerAddress(formData: FormData) {
  const { supabase, user } = await requireCustomer();
  const addressId = String(formData.get("addressId") || "");
  if (!z.string().uuid().safeParse(addressId).success) redirect("/account?error=address");
  const { data: address } = await supabase.from("customer_addresses")
    .select("id,is_default").eq("user_id", user.id).eq("id", addressId).maybeSingle();
  if (!address) redirect("/account?error=address");
  const { error } = await supabase.from("customer_addresses")
    .delete().eq("user_id", user.id).eq("id", addressId);
  if (error) redirect("/account?error=address");
  if (address.is_default) {
    const { data: nextAddress } = await supabase.from("customer_addresses")
      .select("id").eq("user_id", user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (nextAddress) {
      await supabase.from("customer_addresses").update({ is_default: true })
        .eq("user_id", user.id).eq("id", nextAddress.id);
    }
  }
  revalidatePath("/account");
  redirect("/account?updated=address");
}

export async function signOutCustomer() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const [{ data: userData }, { data: sessionData }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.auth.getSession()
    ]);
    const sessionId = sessionData.session ? getAuthSessionId(sessionData.session.access_token) : null;
    if (userData.user && sessionId) {
      const admin = createSupabaseAdminClient();
      const environment = await getDeploymentEnvironment();
      await admin.from("auth_login_sessions").update({
        status: "revoked",
        ended_at: new Date().toISOString(),
        end_reason: "customer_signed_out"
      }).eq("deployment_environment", environment)
        .eq("session_id", sessionId)
        .eq("user_id", userData.user.id);
    }
    await supabase.auth.signOut();
  }
  redirect("/account/login");
}
