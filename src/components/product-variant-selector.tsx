"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { getStockAvailabilityLabel, getVariantOptionStockLabel } from "@/lib/catalog/availability.mjs";
import { AddToBagButton } from "./add-to-bag-button";

export function ProductVariantSelector({ product }: { product: Product }) {
  const activeVariants = product.variants.filter((variant) => variant.isActive);
  const colors = [...new Set(activeVariants.map((variant) => variant.colorName).filter((value): value is string => Boolean(value)))];
  const [color, setColor] = useState(colors[0] ?? "");
  const [size, setSize] = useState("");

  const colorVariants = useMemo(() => activeVariants.filter((variant) =>
    !colors.length || variant.colorName === color
  ), [activeVariants, colors.length, color]);
  const sizes = [...new Set(colorVariants.map((variant) => variant.sizeLabel).filter((value): value is string => Boolean(value)))];
  const matching = size ? colorVariants.filter((variant) => variant.sizeLabel === size) : colorVariants;
  const selected = size ? matching[0] ?? null : (sizes.length ? null : colorVariants[0] ?? null);
  const allMatchingSoldOut = colorVariants.length > 0 &&
    colorVariants.every((variant) => variant.availableQuantity === 0);
  const ready = Boolean(selected && selected.isActive && selected.availableQuantity > 0);
  const colorAvailableQuantity = colorVariants.reduce((sum, variant) => sum + variant.availableQuantity, 0);

  return (
    <>
      {colors.length > 0 && (
        <div className="variant-group">
          <span className="variant-group__title">Colour · {color}</span>
          <div className="variant-options">
            {colors.map((value) => {
              const variantsForColor = activeVariants.filter((variant) => variant.colorName === value);
              const soldOut = variantsForColor.length > 0 && variantsForColor.every((variant) => variant.availableQuantity === 0);
              return (
                <button
                  className="variant-option"
                  type="button"
                  key={value}
                  title={value + (soldOut ? " · Out of stock" : "")}
                  aria-label={value + (soldOut ? ", out of stock in all sizes" : "")}
                  aria-pressed={color === value}
                  onClick={() => { setColor(value); setSize(""); }}
                >{value}{soldOut ? " · Out of stock" : ""}</button>
              );
            })}
          </div>
          <p className={"stock-message" + (allMatchingSoldOut ? " stock-message--sold" : "")} role="status">
            {allMatchingSoldOut ? "All sizes in this colour are out of stock." : getStockAvailabilityLabel(colorAvailableQuantity) + " across all sizes in this colour."}
          </p>
        </div>
      )}
      {sizes.length > 0 && (
        <div className="variant-group">
          <span className="variant-group__title">Select size</span>
          <div className="variant-options product-size-options">
            {sizes.map((value) => {
              const variant = colorVariants.find((item) => item.sizeLabel === value);
              const availableQuantity = variant?.availableQuantity ?? 0;
              const soldOut = availableQuantity === 0;
              return (
                <button
                  className="variant-option"
                  type="button"
                  key={value}
                  disabled={soldOut}
                  aria-label={value + ", " + getVariantOptionStockLabel(availableQuantity)}
                  aria-pressed={size === value}
                  onClick={() => setSize(value)}
                >
                  <span>{value}</span>
                  <small className="variant-option__stock">{getVariantOptionStockLabel(availableQuantity)}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {selected ? (
        <p className={"stock-message" + (selected.availableQuantity === 0 ? " stock-message--sold" : "")} role="status">
          {getStockAvailabilityLabel(selected.availableQuantity)}
        </p>
      ) : allMatchingSoldOut || activeVariants.length === 0 ? (
        <p className="stock-message stock-message--sold" role="status">Out of stock</p>
      ) : (
        <p className="stock-message" role="status">Select a size to see the remaining stock.</p>
      )}
      <AddToBagButton product={product} variantId={selected?.id ?? ""} disabled={!ready} />
    </>
  );
}
