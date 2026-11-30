"use client";

import { createManualOrder } from "@/app/admin/(protected)/orders/actions";
import { useMemo, useState } from "react";

type ProductOption = {
  id: string;
  title: string;
  slug: string;
  basePriceMinor: number;
  variants: Array<{
    id: string;
    sku: string | null;
    sizeLabel: string | null;
    colorName: string | null;
    priceOverrideMinor: number | null;
  }>;
};

type Line = {
  key: number;
  productId: string;
  variantId: string;
  quantity: number;
  customTitle: string;
  customSku: string;
  customSize: string;
  customColor: string;
  customPrice: string;
};

const EMPTY_LINE = (key: number): Line => ({
  key, productId: "", variantId: "", quantity: 1,
  customTitle: "", customSku: "", customSize: "", customColor: "", customPrice: ""
});

function formatPkr(minor: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency", currency: "PKR", maximumFractionDigits: 0
  }).format(minor / 100);
}

export function ManualOrderForm({ products, idempotencyKey }: { products: ProductOption[]; idempotencyKey: string }) {
  const [lines, setLines] = useState<Line[]>([EMPTY_LINE(1)]);
  const [nextKey, setNextKey] = useState(2);

  const payload = useMemo(() => lines.map((line) => ({
    productId: line.productId,
    variantId: line.variantId,
    quantity: line.quantity,
    customTitle: line.customTitle,
    customSku: line.customSku,
    customSize: line.customSize,
    customColor: line.customColor,
    customPrice: line.customPrice
  })), [lines]);

  function patchLine(key: number, patch: Partial<Line>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }

  function addLine() {
    if (lines.length >= 50) return;
    setLines((current) => [...current, EMPTY_LINE(nextKey)]);
    setNextKey((value) => value + 1);
  }

  function removeLine(key: number) {
    setLines((current) => current.length <= 1 ? current : current.filter((line) => line.key !== key));
  }

  return (
    <form action={createManualOrder} className="admin-form-grid">
      <p className="form-note admin-field--wide">
        This order is recorded as an existing/manual order. Product and variant prices are recalculated on the server. No stock is automatically reserved or deducted in Phase 4.2C.
      </p>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <label className="admin-field">
        <span>Order source</span>
        <select name="source" defaultValue="whatsapp" required>
          <option value="whatsapp">WhatsApp</option>
          <option value="phone">Phone call</option>
          <option value="social">Social media</option>
          <option value="in_person">In person</option>
          <option value="other">Other</option>
        </select>
      </label>
      <div className="admin-form-grid__spacer" />

      <h2 className="admin-form-heading admin-field--wide">Customer and delivery details</h2>
      <label className="admin-field"><span>Customer name</span><input name="full_name" required minLength={2} maxLength={120} /></label>
      <label className="admin-field"><span>Mobile / WhatsApp</span><input name="phone" required minLength={7} maxLength={24} placeholder="+92…" /></label>
      <label className="admin-field"><span>Email (optional)</span><input name="email" type="email" maxLength={254} /></label>
      <label className="admin-field"><span>City / area</span><input name="city" required minLength={2} maxLength={100} /></label>
      <label className="admin-field admin-field--wide"><span>Delivery address</span><input name="address_line1" required minLength={5} maxLength={240} /></label>
      <label className="admin-field"><span>Address line 2 (optional)</span><input name="address_line2" maxLength={240} /></label>
      <label className="admin-field"><span>Province (optional)</span><input name="province" maxLength={100} /></label>
      <label className="admin-field"><span>Postal code (optional)</span><input name="postal_code" maxLength={24} /></label>
      <label className="admin-field admin-field--wide"><span>Delivery instructions (optional)</span><input name="delivery_instructions" maxLength={500} /></label>

      <h2 className="admin-form-heading admin-field--wide">Order items</h2>
      {lines.map((line, index) => {
        const product = products.find((entry) => entry.id === line.productId);
        const variants = product?.variants || [];
        const variant = variants.find((entry) => entry.id === line.variantId);
        const serverPrice = variant?.priceOverrideMinor ?? product?.basePriceMinor ?? 0;
        return (
          <section className="admin-order-line" key={line.key}>
            <div className="admin-order-line__heading">
              <strong>Item {index + 1}</strong>
              {lines.length > 1 && <button className="text-action text-action--danger" type="button" onClick={() => removeLine(line.key)}>Remove</button>}
            </div>
            <label className="admin-field">
              <span>Catalog product (or custom item)</span>
              <select value={line.productId} onChange={(event) => patchLine(line.key, { productId: event.target.value, variantId: "" })}>
                <option value="">Custom / manually entered item</option>
                {products.map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
              </select>
            </label>
            {product ? (
              <>
                {variants.length > 0 && <label className="admin-field">
                  <span>Size / colour / SKU</span>
                  <select value={line.variantId} required onChange={(event) => patchLine(line.key, { variantId: event.target.value })}>
                    <option value="">Select an active variant</option>
                    {variants.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {[entry.sizeLabel, entry.colorName, entry.sku].filter(Boolean).join(" · ") || "Variant"}{entry.priceOverrideMinor !== null ? " · variant price" : ""}
                      </option>
                    ))}
                  </select>
                </label>}
                <div className="admin-order-line__price">
                  <strong>Server price:</strong> {variant || variants.length === 0 ? formatPkr(serverPrice) : "Select a variant"}
                </div>
              </>
            ) : (
              <div className="admin-form-grid">
                <label className="admin-field"><span>Custom item title</span><input value={line.customTitle} maxLength={180} required onChange={(event) => patchLine(line.key, { customTitle: event.target.value })} /></label>
                <label className="admin-field"><span>Custom unit price (PKR)</span><input value={line.customPrice} type="number" min="0" step="0.01" required onChange={(event) => patchLine(line.key, { customPrice: event.target.value })} /></label>
                <label className="admin-field"><span>SKU (optional)</span><input value={line.customSku} maxLength={80} onChange={(event) => patchLine(line.key, { customSku: event.target.value })} /></label>
                <label className="admin-field"><span>Size (optional)</span><input value={line.customSize} maxLength={40} onChange={(event) => patchLine(line.key, { customSize: event.target.value })} /></label>
                <label className="admin-field"><span>Colour (optional)</span><input value={line.customColor} maxLength={80} onChange={(event) => patchLine(line.key, { customColor: event.target.value })} /></label>
              </div>
            )}
            <label className="admin-field admin-order-line__quantity">
              <span>Quantity</span>
              <input type="number" min="1" max="1000" step="1" required value={line.quantity} onChange={(event) => patchLine(line.key, { quantity: Number(event.target.value) || 1 })} />
            </label>
          </section>
        );
      })}
      <button className="button button--secondary" type="button" onClick={addLine} disabled={lines.length >= 50}>Add another item</button>
      <label className="admin-field"><span>Shipping amount (PKR)</span><input name="shipping" type="number" min="0" max="10000000" step="0.01" defaultValue="0" required /></label>
      <label className="admin-field admin-field--wide"><span>Customer note (optional)</span><textarea name="customerNote" rows={2} maxLength={2000} /></label>
      <label className="admin-field admin-field--wide"><span>Internal staff note (optional)</span><textarea name="internalNote" rows={2} maxLength={4000} /></label>
      <input type="hidden" name="items_json" value={JSON.stringify(payload)} />
      <p className="form-note admin-field--wide">The server uses current catalogue prices for selected Naffeez products and variants. Custom lines are recorded with the unit price entered by the authorized staff member. The customer and address details are saved as order-time snapshots.</p>
      <button className="button button--primary admin-field--wide" type="submit">Create manual order</button>
    </form>
  );
}
