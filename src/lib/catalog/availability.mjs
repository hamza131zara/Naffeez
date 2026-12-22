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
  return availableQuantity === 0 ? "Sold out" : `${availableQuantity} left`;
}


/**
 * Supabase embeds a foreign-key-to-unique relation as an object, while
 * to-many relations are returned as arrays. Accept both shapes so a real
 * inventory row never silently becomes zero stock.
 */
export function getInventoryAvailableQuantity(inventoryLevel) {
  const level = Array.isArray(inventoryLevel) ? inventoryLevel[0] : inventoryLevel;
  if (level == null) return 0;
  const quantity = level.quantity_available;
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new RangeError("Available inventory must be a non-negative integer.");
  }
  return quantity;
}
