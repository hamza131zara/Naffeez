const POSTGRES_UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/**
 * Validate the UUID text format accepted by PostgreSQL's uuid type.
 *
 * PostgreSQL stores a 128-bit value and does not require RFC version or
 * variant bits to have a specific value. This deliberately accepts existing
 * UUID-shaped database IDs that stricter application validators may reject.
 */
export function isPostgresUuid(value) {
  return typeof value === "string" && POSTGRES_UUID_PATTERN.test(value);
}
