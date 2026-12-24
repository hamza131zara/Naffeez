import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { hashRecoveryIp } from "@/lib/auth/security";

export const runtime = "nodejs";

const schema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(24).optional().default(""),
  alternateContact: z.string().trim().max(120).optional().default(""),
  orderReference: z.string().trim().max(80).optional().default(""),
  lastPurchase: z.string().trim().max(80).optional().default(""),
  explanation: z.string().trim().min(15).max(2000),
  captchaToken: z.string().max(4096).optional().default(""),
  website: z.string().max(200).optional().default("")
});

function sameOrigin(request: NextRequest) {
  const raw = request.headers.get("origin");
  if (!raw) return false;
  try {
    const origin = new URL(raw);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = forwardedHost || request.headers.get("host");
    return origin.protocol === "https:" && Boolean(host) && origin.host.toLowerCase() === host?.toLowerCase()
      || origin.origin === "http://localhost:3000";
  } catch { return false; }
}

async function verifyTurnstile(token: string, ip: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return false;
    const result = await response.json() as { success?: boolean };
    return result.success === true;
  } catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Check your form and try again." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check your form fields and try again." }, { status: 400 });

  if (parsed.data.website.trim()) {
    return NextResponse.json({
      message: "Your request has been received. Support will review the information you submitted."
    });
  }

  const ip = request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  let ipHash: string;
  try { ipHash = hashRecoveryIp(ip); } catch {
    return NextResponse.json({ error: "Account recovery is temporarily unavailable." }, { status: 503 });
  }

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: settings } = await admin.from("auth_security_settings")
    .select("require_recovery_turnstile")
    .eq("deployment_environment", environment)
    .maybeSingle();

  if (settings?.require_recovery_turnstile) {
    if (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || !process.env.TURNSTILE_SECRET_KEY) {
      return NextResponse.json({ error: "Human verification is not configured. Please contact Naffeez Support." }, { status: 503 });
    }
    if (!(await verifyTurnstile(parsed.data.captchaToken, ip))) {
      return NextResponse.json({ error: "Complete human verification and submit the form again." }, { status: 400 });
    }
  }

  const { data: gate, error: gateError } = await admin.rpc("auth_check_recovery_gate", {
    p_environment: environment,
    p_ip_key_hash: ipHash
  });
  if (gateError) {
    console.error("[account/recovery] Rate limit check failed.", gateError.code);
    return NextResponse.json({ error: "Account recovery is temporarily unavailable." }, { status: 503 });
  }
  const gateData = gate as { allowed?: boolean; retry_after_seconds?: number } | null;
  if (!gateData?.allowed) {
    return NextResponse.json({
      error: "Too many recovery requests from this connection. Please try again later.",
      retryAfterSeconds: gateData?.retry_after_seconds || 3600
    }, { status: 429 });
  }

  const { data: saved, error: saveError } = await admin.from("account_recovery_requests").insert({
    deployment_environment: environment,
    full_name: parsed.data.fullName,
    registered_email: parsed.data.email.trim().toLowerCase(),
    registered_phone: parsed.data.phone || null,
    alternate_contact: parsed.data.alternateContact || null,
    previous_order_reference: parsed.data.orderReference || null,
    approximate_last_purchase: parsed.data.lastPurchase || null,
    explanation: parsed.data.explanation,
    request_ip_hash: ipHash,
    request_user_agent: (request.headers.get("user-agent") || "").slice(0, 400)
  }).select("reference_code").single();

  if (saveError || !saved) {
    console.error("[account/recovery] Could not store recovery request.", saveError?.code);
    return NextResponse.json({ error: "We could not submit the request. Please retry later." }, { status: 503 });
  }

  return NextResponse.json({
    referenceCode: saved.reference_code,
    message: "Your request has been received. Support will review it and contact you if additional verification is needed. This confirmation does not reveal whether an account exists for the email address."
  }, { headers: { "Cache-Control": "no-store" } });
}
