"use client";

import Link from "next/link";
import { useState } from "react";
import { isSingleVariantSizeLabel } from "@/lib/cart/cart-helpers.mjs";
import { createProductSizeMatrix } from "@/app/admin/(protected)/products/actions";

type VariantOption = {
  id: string;
  sku: string | null;
  sizeLabel: string;
  colorName: string | null;
  colorCode: string | null;
  quantityOnHand: number;
  quantityReserved: number;
  availableQuantity: number;
  isActive: boolean;
};

type SizeRow = {
  sizeLabel: string;
  enabled: boolean;
  quantity: string;
};

type ColorDraft = {
  key: string;
  colorName: string;
  colorCode: string;
  skuPrefix: string;
  priceOverride: string;
  sourceVariantId: string;
  rows: SizeRow[];
  customSize: string;
};

const STANDARD_SIZES = ["S", "M", "L", "XL"];

function newColorDraft(key: string): ColorDraft {
  return {
    key,
    colorName: "",
    colorCode: "",
    skuPrefix: "NFZ",
    priceOverride: "",
    sourceVariantId: "",
    rows: STANDARD_SIZES.map((sizeLabel) => ({ sizeLabel, enabled: false, quantity: "0" })),
    customSize: ""
  };
}

export function AdminProductSizeMatrix({
  productId,
  existingVariants,
  sourceVariants,
  canManageInventory = false
}: {
  productId: string;
  existingVariants: VariantOption[];
  sourceVariants: VariantOption[];
  canManageInventory?: boolean;
}) {
  const [colors, setColors] = useState<ColorDraft[]>([newColorDraft("colour-1")]);

  function updateColor(key: string, changes: Partial<ColorDraft>) {
    setColors((current) => current.map((item) => item.key === key ? { ...item, ...changes } : item));
  }

  function updateRow(key: string, sizeLabel: string, changes: Partial<SizeRow>) {
    setColors((current) => current.map((color) => color.key !== key ? color : {
      ...color,
      rows: color.rows.map((row) => row.sizeLabel === sizeLabel ? { ...row, ...changes } : row)
    }));
  }

  function addCustomSize(key: string) {
    const color = colors.find((item) => item.key === key);
    const value = color?.customSize.trim() || "";
    if (!isSingleVariantSizeLabel(value) || color?.rows.some((row) => row.sizeLabel.toLowerCase() === value.toLowerCase())) return;
    setColors((current) => current.map((item) => item.key !== key ? item : {
      ...item,
      rows: [...item.rows, { sizeLabel: value, enabled: false, quantity: "0" }],
      customSize: ""
    }));
  }

  function selectSource(key: string, value: string) {
    const source = sourceVariants.find((item) => item.id === value);
    updateColor(key, {
      sourceVariantId: value,
      colorName: source?.colorName || colors.find((item) => item.key === key)?.colorName || "",
      colorCode: source?.colorCode || colors.find((item) => item.key === key)?.colorCode || ""
    });
  }

  return (
    <section className="admin-size-matrix">
      <div className="admin-size-matrix__heading">
        <div>
          <p className="eyebrow">COLOUR & SIZE INVENTORY</p>
          <h3>Build the product colour by colour</h3>
          <p><strong>First setup:</strong> Enter one colour at a time. Tick only the sizes you sell, enter the real opening quantity for each size, then save that colour. Repeat for the next colour. A checked size with quantity 0 will be shown as sold out.</p>
          <p className="admin-field-help"><strong>Later restocking:</strong> do not create the same size again. Open <Link href={"/admin/inventory/volumes?productId=" + productId}>Receive stock</Link> to add new pieces with their purchase cost. Use Stock overview only for physical-count corrections or write-offs.</p>
        </div>
      </div>

      {existingVariants.length > 0 && (
        <div className="admin-size-matrix__existing">
          <div className="admin-panel-heading">
            <div><p className="eyebrow">SAVED VARIANTS</p><h4>Current colour stock</h4>
              <p>Sizes already listed here cannot be created again. Use Receive stock to add pieces; use Stock overview only for physical-count corrections or write-offs.</p></div>
            <Link href={"/admin/inventory/volumes?productId=" + productId} className="text-action">Receive stock ↗</Link>
          </div>
          {Array.from(new Set(existingVariants.map((item) => item.colorName || "Unspecified colour"))).map((colorName) => {
            const items = existingVariants.filter((item) => (item.colorName || "Unspecified colour") === colorName);
            const valid = items.filter((item) => isSingleVariantSizeLabel(item.sizeLabel));
            const total = valid.reduce((sum, item) => sum + item.availableQuantity, 0);
            return <div className="admin-size-matrix__existing-colour" key={colorName}>
              <div><strong>{colorName}</strong><span>{valid.length} sizes · {total.toLocaleString("en-PK")} available</span></div>
              <div className="admin-size-matrix__existing-sizes">
                {items.map((item) => <span key={item.id} className={"admin-size-matrix__existing-size" + (!item.isActive ? " is-disabled" : "")}>
                  {item.sizeLabel} · {item.availableQuantity} available
                </span>)}
              </div>
            </div>;
          })}
        </div>
      )}

      {colors.map((color, colorIndex) => {
        const source = sourceVariants.find((item) => item.id === color.sourceVariantId) || null;
        const matchingExisting = existingVariants.filter((item) =>
          color.colorName.trim() && (item.colorName || "").trim().toLowerCase() === color.colorName.trim().toLowerCase()
          && isSingleVariantSizeLabel(item.sizeLabel)
        );
        const selectedRows = color.rows.filter((row) => row.enabled && !matchingExisting.some((item) => item.sizeLabel.toLowerCase() === row.sizeLabel.toLowerCase()));
        const totalQuantity = selectedRows.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
        const sourceTotalMatches = !source || totalQuantity === source.availableQuantity;
        const canSubmit = Boolean(color.colorName.trim()) && selectedRows.length > 0 && sourceTotalMatches
          && selectedRows.every((row) => isSingleVariantSizeLabel(row.sizeLabel)
            && Number.isInteger(Number(row.quantity))
            && Number(row.quantity) >= 0
            && Number(row.quantity) <= 1000000);

        return <article className="admin-size-matrix__colour-card" key={color.key}>
          <div className="admin-size-matrix__colour-heading">
            <div><p className="eyebrow">COLOUR {String(colorIndex + 1).padStart(2, "0")}</p>
              <h4>{color.colorName.trim() || "New colour"}</h4></div>
            <span>{totalQuantity.toLocaleString("en-PK")} new units</span>
          </div>

          {canManageInventory && sourceVariants.length > 0 && (
            <label className="admin-field">
              <span>Reassign existing combined-size stock (optional)</span>
              <select value={color.sourceVariantId} onChange={(event) => selectSource(color.key, event.target.value)}>
                <option value="">Create new size stock for this colour</option>
                {sourceVariants.map((variant) => (
                  <option value={variant.id} key={variant.id}>
                    {variant.availableQuantity} units · {variant.sizeLabel} · {variant.colorName || "No colour"}
                  </option>
                ))}
              </select>
              <small>Use only when splitting one existing combined-size record. The entered quantities must equal its available stock.</small>
            </label>
          )}

          <form action={createProductSizeMatrix} className="admin-size-matrix__form">
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="sourceVariantId" value={color.sourceVariantId} />
            <input type="hidden" name="sizes_json" value={JSON.stringify(selectedRows.map((row) => ({
              size_label: row.sizeLabel,
              quantity: Number(row.quantity)
            })))} />

            {source && <div className="admin-size-matrix__transfer" role="status">
              <strong>Reassign existing stock</strong>
              <span>{source.sizeLabel} · {source.colorName} · {source.availableQuantity} available units.</span>
              <span>The size quantities below must total exactly {source.availableQuantity}. Existing stock is moved, not duplicated.</span>
            </div>}

            <div className="admin-form-grid">
              <label className="admin-field">
                <span>Colour name</span>
                <input name="colorName" value={color.colorName} onChange={(event) => updateColor(color.key, { colorName: event.target.value })}
                  maxLength={80} required readOnly={Boolean(source)} placeholder="e.g. Black, White or Brown" />
              </label>
              <label className="admin-field">
                <span>Colour code (optional)</span>
                <input name="colorCode" value={color.colorCode} onChange={(event) => updateColor(color.key, { colorCode: event.target.value })}
                  maxLength={16} readOnly={Boolean(source)} placeholder="#111111" />
              </label>
              <label className="admin-field">
                <span>SKU prefix</span>
                <input name="skuPrefix" value={color.skuPrefix} onChange={(event) => updateColor(color.key, { skuPrefix: event.target.value })} maxLength={20} />
              </label>
              <label className="admin-field">
                <span>Price override (PKR, optional)</span>
                <input name="priceOverride" type="number" min="0" max="10000000" step="0.01"
                  value={color.priceOverride} onChange={(event) => updateColor(color.key, { priceOverride: event.target.value })} />
              </label>
            </div>

            <div className="admin-size-matrix__table" role="group" aria-label={"Sizes and stock for " + (color.colorName || "new colour")}>
              <div className="admin-size-matrix__table-heading">
                <span>Include</span><span>Size</span><span>Opening quantity</span><span>Customer status</span>
              </div>
              {color.rows.map((row) => {
                const existing = matchingExisting.find((item) => item.sizeLabel.toLowerCase() === row.sizeLabel.toLowerCase());
                return <div className="admin-size-matrix__row" key={row.sizeLabel}>
                  <label className="admin-size-matrix__check">
                    <input type="checkbox" checked={Boolean(existing) || row.enabled} disabled={Boolean(existing)}
                      onChange={(event) => updateRow(color.key, row.sizeLabel, { enabled: event.target.checked })}
                      aria-label={"Include size " + row.sizeLabel} />
                  </label>
                  <strong>{row.sizeLabel}</strong>
                  <input type="number" min="0" max="1000000" step="1"
                    value={existing ? String(existing.quantityOnHand) : row.quantity}
                    disabled={Boolean(existing) || !row.enabled || !canManageInventory}
                    onChange={(event) => updateRow(color.key, row.sizeLabel, { quantity: event.target.value })}
                    aria-label={"Quantity for " + color.colorName + " size " + row.sizeLabel} />
                  <span className={existing ? "is-existing" : row.enabled && Number(row.quantity) > 0 ? "is-in-stock" : "is-sold-out"}>
                    {existing ? "Already exists · " + existing.availableQuantity + " available"
                      : row.enabled ? Number(row.quantity) > 0 ? "In stock" : "Sold out" : "Not listed"}
                  </span>
                </div>;
              })}
            </div>

            <div className="admin-size-matrix__custom-size">
              <label className="admin-field">
                <span>Add another size</span>
                <input value={color.customSize} onChange={(event) => updateColor(color.key, { customSize: event.target.value })}
                  maxLength={40} placeholder="e.g. 30, 32, 34 or One Size" />
              </label>
              <button className="button button--secondary" type="button" onClick={() => addCustomSize(color.key)} disabled={!color.customSize.trim()}>
                Add size
              </button>
            </div>

            <div className="admin-size-matrix__summary">
              <span>{selectedRows.length} new sizes · {matchingExisting.length} already saved</span>
              <strong>{totalQuantity.toLocaleString("en-PK")} total new units</strong>
            </div>

            {!canManageInventory
              ? <p className="admin-field-help">You can choose customer-visible sizes. An inventory manager must enter quantities.</p>
              : !source && <p className="admin-field-help">Checked sizes with quantity 0 are created as Sold out. Unchecked sizes are not listed. Enter stock only for this colour.</p>}
            {source && !sourceTotalMatches && <p className="auth-message auth-message--error" role="alert">
              Quantities must total exactly {source.availableQuantity}. Current total: {totalQuantity}.
            </p>}
            <button className="button button--primary" type="submit" disabled={!canSubmit}>
              {source ? "Reassign stock into sizes" : "Save " + (color.colorName || "colour") + " sizes"}
            </button>
          </form>
        </article>;
      })}

    </section>
  );
}
