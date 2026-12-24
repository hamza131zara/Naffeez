import type { InvoiceSnapshot } from "@/lib/invoices/access";

export const STAGING_INVOICE_PREVIEW: InvoiceSnapshot & { preview_only: true } = {
  schema_version: 1,
  invoice_number: "NAF-STG-2026-000001",
  issued_at: "2026-12-15T00:00:00.000Z",
  environment: "staging",
  currency: "PKR",
  preview_only: true,
  seller: {
    name: "Naffeez",
    legal_name: null,
    support_email: "support@example.invalid",
    support_phone: null,
    whatsapp_number: null,
    address: null,
    business_registration_number: null,
    tax_registration_number: null
  },
  buyer: {
    name: "Example recipient",
    email: "recipient@example.invalid",
    phone: "0000000000",
    address_line1: "Example delivery address — not for shipping",
    address_line2: null,
    city: "Example city",
    province: "Example province",
    postal_code: "00000",
    country: "Pakistan"
  },
  order: {
    id: "00000000-0000-4000-8000-000000000001",
    order_number: "NF-STG-PREVIEW",
    created_at: "2026-12-15T00:00:00.000Z",
    source: "preview"
  },
  items: [
    {
      line_number: 1,
      title: "Sample menswear item — illustrative only",
      sku: "PREVIEW-SKU",
      size: "M",
      color: "Black",
      quantity: 1,
      unit_price_minor: 455000,
      line_total_minor: 455000
    },
    {
      line_number: 2,
      title: "Sample trousers — illustrative only",
      sku: "PREVIEW-TROUSER",
      size: "L",
      color: "Sand",
      quantity: 1,
      unit_price_minor: 599000,
      line_total_minor: 599000
    }
  ],
  totals: {
    subtotal_minor: 1054000,
    shipping_minor: 0,
    discount_minor: 0,
    gift_card_minor: 0,
    total_minor: 1054000
  },
  payment: {
    method_code: "preview",
    display_name: "Sample payment",
    initial_status: "preview_only"
  },
  seller_details_complete: false
};
