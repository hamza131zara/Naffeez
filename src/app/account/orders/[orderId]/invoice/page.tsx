import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForCustomer } from "@/lib/invoices/access";
import { InvoiceDocumentPreview } from "@/components/invoice-document-preview";

export const metadata = { title: "Invoice" };

export default async function CustomerInvoicePage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login?reason=not-configured");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/account/login?next=/account/orders/" + orderId + "/invoice");
  const environment = await getDeploymentEnvironment();
  const invoice = await loadInvoiceForCustomer(orderId, data.user.id, environment);
  if (!invoice) notFound();
  return <InvoiceDocumentPreview
    snapshot={invoice.snapshot_json}
    paymentStatus={invoice.payment_status}
    pdfPath={"/account/orders/" + orderId + "/invoice/pdf"}
  />;
}
