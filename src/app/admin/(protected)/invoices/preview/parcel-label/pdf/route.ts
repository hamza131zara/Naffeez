import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { buildParcelLabelPdf, getPdfPageSettings } from "@/lib/invoices/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fixture = {
  preview_only: true,
  currency: "PKR",
  seller: { name: "Naffeez" },
  buyer: {
    name: "Example recipient",
    phone: "0000000000",
    address_line1: "Example delivery address — not for shipping",
    address_line2: null,
    city: "Example city",
    province: "Example province",
    postal_code: "00000",
    country: "Pakistan"
  },
  order: { id: "00000000-0000-4000-8000-000000000001", order_number: "NF-STG-PREVIEW" },
  items: [],
  totals: { subtotal_minor: 0, shipping_minor: 0, total_minor: 0 }
};

export async function GET(request: NextRequest) {
  await requireAdminPermission("dispatch.manage");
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
  const pdf = buildParcelLabelPdf(fixture, settings);
  const download = query.get("download") === "1";
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": (download ? "attachment" : "inline") + '; filename="naffeez-staging-parcel-label-preview.pdf"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
