export function extractBearerToken(header) {
  if (typeof header !== "string") return "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() ?? "";
}

export function isSupportedImagePath(path) {
  return typeof path === "string" && /\.(?:png|jpe?g|webp|avif|tiff?)$/i.test(path);
}
