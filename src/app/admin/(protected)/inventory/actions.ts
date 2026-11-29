"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export async function setInventoryLevel(formData: FormData) {
  const { user } = await requireAdminPermission("inventory.manage");
  const parsed = z.object({
    variantId: z.string().uuid(),
    quantityOnHand: z.coerce.number().int().min(0).max(1000000),
    lowStockThreshold: z.coerce.number().int().min(0).max(1000000),
    reason: z.string().trim().min(3).max(300)
  }).safeParse({
    variantId: String(formData.get("variantId") || ""),
    quantityOnHand: formData.get("quantityOnHand"),
    lowStockThreshold: formData.get("lowStockThreshold"),
    reason: String(formData.get("reason") || "")
  });
  if (!parsed.success) redirect("/admin/inventory?error=invalid");

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_set_variant_inventory_for_environment", {
    p_actor_id: user.id,
    p_variant_id: parsed.data.variantId,
    p_environment: environment,
    p_quantity_on_hand: parsed.data.quantityOnHand,
    p_low_stock_threshold: parsed.data.lowStockThreshold,
    p_reason: parsed.data.reason
  });
  if (error) {
    const message = /reserved quantity/i.test(error.message) ? "reserved" : "adjustment";
    redirect("/admin/inventory?error=" + message);
  }

  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/");
  redirect("/admin/inventory?updated=1");
}
