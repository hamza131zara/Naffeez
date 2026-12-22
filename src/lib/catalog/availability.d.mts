type InventoryLevelRecord = {
  is_in_stock?: boolean;
  quantity_available: number;
};

export function getAvailableQuantity(onHand: number, reserved: number): number;
export function isVariantSoldOut(availableQuantity: number | null): boolean;
export function getStockAvailabilityLabel(availableQuantity: number): string;
export function getVariantOptionStockLabel(availableQuantity: number): string;
export function getInventoryAvailableQuantity(
  inventoryLevel: InventoryLevelRecord | InventoryLevelRecord[] | null | undefined
): number;
