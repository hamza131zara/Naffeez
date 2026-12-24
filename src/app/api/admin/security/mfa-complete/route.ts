import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthSessionId } from "@/lib/auth/security";

export const runtime = "nodejs";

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

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Authentication is unavailable." }, { status: 503 });

  const [{ data: userData, error: userError }, { data: sessionData, error: sessionError }, { data: aal, error: aalError }, { data: membership, error: membershipError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getSession(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.from("current_admin_membership").select("role,is_active").maybeSingle()
  ]);

  if (userError || !userData.user || sessionError || !sessionData.session ||
      aalError || aal?.currentLevel !== "aal2" ||
      membershipError || membership?.role !== "super_admin" || !membership.is_active) {
    return NextResponse.json({ error: "Verified Super Admin authentication is required." }, { status: 403 });
  }

  const sessionId = getAuthSessionId(sessionData.session.access_token);
  if (!sessionId) return NextResponse.json({ error: "The verified session could not be identified." }, { status: 503 });

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.from("auth_login_sessions").update({
    authentication_level: "aal2",
    last_seen_at: new Date().toISOString()
  }).eq("deployment_environment", environment)
    .eq("session_id", sessionId).eq("user_id", userData.user.id).eq("status", "active");

  if (error) {
    console.error("[admin/security/mfa-complete] Could not update session assurance.", error.code);
    return NextResponse.json({ error: "The verified session could not be recorded." }, { status: 503 });
  }
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
