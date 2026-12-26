import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForCustomer } from "@/lib/invoices/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyGuestOrderAccessToken } from "@/lib/orders/guest-order-access";
import { InvoiceDocumentPreview } from "@/components/invoice-document-preview";

export const metadata = { title: "Invoice" };

export default async function CustomerInvoicePage({
  params,
  searchParams
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ access?: string }>;
}) {
  const { orderId } = await params;
  const query = await searchParams;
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
  const tokenOwnsOrder = verifyGuestOrderAccessToken(orderId, order.user_id, query.access);
  if (!sessionOwnsOrder && !tokenOwnsOrder) {
    redirect("/account/login?next=/account/orders/" + orderId + "/invoice");
  }
  const invoice = await loadInvoiceForCustomer(orderId, order.user_id, environment);
  if (!invoice) notFound();
  return <InvoiceDocumentPreview
    snapshot={invoice.snapshot_json}
    paymentStatus={invoice.payment_status}
    pdfPath={"/account/orders/" + orderId + "/invoice/pdf"}
    accessToken={tokenOwnsOrder ? query.access : undefined}
  />;
}
