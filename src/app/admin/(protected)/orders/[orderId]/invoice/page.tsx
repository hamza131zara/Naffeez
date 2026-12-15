import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForAuthorisedOrder } from "@/lib/invoices/access";
import { InvoiceDocumentPreview } from "@/components/invoice-document-preview";

export const metadata = { title: "Order invoice" };

export default async function AdminOrderInvoicePage({ params }: { params: Promise<{ orderId: string }> }) {
  await requireAdminPermission("invoices.manage");
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const environment = await getDeploymentEnvironment();
  const invoice = await loadInvoiceForAuthorisedOrder(orderId, environment);
  if (!invoice) notFound();
  return <InvoiceDocumentPreview
    snapshot={invoice.snapshot_json}
    paymentStatus={invoice.payment_status}
    pdfPath={"/admin/orders/" + orderId + "/invoice/pdf"}
  />;
}
