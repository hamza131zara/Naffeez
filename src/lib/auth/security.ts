import "server-only";

import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export async function getAuthSecurityContext(request: NextRequest) {
  const secret = process.env.AUTH_SECURITY_HASH_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("AUTH_SECURITY_HASH_SECRET or SUPABASE_SECRET_KEY is required.");
  const email = String(request.headers.get("x-auth-account") || "").trim().toLowerCase();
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

export function hashRecoveryIp(ip: string) {
  const secret = process.env.AUTH_SECURITY_HASH_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("AUTH_SECURITY_HASH_SECRET or SUPABASE_SECRET_KEY is required.");
  return createHmac("sha256", secret).update("ip:" + ip).digest("hex");
}
