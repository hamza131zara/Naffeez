"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

const settingsSchema = z.object({
  productEyebrow: z.string().trim().max(80),
  recommendationsEnabled: z.boolean(),
  recommendationsEyebrow: z.string().trim().max(80),
  recommendationsTitle: z.string().trim().max(120),
  recommendationsDescription: z.string().trim().max(300),
  recommendationsMaxProducts: z.number().int().min(2).max(8),
  recommendationsScope: z.enum(["subcategory", "main-category"]),
  recommendationsLayout: z.enum(["automatic", "grid"])
});

export async function saveProductDetailPageSettings(formData: FormData) {
  const { user } = await requireAdminPermission("products.manage");
  const parsed = settingsSchema.safeParse({
    productEyebrow: String(formData.get("productEyebrow") ?? ""),
    recommendationsEnabled: formData.get("recommendationsEnabled") === "on",
    recommendationsEyebrow: String(formData.get("recommendationsEyebrow") ?? ""),
    recommendationsTitle: String(formData.get("recommendationsTitle") ?? ""),
    recommendationsDescription: String(formData.get("recommendationsDescription") ?? ""),
    recommendationsMaxProducts: Number(formData.get("recommendationsMaxProducts")),
    recommendationsScope: String(formData.get("recommendationsScope") ?? ""),
    recommendationsLayout: String(formData.get("recommendationsLayout") ?? "")
  });

  if (!parsed.success) redirect("/admin/products/product-details-page?error=validation");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("storefront_content")
    .select("value_json,is_published")
    .eq("key", "product_detail_page")
    .eq("deployment_environment", environment)
    .maybeSingle();
  const published = formData.get("published") === "on";
  const after = { value_json: parsed.data, is_published: published };

  const { error } = await admin.from("storefront_content").upsert({
    key: "product_detail_page",
    deployment_environment: environment,
    value_json: parsed.data,
    is_published: published,
    updated_by: user.id,
    updated_at: new Date().toISOString()
  }, { onConflict: "key,deployment_environment" });

  if (error) redirect("/admin/products/product-details-page?error=save");

  await recordAdminAudit({
    actorId: user.id,
    action: "storefront_content.update",
    entityType: "product_detail_page",
    before: before ? { value_json: before.value_json, is_published: before.is_published } : undefined,
    after
  });

  revalidatePath("/products/[slug]", "page");
  revalidatePath("/admin/products/product-details-page");
  redirect("/admin/products/product-details-page?updated=1");
}
