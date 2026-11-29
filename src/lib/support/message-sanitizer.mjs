export function cleanSupportText(value, maxLength = 1200) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeSupportHistory(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .slice(-8)
    .filter((entry) => entry && (entry.role === "user" || entry.role === "assistant"))
    .map((entry) => ({
      role: entry.role,
      content: cleanSupportText(entry.content, 1200)
    }))
    .filter((entry) => entry.content.length > 0);
}
