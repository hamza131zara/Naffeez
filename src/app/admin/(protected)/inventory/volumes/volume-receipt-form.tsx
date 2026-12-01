"use client";

import { useState } from "react";
import { receiveInventoryVolume } from "../actions";

type VariantOption = { id: string; label: string };

export function InventoryVolumeReceiptForm({ variants }: { variants: VariantOption[] }) {
  const [rows, setRows] = useState([0]);
  const addRow = () => setRows((current) => [...current, Math.max(0, ...current) + 1]);
  const removeRow = (id: number) => setRows((current) => current.length > 1 ? current.filter((row) => row !== id) : current);

  if (!variants.length) return <div className="empty-state">
    <h3>No active product variants</h3>
    <p>Create a product and at least one active size/colour variant before receiving a purchase volume.</p>
  </div>;

  return <form action={receiveInventoryVolume} className="admin-form-grid admin-volume-form">
    <label className="admin-field"><span>Volume code</span><input name="volumeCode" required maxLength={64} placeholder="e.g. WINTER-2026-01" /></label>
    <label className="admin-field"><span>Volume name</span><input name="volumeLabel" required maxLength={120} placeholder="e.g. Winter collection first purchase" /></label>
    <label className="admin-field"><span>Supplier (optional)</span><input name="supplierName" maxLength={160} placeholder="Supplier or manufacturer" /></label>
    <label className="admin-field"><span>Received date</span><input name="receivedOn" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
    <label className="admin-field admin-field--wide"><span>Notes (optional)</span><textarea name="notes" rows={2} maxLength={2000} /></label>
    <div className="admin-volume-lines">
      <div className="admin-volume-lines__heading">
        <div><h3>Products received</h3><p>Add each size/colour SKU in this purchase batch.</p></div>
        <button className="button button--secondary" type="button" onClick={addRow}>Add product line</button>
      </div>
      {rows.map((row, index) => <div className="admin-volume-line" key={row}>
        <label className="admin-field">
          <span>Product variant {index + 1}</span>
          <select name="variantId" required defaultValue="">
            <option value="" disabled>Select a SKU</option>
            {variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.label}</option>)}
          </select>
        </label>
        <label className="admin-field"><span>Quantity received</span><input name="quantity" type="number" min="1" max="1000000" step="1" required defaultValue="1" /></label>
        <label className="admin-field"><span>Purchase cost per unit (PKR)</span><input name="unitCost" type="number" min="0" max="10000000" step="0.01" required placeholder="Actual unit cost" /></label>
        <button className="text-action text-action--danger" type="button" onClick={() => removeRow(row)} disabled={rows.length === 1}>Remove line</button>
      </div>)}
    </div>
    <p className="admin-field-help admin-field--wide">The system calculates total purchase investment and tracks cost by FIFO batch. Enter actual acquisition cost—not the retail selling price. Combine duplicate variants into one line.</p>
    <button className="button button--primary" type="submit">Receive purchase volume</button>
  </form>;
}
