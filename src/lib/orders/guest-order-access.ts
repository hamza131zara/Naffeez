import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

function signingSecret(): string {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) throw new Error("Guest order links are unavailable because the server signing secret is not configured.");
  return secret;
}

function signature(orderId: string, userId: string, expiresAt: number): string {
  return createHmac("sha256", signingSecret())
    .update(orderId + "." + userId + "." + String(expiresAt))
    .digest("base64url");
}

/** Create a 30-day, order-scoped bearer link for guest email access. */
export function createGuestOrderAccessToken(orderId: string, userId: string, now = Math.floor(Date.now() / 1000)): string {
  const expiresAt = now + TOKEN_TTL_SECONDS;
  return expiresAt + "." + signature(orderId, userId, expiresAt);
}

/** Verify that an email link is unexpired and bound to this exact order and owner. */
export function verifyGuestOrderAccessToken(
  orderId: string,
  userId: string,
  token: string | null | undefined,
  now = Math.floor(Date.now() / 1000)
): boolean {
  if (!token || token.length > 180) return false;
  const [expiryText, suppliedSignature, extra] = token.split(".");
  if (extra !== undefined || !/^\d{10}$/.test(expiryText || "") || !/^[A-Za-z0-9_-]{40,50}$/.test(suppliedSignature || "")) return false;
  const expiresAt = Number(expiryText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + TOKEN_TTL_SECONDS + 300) return false;

  const expected = Buffer.from(signature(orderId, userId, expiresAt), "utf8");
  const supplied = Buffer.from(suppliedSignature, "utf8");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
