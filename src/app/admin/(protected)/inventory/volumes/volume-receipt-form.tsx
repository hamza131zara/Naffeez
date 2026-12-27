"use client";

import { useMemo, useState } from "react";
import { receiveInventoryVolume } from "../actions";

type VariantOption = {
  id: string;
  sku: string | null;
  sizeLabel: string;
  colorName: string;
  quantityOnHand: number;
  quantityReserved: number;
  availableQuantity: number;
};
type ProductOption = {
  id: string;
  title: string;
  slug: string;
  variants: VariantOption[];
};
type CellValue = { quantity: string; unitCost: string };

const STANDARD_SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL", "XXL", "3XL", "XXXL"];

function compareSizes(a: string, b: string) {
  const ai = STANDARD_SIZE_ORDER.indexOf(a.toUpperCase());
  const bi = STANDARD_SIZE_ORDER.indexOf(b.toUpperCase());
  if (ai >= 0 || bi >= 0) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  const an = Number(a);
  const bn = Number(b);
  if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

const formatNumber = (value: number) => value.toLocaleString("en-PK");

export function InventoryVolumeReceiptForm({
  products,
  initialProductId = ""
}: {
  products: ProductOption[];
  initialProductId?: string;
}) {
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(
    initialProductId && products.some((product) => product.id === initialProductId) ? [initialProductId] : []
  );
  const [productToAdd, setProductToAdd] = useState("");
  const [search, setSearch] = useState("");
  const [defaultCosts, setDefaultCosts] = useState<Record<string, string>>({});
  const [cells, setCells] = useState<Record<string, CellValue>>({});

  const selectedProducts = useMemo(
    () => selectedProductIds.map((id) => products.find((product) => product.id === id))
      .filter((product): product is ProductOption => Boolean(product)),
    [products, selectedProductIds]
  );
  const availableProducts = products.filter((product) =>
    !selectedProductIds.includes(product.id)
    && (!search.trim()
      || product.title.toLowerCase().includes(search.trim().toLowerCase())
      || product.slug.toLowerCase().includes(search.trim().toLowerCase()))
  );

  const receiptLines = selectedProducts.flatMap((product) => product.variants.flatMap((variant) => {
    const value = cells[variant.id] || { quantity: "", unitCost: "" };
    const quantity = Number(value.quantity);
    if (!value.quantity.trim() || !Number.isInteger(quantity) || quantity <= 0 || quantity > 1000000) return [];
    const unitCost = value.unitCost.trim() || defaultCosts[product.id] || "";
    return [{ variant, product, quantity, unitCost }];
  }));
  const invalidQuantities = selectedProducts.some((product) => product.variants.some((variant) => {
    const raw = cells[variant.id]?.quantity || "";
    if (!raw.trim()) return false;
    const quantity = Number(raw);
    return !Number.isInteger(quantity) || quantity < 0 || quantity > 1000000;
  }));
  const missingCosts = receiptLines.filter((line) => !line.unitCost.trim());
  const totalUnits = receiptLines.reduce((sum, line) => sum + line.quantity, 0);
  const totalInvestment = receiptLines.reduce((sum, line) => sum + line.quantity * Number(line.unitCost || 0), 0);
  const tooManyLines = receiptLines.length > 100;

  function addProduct() {
    if (!productToAdd || selectedProductIds.includes(productToAdd)) return;
    setSelectedProductIds((current) => [...current, productToAdd]);
    setProductToAdd("");
    setSearch("");
  }

  function removeProduct(productId: string) {
    setSelectedProductIds((current) => current.filter((id) => id !== productId));
    setCells((current) => {
      const ids = new Set(products.find((product) => product.id === productId)?.variants.map((variant) => variant.id) || []);
      return Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id)));
    });
  }

  function updateCell(variantId: string, changes: Partial<CellValue>) {
    setCells((current) => ({
      ...current,
      [variantId]: {
        quantity: current[variantId]?.quantity || "",
        unitCost: current[variantId]?.unitCost || "",
        ...changes
      }
    }));
  }

  if (!products.length) {
    return <div className="empty-state">
      <h3>No active product sizes and colours found</h3>
      <p>Create the product&apos;s colours and individual size variants first. Then return here to receive stock without reopening the product editor.</p>
    </div>;
  }

  return (
    <form action={receiveInventoryVolume} className="admin-form-grid admin-volume-form admin-volume-matrix-form">
      <label className="admin-field"><span>Receipt / batch code</span><input name="volumeCode" required maxLength={64} placeholder="e.g. WINTER-2026-02" /></label>
      <label className="admin-field"><span>Receipt name</span><input name="volumeLabel" required maxLength={120} placeholder="e.g. Winter restock — supplier 1" /></label>
      <label className="admin-field"><span>Supplier (optional)</span><input name="supplierName" maxLength={160} placeholder="Supplier or manufacturer" /></label>
      <label className="admin-field"><span>Received date</span><input name="receivedOn" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
      <label className="admin-field admin-field--wide"><span>Notes (optional)</span><textarea name="notes" rows={2} maxLength={2000} placeholder="Invoice number, delivery condition or supplier reference" /></label>

      <section className="admin-volume-product-picker admin-field--wide">
        <div>
          <p className="eyebrow">ADD PRODUCTS TO THIS RECEIPT</p>
          <h3>Choose products, then fill in the size × colour quantities</h3>
          <p>One receipt can contain several products. Only size/colour cells with a quantity above zero will be received.</p>
        </div>
        <div className="admin-volume-product-picker__controls">
          <label className="admin-field">
            <span>Find a product</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by product name or slug" />
          </label>
          <label className="admin-field">
            <span>Product</span>
            <select value={productToAdd} onChange={(event) => setProductToAdd(event.target.value)}>
              <option value="">Choose a product</option>
              {availableProducts.map((product) => <option key={product.id} value={product.id}>{product.title}</option>)}
            </select>
          </label>
          <button className="button button--secondary" type="button" onClick={addProduct} disabled={!productToAdd}>Add product</button>
        </div>
      </section>

      {selectedProducts.length ? selectedProducts.map((product) => {
        const colors = Array.from(new Set(product.variants.map((variant) => variant.colorName || "Unspecified colour")));
        const sizes = Array.from(new Set(product.variants.map((variant) => variant.sizeLabel || "One Size"))).sort(compareSizes);
        const lines = receiptLines.filter((line) => line.product.id === product.id);
        const productUnits = lines.reduce((sum, line) => sum + line.quantity, 0);

        return (
          <section className="admin-volume-product-card admin-field--wide" key={product.id}>
            <header className="admin-volume-product-card__heading">
              <div><p className="eyebrow">PRODUCT</p><h4>{product.title}</h4><small>/{product.slug} · {product.variants.length} active size/colour combinations</small></div>
              <button className="text-action text-action--danger" type="button" onClick={() => removeProduct(product.id)}>Remove product</button>
            </header>

            <div className="admin-volume-product-card__default-cost">
              <label className="admin-field">
                <span>Default purchase cost per piece (PKR)</span>
                <input type="number" min="0" max="10000000" step="0.01"
                  value={defaultCosts[product.id] || ""}
                  onChange={(event) => setDefaultCosts((current) => ({ ...current, [product.id]: event.target.value }))}
                  placeholder="Enter once for this product" />
              </label>
              <p>Use one cost for most sizes. Enter a different cost in a cell only when that size/colour cost differs.</p>
            </div>

            <div className="admin-volume-matrix-scroll">
              <table className="admin-volume-matrix">
                <thead><tr><th scope="col">Size</th>{colors.map((color) => <th scope="col" key={color}>{color}</th>)}</tr></thead>
                <tbody>
                  {sizes.map((size) => (
                    <tr key={size}>
                      <th scope="row">{size}</th>
                      {colors.map((color) => {
                        const variant = product.variants.find((item) =>
                          (item.colorName || "Unspecified colour") === color
                          && (item.sizeLabel || "One Size") === size
                        );
                        if (!variant) return <td key={color}><span className="admin-volume-matrix__not-listed">Not listed</span></td>;
                        const value = cells[variant.id] || { quantity: "", unitCost: "" };
                        const receiving = Number(value.quantity) > 0 && Number.isInteger(Number(value.quantity));
                        const cost = value.unitCost.trim() || defaultCosts[product.id] || "";

                        return (
                          <td key={color}>
                            <div className="admin-volume-matrix__cell">
                              <span className="admin-volume-matrix__current-stock">
                                Now: {formatNumber(variant.quantityOnHand)} · Available: {formatNumber(variant.availableQuantity)}
                              </span>
                              <label><span>Add pieces</span><input type="number" min="0" max="1000000" step="1" inputMode="numeric"
                                value={value.quantity}
                                onChange={(event) => updateCell(variant.id, { quantity: event.target.value })}
                                placeholder="0"
                                aria-label={product.title + " " + size + " " + color + " quantity received"} /></label>
                              <label><span>Unit cost (PKR)</span><input type="number" min="0" max="10000000" step="0.01" inputMode="decimal"
                                value={value.unitCost}
                                onChange={(event) => updateCell(variant.id, { unitCost: event.target.value })}
                                placeholder={defaultCosts[product.id] ? "Use default" : "Required for received pieces"}
                                aria-label={product.title + " " + size + " " + color + " unit purchase cost"} /></label>
                              {receiving && <span className="admin-volume-matrix__line-total">
                                {formatNumber(Number(value.quantity))} pieces · {cost ? "Cost set" : "Enter unit cost"}
                              </span>}
                            </div>
                            <input type="hidden" name="variantId" value={receiving ? variant.id : ""} disabled={!receiving} />
                            <input type="hidden" name="quantity" value={receiving ? value.quantity : ""} disabled={!receiving} />
                            <input type="hidden" name="unitCost" value={receiving ? cost : ""} disabled={!receiving} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="admin-volume-product-card__footer">
              <span>{lines.length} size/colour lines · {formatNumber(productUnits)} pieces</span>
              <span>Existing stock is reference only. Quantities entered are additional received pieces.</span>
            </footer>
          </section>
        );
      }) : <div className="empty-state admin-field--wide"><h3>No products added to this receipt yet</h3><p>Choose a product above. Its active sizes and colours will appear as a simple matrix.</p></div>}

      <section className="admin-volume-receipt-summary admin-field--wide">
        <div><span>Receipt lines</span><strong>{receiptLines.length}</strong></div>
        <div><span>Additional pieces</span><strong>{formatNumber(totalUnits)}</strong></div>
        <div><span>Estimated purchase investment</span><strong>Rs {totalInvestment.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
      </section>
      {invalidQuantities && <p className="auth-message auth-message--error admin-field--wide" role="alert">Quantities must be whole numbers between 0 and 1,000,000.</p>}
      {missingCosts.length > 0 && <p className="auth-message auth-message--error admin-field--wide" role="alert">Enter a purchase cost for each received size/colour line, or set a default cost for its product.</p>}
      {tooManyLines && <p className="auth-message auth-message--error admin-field--wide" role="alert">A single receipt can contain up to 100 size/colour lines. Split larger deliveries into two receipts.</p>}
      {receiptLines.length === 0 && <p className="admin-field-help admin-field--wide">Enter a positive quantity in at least one size/colour cell to enable receiving.</p>}
      <p className="admin-field-help admin-field--wide">The receipt adds quantities to existing stock and creates purchase-cost batches for FIFO profit reporting. It never replaces stock. Production and Staging remain separate.</p>
      <button className="button button--primary admin-volume-matrix-submit" type="submit" disabled={!receiptLines.length || missingCosts.length > 0 || invalidQuantities || tooManyLines}>
        Receive {formatNumber(totalUnits)} pieces into inventory
      </button>
    </form>
  );
}
