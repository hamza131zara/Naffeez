import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { STAGING_INVOICE_PREVIEW } from "@/lib/invoices/preview-fixture";
import { buildInvoicePdf, getPdfPageSettings } from "@/lib/invoices/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await requireAdminPermission("invoices.manage");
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
  const pdf = buildInvoicePdf(STAGING_INVOICE_PREVIEW, "preview_only", settings);
  const download = query.get("download") === "1";
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": (download ? "attachment" : "inline") + '; filename="naffeez-staging-invoice-preview.pdf"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
