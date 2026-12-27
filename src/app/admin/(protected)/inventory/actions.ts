"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { isPostgresUuid } from "@/lib/validation/postgres-uuid.mjs";

function classifyInventoryAdjustmentError(message: string, code?: string | null): string {
  const value = message.toLowerCase();
  if (/reserved quantity|reserved units/.test(value)) return "reserved";
  if (/ledger|purchase-volume|volume available|unreserved units|reconcile/.test(value)) return "ledger";
  if (/permission|inventory management/.test(value)) return "permission";
  if (/deployment environment|does not belong to this/.test(value)) return "environment";
  if (/reason/.test(value)) return "reason";
  if (/quantity|threshold|stock/.test(value)) return "quantity";
  if (/variant/.test(value)) return "variant";
  if (code === "PGRST202" || code === "42883") return "service";
  return "adjustment";
}

export async function setInventoryLevel(formData: FormData) {
  const { user } = await requireAdminPermission("inventory.manage");
  const parsed = z.object({
    variantId: z.string().refine(isPostgresUuid, "Enter a valid product variant ID."),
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
    console.error("[inventory] Manual stock adjustment RPC failed", {
      code: error.code,
      message: error.message,
      details: error.details,
      variantId: parsed.data.variantId,
      environment
    });
    redirect("/admin/inventory?error=" + classifyInventoryAdjustmentError(error.message, error.code));
  }

  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/");
  redirect("/admin/inventory?updated=1");
}


export async function receiveInventoryVolume(formData: FormData) {
  const { user } = await requireAdminPermission("inventory.manage");
  const parsed = z.object({
    volumeCode: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
    volumeLabel: z.string().trim().min(2).max(120),
    supplierName: z.string().trim().max(160),
    receivedOn: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().trim().max(2000)
  }).safeParse({
    volumeCode: String(formData.get("volumeCode") || ""),
    volumeLabel: String(formData.get("volumeLabel") || ""),
    supplierName: String(formData.get("supplierName") || ""),
    receivedOn: String(formData.get("receivedOn") || ""),
    notes: String(formData.get("notes") || "")
  });
  if (!parsed.success) redirect("/admin/inventory/volumes?error=invalid");

  const variantIds = formData.getAll("variantId").map(String);
  const quantities = formData.getAll("quantity").map(String);
  const unitCosts = formData.getAll("unitCost").map(String);
  if (variantIds.length < 1 || variantIds.length > 100
    || variantIds.length !== quantities.length || variantIds.length !== unitCosts.length) {
    redirect("/admin/inventory/volumes?error=lines");
  }

  const lineSchema = z.object({
    variantId: z.string().refine(isPostgresUuid, "Enter a valid product variant ID."),
    quantity: z.coerce.number().int().min(1).max(1000000),
    unitCost: z.coerce.number().finite().min(0).max(10000000)
  });
  const validated = variantIds.map((variantId, index) => lineSchema.safeParse({
    variantId,
    quantity: quantities[index],
    unitCost: unitCosts[index]
  }));
  if (validated.some((item) => !item.success)) redirect("/admin/inventory/volumes?error=lines");
  const lines = validated.map((item) => {
    if (!item.success) throw new Error("Invalid purchase line");
    return {
      variant_id: item.data.variantId,
      quantity: item.data.quantity,
      unit_cost_minor: Math.round(item.data.unitCost * 100)
    };
  });
  if (new Set(lines.map((line) => line.variant_id)).size !== lines.length) {
    redirect("/admin/inventory/volumes?error=duplicate-variant");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data, error } = await admin.rpc("admin_receive_inventory_volume", {
    p_actor_id: user.id,
    p_environment: environment,
    p_volume_code: parsed.data.volumeCode.toUpperCase(),
    p_volume_label: parsed.data.volumeLabel,
    p_volume_type: "purchase",
    p_supplier_name: parsed.data.supplierName || null,
    p_received_on: parsed.data.receivedOn || null,
    p_notes: parsed.data.notes || null,
    p_items: lines
  });
  if (error || !data) {
    console.error("[inventory] Purchase volume RPC failed", {
      code: error?.code,
      message: error?.message,
      details: error?.details,
      environment,
      itemCount: lines.length
    });
    const code = /already exists|duplicate key|unique constraint/i.test(error?.message || "")
      ? "volume-code"
      : /permission|inventory management/i.test(error?.message || "")
        ? "permission"
        : /environment|does not belong/i.test(error?.message || "")
          ? "environment"
          : /unit cost|purchase cost|quantity|variant/i.test(error?.message || "")
            ? "lines"
            : "save";
    redirect("/admin/inventory/volumes?error=" + code);
  }

  revalidatePath("/admin/inventory");
  revalidatePath("/admin/inventory/volumes");
  revalidatePath("/admin/inventory/reports");
  revalidatePath("/admin/products/all");
  revalidatePath("/admin/products");
  revalidatePath("/shop");
  revalidatePath("/");
  redirect("/admin/inventory/volumes?received=1");
}
