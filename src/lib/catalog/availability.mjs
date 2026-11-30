export function getAvailableQuantity(onHand, reserved) {
  if (!Number.isInteger(onHand) || !Number.isInteger(reserved)) {
    throw new TypeError("Inventory quantities must be integers.");
  }
  if (onHand < 0 || reserved < 0 || reserved > onHand) {
    throw new RangeError("Inventory quantities are outside the permitted range.");
  }
  return onHand - reserved;
}

export function isVariantSoldOut(availableQuantity) {
  return availableQuantity === 0;
}

export function getStockAvailabilityLabel(availableQuantity) {
  if (!Number.isInteger(availableQuantity) || availableQuantity < 0) {
    throw new RangeError("Available quantity must be a non-negative integer.");
  }
  if (availableQuantity === 0) return "Out of stock";
  return availableQuantity === 1
    ? "1 left in stock"
    : `${availableQuantity} left in stock`;
}

export function getVariantOptionStockLabel(availableQuantity) {
  if (!Number.isInteger(availableQuantity) || availableQuantity < 0) {
    throw new RangeError("Available quantity must be a non-negative integer.");
  }
  return availableQuantity === 0 ? "Out of stock" : `${availableQuantity} left`;
}
