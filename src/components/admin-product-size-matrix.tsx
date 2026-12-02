"use client";

import { useState } from "react";
import { isSingleVariantSizeLabel } from "@/lib/cart/cart-helpers.mjs";
import { createProductSizeMatrix } from "@/app/admin/(protected)/products/actions";

type LegacyVariantOption = {
  id: string;
  sizeLabel: string;
  colorName: string | null;
  colorCode: string | null;
  quantityOnHand: number;
  quantityReserved: number;
  availableQuantity: number;
};

type SizeRow = {
  sizeLabel: string;
  enabled: boolean;
  quantity: string;
};

const STANDARD_SIZES = ["S", "M", "L", "XL"];

export function AdminProductSizeMatrix({
  productId,
  sourceVariants,
  defaultColorName = "",
  defaultColorCode = "",
  canManageInventory = false
}: {
  productId: string;
  sourceVariants: LegacyVariantOption[];
  defaultColorName?: string;
  defaultColorCode?: string;
  canManageInventory?: boolean;
}) {
  const [colorName, setColorName] = useState(defaultColorName);
  const [colorCode, setColorCode] = useState(defaultColorCode);
  const [skuPrefix, setSkuPrefix] = useState("NFZ");
  const [priceOverride, setPriceOverride] = useState("");
  const [sourceVariantId, setSourceVariantId] = useState("");
  const [rows, setRows] = useState<SizeRow[]>(
    STANDARD_SIZES.map((sizeLabel) => ({ sizeLabel, enabled: false, quantity: "0" }))
  );
  const [customSize, setCustomSize] = useState("");

  const selectedRows = rows.filter((row) => row.enabled);
  const totalQuantity = selectedRows.reduce((total, row) => total + (Number(row.quantity) || 0), 0);
  const sourceVariant = sourceVariants.find((variant) => variant.id === sourceVariantId) ?? null;
  const sourceTotalMatches = !sourceVariant || totalQuantity === sourceVariant.availableQuantity;
  const canSubmit = selectedRows.length > 0 && sourceTotalMatches &&
    selectedRows.every((row) => isSingleVariantSizeLabel(row.sizeLabel) &&
      Number.isInteger(Number(row.quantity)) && Number(row.quantity) >= 0 && Number(row.quantity) <= 1000000);

  function updateRow(sizeLabel: string, changes: Partial<SizeRow>) {
    setRows((current) => current.map((row) => row.sizeLabel === sizeLabel ? { ...row, ...changes } : row));
  }

  function addCustomSize() {
    const value = customSize.trim();
    if (!isSingleVariantSizeLabel(value) || rows.some((row) => row.sizeLabel.toLowerCase() === value.toLowerCase())) return;
    setRows((current) => [...current, { sizeLabel: value, enabled: false, quantity: "0" }]);
    setCustomSize("");
  }

  function selectSource(value: string) {
    setSourceVariantId(value);
    const selected = sourceVariants.find((variant) => variant.id === value);
    if (selected) {
      setColorName(selected.colorName ?? "");
      setColorCode(selected.colorCode ?? "");
    }
  }

  return (
    <section className="admin-size-matrix">
      <div className="admin-size-matrix__heading">
        <div>
          <p className="eyebrow">SIZE & STOCK MATRIX</p>
          <h3>Set available sizes and quantities</h3>
          <p>Choose the sizes customers can select for this colour. Each checked size becomes its own variant with independent stock.</p>
        </div>
      </div>

      {canManageInventory && sourceVariants.length > 0 && (
        <label className="admin-field">
          <span>Existing combined-size stock (optional)</span>
          <select value={sourceVariantId} onChange={(event) => selectSource(event.target.value)}>
            <option value="">Add new stock / create new sizes</option>
            {sourceVariants.map((variant) => (
              <option value={variant.id} key={variant.id}>
                Reassign {variant.availableQuantity} units · {variant.sizeLabel} · {variant.colorName || "No colour"}
              </option>
            ))}
          </select>
          <small>Choose a legacy variant only when you are splitting its existing stock across individual sizes.</small>
        </label>
      )}

      <form action={createProductSizeMatrix} className="admin-size-matrix__form">
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="sourceVariantId" value={sourceVariantId} />
        <input
          type="hidden"
          name="sizes_json"
          value={JSON.stringify(selectedRows.map((row) => ({
            size_label: row.sizeLabel,
            quantity: Number(row.quantity)
          })))}
        />

        {sourceVariant && (
          <div className="admin-size-matrix__transfer" role="status">
            <strong>Reassign existing stock</strong>
            <span>{sourceVariant.sizeLabel} currently has {sourceVariant.availableQuantity} available units.</span>
            <span>Set the quantities below to total exactly {sourceVariant.availableQuantity}. The old combined-size variant will be deactivated and its stock will be moved, not duplicated.</span>
          </div>
        )}

        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Colour name</span>
            <input
              name="colorName"
              value={colorName}
              onChange={(event) => setColorName(event.target.value)}
              maxLength={80}
              required
              readOnly={Boolean(sourceVariant)}
              placeholder="e.g. Royal Blue"
            />
          </label>
          <label className="admin-field">
            <span>Colour code (optional)</span>
            <input
              name="colorCode"
              value={colorCode}
              onChange={(event) => setColorCode(event.target.value)}
              maxLength={16}
              readOnly={Boolean(sourceVariant)}
              placeholder="#1F4E99"
            />
          </label>
          <label className="admin-field">
            <span>SKU prefix</span>
            <input name="skuPrefix" value={skuPrefix} onChange={(event) => setSkuPrefix(event.target.value)} maxLength={20} />
          </label>
          <label className="admin-field">
            <span>Price override (PKR, optional)</span>
            <input
              name="priceOverride"
              type="number"
              min="0"
              max="10000000"
              step="0.01"
              value={priceOverride}
              onChange={(event) => setPriceOverride(event.target.value)}
            />
          </label>
        </div>

        <div className="admin-size-matrix__table" role="group" aria-label="Select sizes and opening quantities">
          <div className="admin-size-matrix__table-heading">
            <span>Include size</span>
            <span>Size</span>
            <span>Quantity</span>
            <span>Customer view</span>
          </div>
          {rows.map((row) => (
            <div className="admin-size-matrix__row" key={row.sizeLabel}>
              <label className="admin-size-matrix__check">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  onChange={(event) => updateRow(row.sizeLabel, { enabled: event.target.checked })}
                  aria-label={"Include size " + row.sizeLabel}
                />
              </label>
              <strong>{row.sizeLabel}</strong>
              <input
                type="number"
                min="0"
                max="1000000"
                step="1"
                value={row.quantity}
                disabled={!row.enabled || !canManageInventory}
                onChange={(event) => updateRow(row.sizeLabel, { quantity: event.target.value })}
                aria-label={"Quantity for size " + row.sizeLabel}
              />
              <span className={row.enabled && Number(row.quantity) > 0 ? "is-in-stock" : "is-sold-out"}>
                {row.enabled ? Number(row.quantity) > 0 ? "In stock" : "Sold out" : "Not listed"}
              </span>
            </div>
          ))}
        </div>

        <div className="admin-size-matrix__custom-size">
          <label className="admin-field">
            <span>Add another size (optional)</span>
            <input
              value={customSize}
              onChange={(event) => setCustomSize(event.target.value)}
              maxLength={40}
              placeholder="e.g. 30, 32, 34 or One Size"
            />
          </label>
          <button className="button button--secondary" type="button" onClick={addCustomSize} disabled={!customSize.trim()}>
            Add size
          </button>
        </div>

        <div className="admin-size-matrix__summary">
          <span>{selectedRows.length} size{selectedRows.length === 1 ? "" : "s"} selected</span>
          <strong>{totalQuantity.toLocaleString("en-PK")} total units</strong>
        </div>

        {!canManageInventory
          ? <p className="admin-field-help">You can select customer-visible sizes. An inventory manager must enter stock quantities or reassign existing inventory.</p>
          : !sourceVariant && <p className="admin-field-help">A checked size with quantity 0 is created as Sold out. Unchecked sizes are not added. Positive quantities are recorded as new opening stock.</p>}
        {sourceVariant && !sourceTotalMatches && (
          <p className="auth-message auth-message--error" role="alert">
            The selected size quantities must total exactly {sourceVariant.availableQuantity}. Current total: {totalQuantity}.
          </p>
        )}

        <button className="button button--primary" type="submit" disabled={!canSubmit}>
          {sourceVariant ? "Reassign stock into size variants" : "Create selected sizes"}
        </button>
      </form>
    </section>
  );
}
