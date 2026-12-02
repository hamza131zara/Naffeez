export const MAX_CART_QUANTITY: 10;
export type CartLineSnapshot = {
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
export type CartAddStatus = "added" | "invalid" | "out-of-stock" | "max-quantity" | "stock-limit";
export function parseCartLines(value: string): CartLineSnapshot[];
export function addCartLine(
  lines: CartLineSnapshot[],
  line: Omit<CartLineSnapshot, "quantity"> & { quantity?: number },
  availableQuantity: number,
  maxQuantity?: number
): { lines: CartLineSnapshot[]; status: CartAddStatus };
export function isSingleVariantSizeLabel(value: string): boolean;
