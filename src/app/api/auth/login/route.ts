import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthSecurityContext } from "@/lib/auth/security";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  intent: z.enum(["customer", "admin"]).default("customer"),
  nextPath: z.string().max(500).optional().default("/account"),
  captchaToken: z.string().max(4096).optional().default("")
});

function safeNextPath(value: string, intent: "customer" | "admin") {
  if (!value.startsWith("/") || value.startsWith("//")) return intent === "admin" ? "/admin" : "/account";
  if (intent === "admin" && !value.startsWith("/admin")) return "/admin";
  return value;
}

function sameOrigin(request: NextRequest) {
  const raw = request.headers.get("origin");
  if (!raw) return false;
  try {
    const origin = new URL(raw);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const requestHost = forwardedHost || request.headers.get("host");
    return origin.protocol === "https:" && Boolean(requestHost) && origin.host.toLowerCase() === requestHost?.toLowerCase()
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
    const result = await response.json() as { success?: boolean; hostname?: string };
    return result.success === true;
  } catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Enter a valid email address and password." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address and password." }, { status: 400 });

  let context: Awaited<ReturnType<typeof getAuthSecurityContext>>;
  try {
    const requestWithAccount = new Headers(request.headers);
    requestWithAccount.set("x-auth-account", parsed.data.email);
    context = await getAuthSecurityContext(new Proxy(request, {
      get(target, property, receiver) {
        if (property === "headers") return requestWithAccount;
        return Reflect.get(target, property, receiver);
      }
    }) as NextRequest);
  } catch {
    console.error("[auth/login] Security hashing is not configured.");
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please contact support." }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  const { data: securitySettings } = await admin.from("auth_security_settings")
    .select("require_admin_turnstile")
    .eq("deployment_environment", context.environment)
    .maybeSingle();
  const captchaRequired = parsed.data.intent === "admin" && securitySettings?.require_admin_turnstile === true;
  if (captchaRequired) {
    if (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || !process.env.TURNSTILE_SECRET_KEY) {
      return NextResponse.json({ error: "Administrator human verification is not configured. Contact the system owner." }, { status: 503 });
    }
    if (!(await verifyTurnstile(parsed.data.captchaToken, context.ip))) {
      await admin.rpc("auth_record_login_event", {
        p_environment: context.environment,
        p_account_key_hash: context.accountKeyHash,
        p_ip_key_hash: context.ipKeyHash,
        p_outcome: "captcha_failed",
        p_failure_reason: "turnstile_verification_failed",
        p_user_agent: context.userAgent
      });
      return NextResponse.json({ error: "Complete the human verification check and try again." }, { status: 400 });
    }
  }

  const { data: gate, error: gateError } = await admin.rpc("auth_check_login_gate", {
    p_environment: context.environment,
    p_account_key_hash: context.accountKeyHash,
    p_ip_key_hash: context.ipKeyHash
  });
  if (gateError) {
    console.error("[auth/login] Login gate unavailable.", gateError.code);
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again later." }, { status: 503 });
  }
  const gateData = gate as { allowed?: boolean; retry_after_seconds?: number } | null;
  if (!gateData?.allowed) {
    await admin.rpc("auth_record_login_event", {
      p_environment: context.environment,
      p_account_key_hash: context.accountKeyHash,
      p_ip_key_hash: context.ipKeyHash,
      p_outcome: "blocked",
      p_failure_reason: "cooldown_active",
      p_user_agent: context.userAgent
    });
    return NextResponse.json({
      error: "Too many sign-in attempts. Please try again after the displayed time or request account recovery.",
      retryAfterSeconds: Math.max(1, gateData?.retry_after_seconds || 1)
    }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Account services are not configured." }, { status: 503 });

  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password
  });

  if (signInError || !signInData.user || !signInData.session) {
    const { data: attempt } = await admin.rpc("auth_record_login_event", {
      p_environment: context.environment,
      p_account_key_hash: context.accountKeyHash,
      p_ip_key_hash: context.ipKeyHash,
      p_outcome: "invalid_credentials",
      p_failure_reason: "credentials_rejected",
      p_user_agent: context.userAgent
    });
    const attemptData = attempt as { cooldown_seconds?: number } | null;
    return NextResponse.json({
      error: "The email or password is incorrect. Check your details or use account recovery.",
      retryAfterSeconds: attemptData?.cooldown_seconds || 0
    }, { status: 401 });
  }

  let role: string | null = null;
  if (parsed.data.intent === "admin") {
    const { data: membership, error: membershipError } = await supabase
      .from("current_admin_membership").select("role,is_active").maybeSingle();
    if (membershipError || !membership?.is_active || !membership.role) {
      await admin.rpc("auth_record_login_event", {
        p_environment: context.environment,
        p_account_key_hash: context.accountKeyHash,
        p_ip_key_hash: context.ipKeyHash,
        p_outcome: "access_denied",
        p_failure_reason: "no_active_staff_membership",
        p_user_id: signInData.user.id,
        p_user_agent: context.userAgent
      });
      await supabase.auth.signOut();
      return NextResponse.json({ error: "This account does not have an active Naffeez staff login." }, { status: 403 });
    }
    role = membership.role;
  }

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const { error: recordError } = await admin.rpc("auth_record_login_event", {
    p_environment: context.environment,
    p_account_key_hash: context.accountKeyHash,
    p_ip_key_hash: context.ipKeyHash,
    p_outcome: "success",
    p_user_id: signInData.user.id,
    p_user_agent: context.userAgent,
    p_session_id: signInData.session.id,
    p_session_expires_at: signInData.session.expires_at
      ? new Date(signInData.session.expires_at * 1000).toISOString() : null,
    p_authentication_level: aal?.currentLevel === "aal2" ? "aal2" : "aal1"
  });
  if (recordError) {
    console.error("[auth/login] Session audit failed.", recordError.code);
    await supabase.auth.signOut();
    return NextResponse.json({ error: "Sign-in could not be securely recorded. Please try again." }, { status: 503 });
  }

  return NextResponse.json({
    success: true,
    role,
    nextPath: safeNextPath(parsed.data.nextPath, parsed.data.intent)
  }, { headers: { "Cache-Control": "no-store" } });
}
