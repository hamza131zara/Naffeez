"use client";

import Link from "next/link";
import { useState } from "react";
import { DEFAULT_PRODUCT_DISPLAY_SETTINGS, type Product, type ProductDisplaySettings } from "@/lib/catalog/types";
import { ProductGallery } from "@/components/product-gallery";
import { AddToBagButton } from "@/components/add-to-bag-button";
import { formatPKR } from "@/lib/format";
import { getStockAvailabilityLabel, getVariantOptionStockLabel } from "@/lib/catalog/availability.mjs";
import { CategorySizeGuideDrawer, type CategorySizeGuide } from "@/components/category-size-guide-drawer";
import { isSingleVariantSizeLabel } from "@/lib/cart/cart-helpers.mjs";

export function ProductStudio({ product, sizeGuide, categoryLabel, previewMode = false, displaySettings = DEFAULT_PRODUCT_DISPLAY_SETTINGS, studioEyebrow = "NAFFEEZ PRODUCT STUDIO" }: {
  product: Product;
  sizeGuide: CategorySizeGuide | null;
  categoryLabel: string;
  previewMode?: boolean;
  displaySettings?: ProductDisplaySettings;
  studioEyebrow?: string;
}) {
  const isStagingSample = product.slug.startsWith("sample-");
  const activeVariants = product.variants.filter((variant) => variant.isActive);
  const purchasableVariants = activeVariants.filter((variant) => Boolean(variant.sizeLabel) && isSingleVariantSizeLabel(variant.sizeLabel ?? ""));
  const sizeOptionsNeedCorrection = activeVariants.length > 0 && purchasableVariants.length === 0;
  const colors = [...new Set(purchasableVariants.map((variant) => variant.colorName).filter((value): value is string => Boolean(value)))];
  const [color, setColor] = useState(colors[0] ?? "");
  const [size, setSize] = useState("");
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const closeSizeGuide = () => setSizeGuideOpen(false);

  const colorVariants = purchasableVariants.filter((variant) => !colors.length || variant.colorName === color);
  const sizes = [...new Set(colorVariants.map((variant) => variant.sizeLabel).filter((value): value is string => Boolean(value)))];
  const selectedVariant = size
    ? colorVariants.find((variant) => variant.sizeLabel === size) ?? null
    : sizes.length ? null : colorVariants[0] ?? null;

  // A colour gallery is attached to one representative variant for that colour.
  // Keep it scoped to every size variant of the selected colour so switching size
  // does not hide the other product photos for the same colour.
  const selectedColorVariantIds = new Set(colorVariants.map((variant) => variant.id));
  const colourSpecificGallery = product.gallery.filter(
    (media) => Boolean(media.variantId) && selectedColorVariantIds.has(media.variantId!)
  );
  const sharedGallery = product.gallery.filter((media) => !media.variantId);
  const galleryImages = [...sharedGallery, ...colourSpecificGallery];

  const colorAvailableQuantity = colorVariants.reduce((sum, variant) => sum + variant.availableQuantity, 0);
  const allColorVariantsSoldOut = colorVariants.length > 0 && colorVariants.every((variant) => variant.availableQuantity === 0);
  const addToBagDisabledReason = previewMode
    ? "Preview only"
    : isStagingSample
      ? "Sample item · not for sale"
      : sizeOptionsNeedCorrection
        ? "Size options being updated"
        : activeVariants.length === 0
          ? "Unavailable"
          : allColorVariantsSoldOut
            ? "Out of stock"
            : sizes.length > 0 && !size
              ? "Select a size"
              : !selectedVariant
                ? "Select an option"
                : selectedVariant.availableQuantity <= 0
                  ? "Out of stock"
                  : undefined;
  const canAdd = !addToBagDisabledReason;
  const price = selectedVariant?.priceOverrideMinor ?? product.basePriceMinor;
  const originalPrice = product.compareAtPriceMinor && product.compareAtPriceMinor > price ? product.compareAtPriceMinor : null;
  const discountPercent = originalPrice ? Math.round((originalPrice - price) / originalPrice * 100) : 0;

  return (
    <div className="product-page">
      <ProductGallery images={galleryImages} productName={product.title} />
      <section className="product-details">
        {previewMode
          ? <p className="eyebrow">ADMIN PRODUCT PREVIEW</p>
          : studioEyebrow && <p className="eyebrow">{studioEyebrow}</p>}
        {previewMode && <p className="admin-preview-notice">Preview only · This page is visible to authorised admins. Add to bag is disabled.</p>}
        {isStagingSample && <p className="sample-content-badge sample-content-badge--inline">STAGING SAMPLE · NOT FOR SALE</p>}
        <h1>{product.title}</h1>
        {displaySettings.showFit && product.fit && <p className="product-details__fit">{product.fit} FIT</p>}
        {isStagingSample && <p className="sample-content-note">Demonstration product. The displayed price, photos and stock are sample data only and this item cannot be purchased.</p>}
        {sizeOptionsNeedCorrection && !isStagingSample && <p className="auth-message auth-message--error" role="status">This product&apos;s size options need to be separated into individual size variants before customers can purchase it. Please ask the store team to correct the variants.</p>}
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
                const variantsForColor = activeVariants.filter((item) => item.colorName === value);
                const colorSoldOut = variantsForColor.length > 0 &&
                  variantsForColor.every((item) => item.availableQuantity === 0);
                return (
                  <button
                    className={"product-color-swatch" + (color === value ? " is-selected" : "") + (colorSoldOut ? " is-sold-out" : "")}
                    type="button"
                    key={value}
                    title={value + (colorSoldOut ? " · Out of stock" : "")}
                    aria-label={"Select colour " + value + (colorSoldOut ? ", out of stock in all sizes" : "")}
                    aria-pressed={color === value}
                    style={{ backgroundColor: variant?.colorCode || "#d8d2c7" }}
                    onClick={() => { setColor(value); setSize(""); }}
                  />
                );
              })}
            </div>
            <p className={"stock-message" + (allColorVariantsSoldOut ? " stock-message--sold" : "")} role="status">
              {allColorVariantsSoldOut
                ? "All sizes in this colour are out of stock."
                : getStockAvailabilityLabel(colorAvailableQuantity) + " across all sizes in this colour."}
            </p>
          </div>
        )}

        <div className="product-size-guide-row product-size-guide-row--selector">
          <span className="variant-group__title">Select size</span>
          {displaySettings.showSizeGuide && <button type="button" className="product-size-guide-button" onClick={() => setSizeGuideOpen(true)}>SIZE GUIDE <span aria-hidden="true">↗</span></button>}
        </div>
        {sizes.length > 0 && (
          <div className="variant-group">
            <div className="variant-options product-size-options">
              {sizes.map((value) => {
                const variant = colorVariants.find((item) => item.sizeLabel === value);
                const availableQuantity = variant?.availableQuantity ?? 0;
                const soldOut = availableQuantity === 0;
                return (
                  <button
                    className={"variant-option" + (soldOut ? " is-sold-out" : "")}
                    type="button"
                    key={value}
                    disabled={soldOut}
                    aria-describedby={"product-stock-" + (variant?.id ?? value)}
                    aria-pressed={size === value}
                    onClick={() => setSize(value)}
                  >
                    <span id={"product-size-" + (variant?.id ?? value)}>{value}</span>
                    <small id={"product-stock-" + (variant?.id ?? value)} className="variant-option__stock">{getVariantOptionStockLabel(availableQuantity)}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selectedVariant ? (
          <p className={"stock-message" + (selectedVariant.availableQuantity === 0 ? " stock-message--sold" : "")} role="status">
            {getStockAvailabilityLabel(selectedVariant.availableQuantity)}
          </p>
        ) : allColorVariantsSoldOut || activeVariants.length === 0 ? (
          <p className="stock-message stock-message--sold" role="status">Out of stock</p>
        ) : (
          <p className="stock-message" role="status">Select a size to see the remaining stock.</p>
        )}
        <AddToBagButton product={product} variantId={selectedVariant?.id ?? ""} disabled={!canAdd} disabledReason={addToBagDisabledReason} />

        {displaySettings.showDescription && <details className="product-detail-accordion" open>
          <summary>Product description</summary>
          <div className="product-detail-accordion__body">
            <p>{product.description || "A considered Naffeez piece, designed for versatile everyday wear."}</p>
            {displaySettings.showFit && product.fit && <p><strong>Fit:</strong> {product.fit}</p>}
          </div>
        </details>}
        {(displaySettings.showFabric || displaySettings.showSeason) && (product.material || product.season) && <details className="product-detail-accordion">
          <summary>Product details & composition</summary>
          <div className="product-detail-accordion__body">
            {displaySettings.showFabric && product.material && <p><strong>Fabric:</strong> {product.material}</p>}
            {displaySettings.showSeason && product.season && <p><strong>Season:</strong> {product.season}</p>}
            {displaySettings.showFabric && <p>For care instructions, follow the garment label supplied with the final product.</p>}
          </div>
        </details>}
        {displaySettings.showDeliveryReturns && <details className="product-detail-accordion">
          <summary>Deliveries & returns</summary>
          <div className="product-detail-accordion__body">
            <p>Review the current Naffeez delivery, exchange and return information before placing an order.</p>
            <Link href="/shipping-returns" className="text-link">Read deliveries & returns ↗</Link>
          </div>
        </details>}
        {isStagingSample && <p className="size-guide-note">All prices and stock on this sample listing are placeholders for Staging review only.</p>}
        <a className="whatsapp-link" href="/contact">Ask Naffeez about this product ↗</a>
      </section>
      <CategorySizeGuideDrawer open={sizeGuideOpen} onClose={closeSizeGuide} guide={sizeGuide} categoryLabel={categoryLabel} selectedSize={size} onSelectSize={setSize} />
    </div>
  );
}
