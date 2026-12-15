import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { loadInvoiceForAuthorisedOrder } from "@/lib/invoices/access";
import { InvoicePaperControls } from "@/components/invoice-print-controls";

export const metadata = { title: "Parcel delivery label" };

export default async function AdminParcelLabelPage({ params }: { params: Promise<{ orderId: string }> }) {
  await requireAdminPermission("dispatch.manage");
  const { orderId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const environment = await getDeploymentEnvironment();
  const invoice = await loadInvoiceForAuthorisedOrder(orderId, environment);
  if (!invoice) notFound();
  const buyer = invoice.snapshot_json.buyer || {};
  const path = "/admin/orders/" + orderId + "/parcel-label/pdf";
  return <div className="container page-section invoice-page">
    <header className="invoice-page__heading"><div><p className="eyebrow">DISPATCH / LABEL</p><h1>{invoice.snapshot_json.order?.order_number}</h1><p>Delivery address from the immutable order snapshot</p></div></header>
    <section className="parcel-label-preview">
      <p className="eyebrow">NAFFEEZ · DELIVERY LABEL</p>
      <h2>{buyer.name || "Recipient not provided"}</h2>
      <h3>{buyer.phone || "Phone not provided"}</h3>
      <p>{buyer.address_line1 || "Address not provided"}</p>
      {buyer.address_line2 && <p>{buyer.address_line2}</p>}
      <p>{[buyer.city, buyer.province, buyer.postal_code, buyer.country || "Pakistan"].filter(Boolean).join(", ")}</p>
      <p className="parcel-label-preview__order">Order {invoice.snapshot_json.order?.order_number}</p>
    </section>
    <InvoicePaperControls basePath={path.replace(/\/pdf$/, "")} documentLabel="Parcel delivery label" defaultFormat="LABEL4X6" />
  </div>;
}
