"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { ProductGallery } from "@/components/product-gallery";
import { AddToBagButton } from "@/components/add-to-bag-button";
import { formatPKR } from "@/lib/format";
import { useCallback } from "react";
import { CategorySizeGuideDrawer, type CategorySizeGuide } from "@/components/category-size-guide-drawer";

export function ProductStudio({ product, sizeGuide, categoryLabel }: { product: Product; sizeGuide: CategorySizeGuide | null; categoryLabel: string }) {
  const isStagingSample = product.slug.startsWith("sample-");
  const activeVariants = product.variants.filter((variant) => variant.isActive);
  const colors = [...new Set(activeVariants.map((variant) => variant.colorName).filter((value): value is string => Boolean(value)))];
  const sizes = [...new Set(activeVariants.map((variant) => variant.sizeLabel).filter((value): value is string => Boolean(value)))];
  const [color, setColor] = useState(colors[0] ?? "");
  const [size, setSize] = useState("");
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const closeSizeGuide = useCallback(() => setSizeGuideOpen(false), []);

  const colorVariants = useMemo(
    () => activeVariants.filter((variant) => !colors.length || variant.colorName === color),
    [activeVariants, colors.length, color]
  );
  const selectedVariant = size
    ? colorVariants.find((variant) => variant.sizeLabel === size) ?? null
    : sizes.length ? null : colorVariants[0] ?? null;

  const galleryImages = useMemo(() => {
    const selectedIds = new Set(
      (selectedVariant ? [selectedVariant] : colorVariants).map((variant) => variant.id)
    );
    const scoped = product.images.filter((image) => !image.variantId || selectedIds.has(image.variantId));
    return scoped.length ? scoped : product.images;
  }, [product.images, selectedVariant, colorVariants]);

  const allColorVariantsSoldOut = colorVariants.length > 0 &&
    colorVariants.every((variant) => variant.isInStock === false);
  const canAdd = Boolean(
    !isStagingSample &&
    selectedVariant &&
    selectedVariant.isActive &&
    selectedVariant.isInStock !== false
  );
  const price = selectedVariant?.priceOverrideMinor ?? product.basePriceMinor;

  return (
    <div className="product-page">
      <ProductGallery images={galleryImages} productName={product.title} />
      <section className="product-details">
        <p className="eyebrow">NAFFEEZ PRODUCT STUDIO</p>
        {isStagingSample && <p className="sample-content-badge sample-content-badge--inline">STAGING SAMPLE · NOT FOR SALE</p>}
        <h1>{product.title}</h1>
        {isStagingSample && <p className="sample-content-note">Demonstration product. The displayed price, photos and stock are sample data only and this item cannot be purchased.</p>}
        <strong className="product-details__price">{formatPKR(price)}</strong>
        {product.description && <p className="product-details__description">{product.description}</p>}

        {colors.length > 0 && (
          <div className="variant-group">
            <span className="variant-group__title">Colour · {color}</span>
            <div className="variant-options">
              {colors.map((value) => (
                <button
                  className="variant-option"
                  type="button"
                  key={value}
                  aria-pressed={color === value}
                  onClick={() => { setColor(value); setSize(""); }}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="product-size-guide-row">
          <span>Need help choosing the right fit?</span>
          <button type="button" className="product-size-guide-button" onClick={() => setSizeGuideOpen(true)}>SIZE GUIDE <span aria-hidden="true">↗</span></button>
        </div>
        {sizes.length > 0 && (
          <div className="variant-group">
            <span className="variant-group__title">Select size</span>
            <div className="variant-options">
              {sizes.map((value) => {
                const variant = colorVariants.find((item) => item.sizeLabel === value);
                const soldOut = variant?.isInStock === false;
                return (
                  <button
                    className="variant-option"
                    type="button"
                    key={value}
                    disabled={soldOut}
                    aria-pressed={size === value}
                    onClick={() => setSize(value)}
                  >
                    {value}{soldOut ? " · Sold out" : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isStagingSample ? (
          <p className="stock-message stock-message--sold" role="status">Sample item — purchase disabled in Staging.</p>
        ) : selectedVariant?.isInStock === false || allColorVariantsSoldOut ? (
          <p className="stock-message stock-message--sold" role="status">This option is currently sold out.</p>
        ) : selectedVariant?.isInStock !== null && selectedVariant?.isInStock !== undefined ? (
          <p className="stock-message" role="status">
            {selectedVariant.isInStock ? "Available" : "Currently unavailable"}
          </p>
        ) : (
          <p className="stock-message" role="status">Availability is confirmed again at checkout.</p>
        )}
        <AddToBagButton product={product} variantId={selectedVariant?.id ?? ""} disabled={!canAdd} />
        <p className="size-guide-note">{sizeGuide ? (sizeGuide.isSample ? "Sample size chart for Staging review only." : "Size chart for " + categoryLabel + ".") : "A category size chart has not been published yet."}</p>
        <a className="whatsapp-link" href="/contact">Ask Naffeez about this product ↗</a>
      </section>
      <CategorySizeGuideDrawer open={sizeGuideOpen} onClose={closeSizeGuide} guide={sizeGuide} categoryLabel={categoryLabel} />
    </div>
  );
}