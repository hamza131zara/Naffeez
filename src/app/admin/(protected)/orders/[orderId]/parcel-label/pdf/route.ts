import { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForAuthorisedOrder } from "@/lib/invoices/access";
import { buildParcelLabelPdf, getPdfPageSettings } from "@/lib/invoices/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  await requireAdminPermission("dispatch.manage");
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const environment = await getDeploymentEnvironment();
  const invoice = await loadInvoiceForAuthorisedOrder(orderId, environment);
  if (!invoice) notFound();
  const query = request.nextUrl.searchParams;
  const settings = {
    format: query.get("format") || "LABEL4X6",
    width: query.get("width") || undefined,
    height: query.get("height") || undefined,
    unit: query.get("unit") === "in" ? "in" as const : "mm" as const,
    orientation: query.get("orientation") === "landscape" ? "landscape" as const : "portrait" as const,
    margin: query.get("margin") || "10",
    scale: query.get("scale") || "100"
  };
  getPdfPageSettings(settings, "parcel");
  const pdf = buildParcelLabelPdf(invoice.snapshot_json, settings);
  const download = query.get("download") === "1";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": (download ? "attachment" : "inline") + '; filename="naffeez-' + invoice.snapshot_json.order?.order_number + '-parcel-label.pdf"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
