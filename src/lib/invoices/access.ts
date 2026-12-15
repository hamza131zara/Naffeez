import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { DeploymentEnvironment } from "@/lib/deployment/environment";

export type InvoiceSnapshot = {
  schema_version: number;
  preview_only?: boolean;
  invoice_number: string;
  issued_at: string;
  environment: DeploymentEnvironment;
  currency: string;
  seller: Record<string, string | null>;
  buyer: Record<string, string | null>;
  order: Record<string, string | null>;
  items: Array<Record<string, string | number | null>>;
  totals: Record<string, number>;
  payment?: Record<string, string | null>;
  seller_details_complete: boolean;
};

export type LoadedInvoice = {
  id: string;
  order_id: string;
  invoice_number: string;
  snapshot_json: InvoiceSnapshot;
  payment_status: string;
};

export async function loadInvoiceForCustomer(
  orderId: string,
  userId: string,
  environment: DeploymentEnvironment
): Promise<LoadedInvoice | null> {
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin.from("orders")
    .select("id")
    .eq("id", orderId)
    .eq("user_id", userId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!order) return null;
  return loadInvoiceForAuthorisedOrder(orderId, environment);
}

export async function loadInvoiceForAuthorisedOrder(
  orderId: string,
  environment: DeploymentEnvironment
): Promise<LoadedInvoice | null> {
  const admin = createSupabaseAdminClient();
  const { error: ensureError } = await (admin as any).rpc("ensure_order_invoice_snapshot", {
    p_environment: environment,
    p_order_id: orderId
  });
  if (ensureError) {
    console.error("[invoice] Snapshot lookup failed", { code: ensureError.code });
    return null;
  }

  const [{ data: invoice, error: invoiceError }, { data: payment }] = await Promise.all([
    (admin as any).from("order_invoices").select("id,order_id,invoice_number,snapshot_json")
      .eq("order_id", orderId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("order_payments").select("payment_status")
      .eq("order_id", orderId).eq("deployment_environment", environment).maybeSingle()
  ]);
  if (invoiceError || !invoice) {
    if (invoiceError) console.error("[invoice] Invoice row unavailable", { code: invoiceError.code });
    return null;
  }
  return {
    id: invoice.id,
    order_id: invoice.order_id,
    invoice_number: invoice.invoice_number,
    snapshot_json: invoice.snapshot_json as InvoiceSnapshot,
    payment_status: payment?.payment_status || "not_recorded"
  };
}
