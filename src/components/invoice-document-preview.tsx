import Link from "next/link";
import { InvoicePaperControls } from "@/components/invoice-print-controls";
import type { InvoiceSnapshot } from "@/lib/invoices/access";
import { formatPKR } from "@/lib/format";

function money(minor: number, currency: string) {
  return currency === "PKR" ? formatPKR(minor) : currency + " " + (minor / 100).toFixed(2);
}

export function InvoiceDocumentPreview({
  snapshot,
  paymentStatus,
  pdfPath,
  previewOnly = false,
  accessToken
}: {
  snapshot: InvoiceSnapshot;
  paymentStatus: string;
  pdfPath: string;
  previewOnly?: boolean;
  accessToken?: string;
}) {
  const seller = snapshot.seller || {};
  const buyer = snapshot.buyer || {};
  const order = snapshot.order || {};
  const totals = snapshot.totals || {};
  const currency = snapshot.currency || "PKR";
  const pdfAccessQuery = accessToken ? "?access=" + encodeURIComponent(accessToken) : "";
  const pdfOpenHref = pdfPath + pdfAccessQuery;
  const pdfDownloadHref = pdfOpenHref + (pdfAccessQuery ? "&" : "?") + "download=1";

  return (
    <div className="container page-section invoice-page">
      {previewOnly && <p className="invoice-preview-warning" role="status">STAGING TEMPLATE PREVIEW · NOT A VALID INVOICE · No order has been created.</p>}
      {!snapshot.seller_details_complete && <p className="auth-message auth-message--error" role="status">
        Owner setup required: complete the legal seller name and verified business address in Site Settings → Store Identity & Contact before using invoices for real orders.
      </p>}
      <header className="invoice-page__heading">
        <div>
          <p className="eyebrow">NAFFEEZ / INVOICE</p>
          <h1>{previewOnly ? "Invoice template preview" : snapshot.invoice_number}</h1>
          <p>{previewOnly ? "Sample layout only" : "Order " + (order.order_number || "")}</p>
        </div>
        {!previewOnly && <div className="admin-page-heading__actions">
          <Link className="button button--secondary" href={pdfOpenHref}>Open PDF</Link>
          <Link className="button button--primary" href={pdfDownloadHref}>Download PDF</Link>
        </div>}
      </header>

      <section className="invoice-document">
        {previewOnly && <div className="invoice-document__watermark">PREVIEW ONLY</div>}
        <header className="invoice-document__brand">
          <div><strong>NAFFEEZ</strong><small>MODERN MENSWEAR</small></div>
          <div className="invoice-document__number"><span>INVOICE</span><strong>{snapshot.invoice_number}</strong><small>{String(snapshot.issued_at || "").slice(0, 10)}</small></div>
        </header>
        <div className="invoice-document__parties">
          <section>
            <p className="eyebrow">FROM</p>
            <h2>{seller.legal_name || seller.name || "Naffeez"}</h2>
            {seller.address && <p>{seller.address}</p>}
            {seller.support_phone && <p>{seller.support_phone}</p>}
            {seller.support_email && <p>{seller.support_email}</p>}
            {seller.business_registration_number && <p>Registration: {seller.business_registration_number}</p>}
            {seller.tax_registration_number && <p>Tax ID: {seller.tax_registration_number}</p>}
          </section>
          <section>
            <p className="eyebrow">BILL TO / SHIP TO</p>
            <h2>{buyer.name || "Customer"}</h2>
            {buyer.phone && <p>{buyer.phone}</p>}
            {buyer.email && <p>{buyer.email}</p>}
            {[buyer.address_line1, buyer.address_line2, [buyer.city, buyer.province, buyer.postal_code].filter(Boolean).join(", "), buyer.country || "Pakistan"].filter(Boolean).map((line, index) => <p key={index}>{line}</p>)}
          </section>
        </div>

        <div className="invoice-document__meta">
          <span>Order reference <strong>{order.order_number || "—"}</strong></span>
          <span>Payment <strong>{paymentStatus.replaceAll("_", " ")}</strong></span>
        </div>

        <div className="invoice-document__items">
          <div className="invoice-document__row invoice-document__row--head"><span>Item</span><span>Qty</span><span>Unit</span><span>Total</span></div>
          {(snapshot.items || []).map((item, index) => (
            <div className="invoice-document__row" key={index}>
              <span><strong>{item.title}</strong><small>{[item.color, item.size, item.sku].filter(Boolean).join(" · ")}</small></span>
              <span>{item.quantity}</span>
              <span>{money(Number(item.unit_price_minor || 0), currency)}</span>
              <strong>{money(Number(item.line_total_minor || 0), currency)}</strong>
            </div>
          ))}
        </div>

        <div className="invoice-document__totals">
          <div><span>Subtotal</span><strong>{money(Number(totals.subtotal_minor || 0), currency)}</strong></div>
          <div><span>Delivery</span><strong>{money(Number(totals.shipping_minor || 0), currency)}</strong></div>
          {Number(totals.discount_minor || 0) > 0 && <div><span>Discount</span><strong>−{money(Number(totals.discount_minor), currency)}</strong></div>}
          {Number(totals.gift_card_minor || 0) > 0 && <div><span>Gift card</span><strong>−{money(Number(totals.gift_card_minor), currency)}</strong></div>}
          <div className="invoice-document__grand-total"><span>Total payable</span><strong>{money(Number(totals.total_minor || 0), currency)}</strong></div>
        </div>
        <footer className="invoice-document__footer">
          <strong>Thank you for shopping with Naffeez.</strong>
          <span>This invoice uses the saved order snapshot. Payment status is shown separately and is not proof of transfer receipt.</span>
        </footer>
      </section>

      <InvoicePaperControls basePath={pdfPath.replace(/\/pdf$/, "")} documentLabel="Invoice" defaultFormat="A4" accessToken={accessToken} />
    </div>
  );
}
