export const MAX_CART_QUANTITY = 10;

function isCartLine(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    typeof value.productId === "string" &&
    typeof value.slug === "string" &&
    typeof value.title === "string" &&
    typeof value.variantId === "string" &&
    (value.sizeLabel === null || typeof value.sizeLabel === "string") &&
    (value.colorName === null || typeof value.colorName === "string") &&
    Number.isSafeInteger(value.unitPriceMinor) &&
    value.unitPriceMinor >= 0 &&
    Number.isInteger(value.quantity) &&
    value.quantity >= 1 &&
    (value.image === null || typeof value.image === "string")
  );
}

export function parseCartLines(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter(isCartLine).map((line) => ({ ...line, quantity: Math.min(MAX_CART_QUANTITY, line.quantity) }))
      : [];
  } catch {
    return [];
  }
}

export function addCartLine(lines, line, availableQuantity, maxQuantity = MAX_CART_QUANTITY) {
  const safeLines = Array.isArray(lines)
    ? lines.filter(isCartLine).map((item) => ({ ...item, quantity: Math.min(MAX_CART_QUANTITY, item.quantity) }))
    : [];
  if (!line || typeof line.variantId !== "string" || !line.variantId) {
    return { lines: safeLines, status: "invalid" };
  }

  const available = Number.isFinite(availableQuantity)
    ? Math.max(0, Math.floor(availableQuantity))
    : Number.POSITIVE_INFINITY;
  const requestedLimit = Number.isFinite(maxQuantity) ? Math.floor(maxQuantity) : MAX_CART_QUANTITY;
  const limit = Math.min(MAX_CART_QUANTITY, Math.max(1, requestedLimit));

  if (available < 1) return { lines: safeLines, status: "out-of-stock" };

  const existing = safeLines.find((item) => item.variantId === line.variantId);
  const currentQuantity = existing?.quantity ?? 0;

  if (currentQuantity >= available) return { lines: safeLines, status: "stock-limit" };
  if (currentQuantity >= limit) return { lines: safeLines, status: "max-quantity" };

  const nextQuantity = currentQuantity + 1;
  if (existing) {
    return {
      lines: safeLines.map((item) => item.variantId === line.variantId
        ? { ...item, quantity: nextQuantity }
        : item),
      status: "added"
    };
  }

  if (!isCartLine({ ...line, quantity: 1 })) {
    return { lines: safeLines, status: "invalid" };
  }
  return { lines: [...safeLines, { ...line, quantity: 1 }], status: "added" };
}

export function isSingleVariantSizeLabel(value) {
  const label = typeof value === "string" ? value.trim() : "";
  return Boolean(label) && !label.includes(",") && !label.includes(";") && !label.includes(String.fromCharCode(10)) && !label.includes(String.fromCharCode(13));
}
