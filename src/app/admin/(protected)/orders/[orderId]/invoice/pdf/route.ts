import { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForAuthorisedOrder } from "@/lib/invoices/access";
import { buildInvoicePdf, getPdfPageSettings } from "@/lib/invoices/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  await requireAdminPermission("invoices.manage");
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const environment = await getDeploymentEnvironment();
  const invoice = await loadInvoiceForAuthorisedOrder(orderId, environment);
  if (!invoice) notFound();
  const query = request.nextUrl.searchParams;
  const settings = {
    format: query.get("format") || "A4",
    width: query.get("width") || undefined,
    height: query.get("height") || undefined,
    unit: query.get("unit") === "in" ? "in" as const : "mm" as const,
    orientation: query.get("orientation") === "landscape" ? "landscape" as const : "portrait" as const,
    margin: query.get("margin") || "10",
    scale: query.get("scale") || "100"
  };
  getPdfPageSettings(settings, "invoice");
  const pdf = buildInvoicePdf(invoice.snapshot_json, invoice.payment_status, settings);
  const download = query.get("download") === "1";
  const filename = "naffeez-" + invoice.invoice_number.replace(/[^a-zA-Z0-9_-]/g, "-") + ".pdf";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": (download ? "attachment" : "inline") + '; filename="' + filename + '"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
