"use client";

import { useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { addCartLine, parseCartLines } from "@/lib/cart/cart-helpers.mjs";

const CART_KEY = "naffeez-cart-v1";

type CartLine = {
  productId: string;
  slug: string;
  title: string;
  variantId: string;
  sizeLabel: string | null;
  colorName: string | null;
  unitPriceMinor: number;
  quantity: number;
  image: string | null;
};

type Props = {
  product: Product;
  variantId: string;
  disabled?: boolean;
  disabledReason?: string;
};

export function AddToBagButton({ product, variantId, disabled, disabledReason }: Props) {
  const [feedback, setFeedback] = useState("");

  function addToBag() {
    const variant = product.variants.find((item) => item.id === variantId);
    if (!variant || !variant.isActive || variant.availableQuantity < 1) {
      setFeedback("This option is currently out of stock.");
      return;
    }

    let lines: CartLine[] = [];
    try {
      lines = parseCartLines(window.localStorage.getItem(CART_KEY) ?? "");
    } catch {
      lines = [];
    }

    const line = {
      productId: product.id,
      slug: product.slug,
      title: product.title,
      variantId: variant.id,
      sizeLabel: variant.sizeLabel,
      colorName: variant.colorName,
      unitPriceMinor: variant.priceOverrideMinor ?? product.basePriceMinor,
      image: product.images[0]?.src ?? null
    };
    const result = addCartLine(lines, line, variant.availableQuantity);
    if (result.status !== "added") {
      const messages = {
        invalid: "We could not add this item. Please refresh and try again.",
        "out-of-stock": "This option is currently out of stock.",
        "max-quantity": "You can add a maximum of 10 units of this option.",
        "stock-limit": "Your bag already contains all currently available units of this option."
      } as const;
      setFeedback(messages[result.status]);
      return;
    }

    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(result.lines));
    } catch {
      setFeedback("Your browser could not save the bag. Check storage settings and try again.");
      return;
    }
    window.dispatchEvent(new Event("naffeez:cart-updated"));
    setFeedback("Added to bag ✓");
  }

  const isDisabled = Boolean(disabled || !variantId);
  return (
    <div className="add-to-bag-control">
      <button
        className="button button--primary add-to-bag"
        type="button"
        disabled={isDisabled}
        onClick={addToBag}
        aria-describedby="add-to-bag-feedback"
      >
        {isDisabled ? (disabledReason || "Select an option") : "Add to bag"}
      </button>
      <p className="add-to-bag-feedback" id="add-to-bag-feedback" role="status" aria-live="polite">
        {feedback || (isDisabled ? disabledReason || "Select an option to continue." : " ")}
      </p>
    </div>
  );
}
