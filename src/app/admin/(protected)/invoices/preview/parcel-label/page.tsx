import { requireAdminPermission } from "@/lib/supabase/permissions";
import { InvoicePaperControls } from "@/components/invoice-print-controls";

export const metadata = { title: "Parcel label template preview" };

export default async function ParcelLabelTemplatePreviewPage() {
  await requireAdminPermission("dispatch.manage");
  return <div className="container page-section invoice-page">
    <p className="invoice-preview-warning" role="status">STAGING TEMPLATE PREVIEW · NOT FOR SHIPPING · Example address only.</p>
    <header className="invoice-page__heading"><div><p className="eyebrow">NAFFEEZ / DISPATCH</p><h1>Parcel label template</h1><p>Example recipient · Example order</p></div></header>
    <section className="parcel-label-preview">
      <p className="eyebrow">NAFFEEZ · DELIVERY LABEL</p>
      <h2>Example recipient</h2>
      <h3>0000000000 · Example phone</h3>
      <p>Example delivery address — not for shipping</p>
      <p>Example city, Example province, 00000, Pakistan</p>
      <p className="parcel-label-preview__order">Order NF-STG-PREVIEW · SAMPLE ONLY</p>
    </section>
    <InvoicePaperControls basePath="/admin/invoices/preview/parcel-label" documentLabel="Parcel label template" defaultFormat="LABEL4X6" />
  </div>;
}
