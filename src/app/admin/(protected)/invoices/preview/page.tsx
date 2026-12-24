import { requireAdminPermission } from "@/lib/supabase/permissions";
import { InvoiceDocumentPreview } from "@/components/invoice-document-preview";
import { STAGING_INVOICE_PREVIEW } from "@/lib/invoices/preview-fixture";

export const metadata = { title: "Invoice template preview" };

export default async function AdminInvoiceTemplatePreviewPage() {
  await requireAdminPermission("invoices.manage");
  return <InvoiceDocumentPreview
    snapshot={STAGING_INVOICE_PREVIEW}
    paymentStatus="preview only"
    pdfPath="/admin/invoices/preview/pdf"
    previewOnly
  />;
}
