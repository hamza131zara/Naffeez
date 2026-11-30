"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { ProductGallery } from "@/components/product-gallery";
import { AddToBagButton } from "@/components/add-to-bag-button";
import { formatPKR } from "@/lib/format";
import { CategorySizeGuideDrawer, type CategorySizeGuide } from "@/components/category-size-guide-drawer";

export function ProductStudio({ product, sizeGuide, categoryLabel }: {
  product: Product;
  sizeGuide: CategorySizeGuide | null;
  categoryLabel: string;
}) {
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
    const selectedIds = new Set((selectedVariant ? [selectedVariant] : colorVariants).map((variant) => variant.id));
    const scoped = product.images.filter((image) => !image.variantId || selectedIds.has(image.variantId));
    return scoped.length ? scoped : product.images;
  }, [product.images, selectedVariant, colorVariants]);

  const allColorVariantsSoldOut = colorVariants.length > 0 && colorVariants.every((variant) => variant.isInStock === false);
  const canAdd = Boolean(!isStagingSample && selectedVariant && selectedVariant.isActive && selectedVariant.isInStock !== false);
  const price = selectedVariant?.priceOverrideMinor ?? product.basePriceMinor;
  const originalPrice = product.compareAtPriceMinor && product.compareAtPriceMinor > price ? product.compareAtPriceMinor : null;
  const discountPercent = originalPrice ? Math.round((originalPrice - price) / originalPrice * 100) : 0;

  return (
    <div className="product-page">
      <ProductGallery images={galleryImages} productName={product.title} />
      <section className="product-details">
        <p className="eyebrow">NAFFEEZ PRODUCT STUDIO</p>
        {isStagingSample && <p className="sample-content-badge sample-content-badge--inline">STAGING SAMPLE · NOT FOR SALE</p>}
        <h1>{product.title}</h1>
        {product.fit && <p className="product-details__fit">{product.fit} FIT</p>}
        {isStagingSample && <p className="sample-content-note">Demonstration product. The displayed price, photos and stock are sample data only and this item cannot be purchased.</p>}
        <div className="product-details__price-line">
          <strong className="product-details__price">{formatPKR(price)}</strong>
          {originalPrice && <del className="product-details__compare-price">{formatPKR(originalPrice)}</del>}
          {discountPercent > 0 && <span className="product-details__discount">{discountPercent}% OFF</span>}
        </div>

        {colors.length > 0 && (
          <div className="variant-group product-color-group">
            <span className="variant-group__title">Colour · {color}</span>
            <div className="product-color-swatches">
              {colors.map((value) => {
                const variant = activeVariants.find((item) => item.colorName === value);
                return (
                  <button
                    className={"product-color-swatch" + (color === value ? " is-selected" : "")}
                    type="button"
                    key={value}
                    title={value}
                    aria-label={"Select colour " + value}
                    aria-pressed={color === value}
                    style={{ backgroundColor: variant?.colorCode || "#d8d2c7" }}
                    onClick={() => { setColor(value); setSize(""); }}
                  />
                );
              })}
            </div>
          </div>
        )}

        <div className="product-size-guide-row product-size-guide-row--selector">
          <span className="variant-group__title">Select size</span>
          <button type="button" className="product-size-guide-button" onClick={() => setSizeGuideOpen(true)}>SIZE GUIDE <span aria-hidden="true">↗</span></button>
        </div>
        {sizes.length > 0 && (
          <div className="variant-group">
            <div className="variant-options product-size-options">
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
                    {value}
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
          <p className="stock-message" role="status">{selectedVariant.isInStock ? "Available" : "Currently unavailable"}</p>
        ) : (
          <p className="stock-message" role="status">Availability is confirmed again at checkout.</p>
        )}
        <AddToBagButton product={product} variantId={selectedVariant?.id ?? ""} disabled={!canAdd} />

        <details className="product-detail-accordion" open>
          <summary>Product description</summary>
          <div className="product-detail-accordion__body">
            <p>{product.description || "A considered Naffeez piece, designed for versatile everyday wear."}</p>
            {product.fit && <p><strong>Fit:</strong> {product.fit}</p>}
          </div>
        </details>
        <details className="product-detail-accordion">
          <summary>Product details & composition</summary>
          <div className="product-detail-accordion__body">
            {product.material && <p><strong>Fabric:</strong> {product.material}</p>}
            {product.season && <p><strong>Season:</strong> {product.season}</p>}
            <p>For care instructions, follow the garment label supplied with the final product.</p>
          </div>
        </details>
        <details className="product-detail-accordion">
          <summary>Deliveries & returns</summary>
          <div className="product-detail-accordion__body">
            <p>Review the current Naffeez delivery, exchange and return information before placing an order.</p>
            <Link href="/shipping-returns" className="text-link">Read deliveries & returns ↗</Link>
          </div>
        </details>
        {isStagingSample && <p className="size-guide-note">All prices and stock on this sample listing are placeholders for Staging review only.</p>}
        <a className="whatsapp-link" href="/contact">Ask Naffeez about this product ↗</a>
      </section>
      <CategorySizeGuideDrawer open={sizeGuideOpen} onClose={closeSizeGuide} guide={sizeGuide} categoryLabel={categoryLabel} selectedSize={size} onSelectSize={setSize} />
    </div>
  );
}
