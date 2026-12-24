import "server-only";

import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export async function getAuthSecurityContext(request: NextRequest, accountIdentifier: string) {
  const secret = process.env.AUTH_SECURITY_HASH_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("AUTH_SECURITY_HASH_SECRET or SUPABASE_SECRET_KEY is required.");
  const email = accountIdentifier.trim().toLowerCase();
  const ip = request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  const hash = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  return {
    environment: await getDeploymentEnvironment(),
    accountKeyHash: hash("account:" + email),
    ipKeyHash: hash("ip:" + ip),
    userAgent: (request.headers.get("user-agent") || "").slice(0, 400),
    ip
  };
}

export function getAuthSessionId(accessToken: string): string | null {
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = Buffer.from(normalized, "base64").toString("utf8");
    const sessionId = (JSON.parse(decoded) as { session_id?: unknown }).session_id;
    return typeof sessionId === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(sessionId)
      ? sessionId : null;
  } catch { return null; }
}

export function hashAccountIdentifier(email: string) {
  const secret = process.env.AUTH_SECURITY_HASH_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("AUTH_SECURITY_HASH_SECRET or SUPABASE_SECRET_KEY is required.");
  return createHmac("sha256", secret).update("account:" + email.trim().toLowerCase()).digest("hex");
}

export function hashRecoveryIp(ip: string) {
  const secret = process.env.AUTH_SECURITY_HASH_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("AUTH_SECURITY_HASH_SECRET or SUPABASE_SECRET_KEY is required.");
  return createHmac("sha256", secret).update("ip:" + ip).digest("hex");
}
