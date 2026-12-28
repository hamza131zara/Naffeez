function clampPercent(value) {
  return Math.max(0, Math.min(100, value));
}

function validRect(rect) {
  return rect
    && Number.isFinite(rect.left)
    && Number.isFinite(rect.top)
    && Number.isFinite(rect.width)
    && Number.isFinite(rect.height)
    && rect.width > 0
    && rect.height > 0;
}

export function getProductGalleryZoomOrigin(clientX, clientY, rect) {
  if (!validRect(rect) || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return { x: 50, y: 50 };
  }

  return {
    x: clampPercent(((clientX - rect.left) / rect.width) * 100),
    y: clampPercent(((clientY - rect.top) / rect.height) * 100)
  };
}

export function panProductGalleryZoomOrigin(origin, deltaX, deltaY, width, height, scale = 2) {
  if (
    !origin
    || !Number.isFinite(origin.x)
    || !Number.isFinite(origin.y)
    || !Number.isFinite(deltaX)
    || !Number.isFinite(deltaY)
    || !Number.isFinite(width)
    || !Number.isFinite(height)
    || !Number.isFinite(scale)
    || width <= 0
    || height <= 0
    || scale <= 1
  ) {
    return {
      x: clampPercent(Number.isFinite(origin?.x) ? origin.x : 50),
      y: clampPercent(Number.isFinite(origin?.y) ? origin.y : 50)
    };
  }

  return {
    x: clampPercent(origin.x - (deltaX / (width * (scale - 1))) * 100),
    y: clampPercent(origin.y - (deltaY / (height * (scale - 1))) * 100)
  };
}
