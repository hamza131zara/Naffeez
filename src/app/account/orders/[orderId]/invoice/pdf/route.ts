import { NextRequest } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyGuestOrderAccessToken } from "@/lib/orders/guest-order-access";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForCustomer } from "@/lib/invoices/access";
import { buildInvoicePdf, getPdfPageSettings } from "@/lib/invoices/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function option(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const format = query.get("format") || "A4";
  return {
    format,
    width: query.get("width") || undefined,
    height: query.get("height") || undefined,
    unit: query.get("unit") === "in" ? "in" as const : "mm" as const,
    orientation: query.get("orientation") === "landscape" ? "landscape" as const : "portrait" as const,
    margin: query.get("margin") || "10",
    scale: query.get("scale") || "100"
  };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: auth } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: order } = await admin.from("orders")
    .select("user_id")
    .eq("id", orderId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!order?.user_id) notFound();
  const sessionOwnsOrder = Boolean(auth.user && auth.user.id === order.user_id);
  const tokenOwnsOrder = verifyGuestOrderAccessToken(
    orderId,
    order.user_id,
    request.nextUrl.searchParams.get("access")
  );
  if (!sessionOwnsOrder && !tokenOwnsOrder) {
    redirect("/account/login?next=/account/orders/" + orderId + "/invoice");
  }
  const invoice = await loadInvoiceForCustomer(orderId, order.user_id, environment);
  if (!invoice) notFound();
  const settings = option(request);
  getPdfPageSettings(settings, "invoice");
  const pdf = buildInvoicePdf(invoice.snapshot_json, invoice.payment_status, settings);
  const download = request.nextUrl.searchParams.get("download") === "1";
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
