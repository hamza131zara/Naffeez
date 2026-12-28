export type ProductGalleryZoomOrigin = { x: number; y: number };
export type ProductGalleryZoomRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function getProductGalleryZoomOrigin(
  clientX: number,
  clientY: number,
  rect: ProductGalleryZoomRect
): ProductGalleryZoomOrigin;

export function panProductGalleryZoomOrigin(
  origin: ProductGalleryZoomOrigin,
  deltaX: number,
  deltaY: number,
  width: number,
  height: number,
  scale?: number
): ProductGalleryZoomOrigin;
