import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { getAuthSessionId } from "@/lib/auth/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
  if (!supabase) return NextResponse.json({ error: "Account services are unavailable." }, { status: 503 });
  const [{ data: data, error }, { data: sessionData }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getSession()
  ]);
  if (error || !data.user?.email || !sessionData.session) return NextResponse.json({ error: "Sign-in is required." }, { status: 401 });

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error: sessionUpdateError } = await admin.from("auth_login_sessions").update({
    status: "revoked",
    ended_at: new Date().toISOString(),
    end_reason: "password_reset"
  }).eq("deployment_environment", environment).eq("user_id", data.user.id).eq("status", "active");
  if (sessionUpdateError) {
    console.error("[account/recovery/complete] Could not update session history.", sessionUpdateError.code);
    return NextResponse.json({ error: "Password updated; session history needs reconciliation." }, { status: 503 });
  }

  const { error: updateError } = await admin.from("account_recovery_requests").update({
    status: "completed",
    updated_at: new Date().toISOString()
  }).eq("deployment_environment", environment)
    .eq("registered_email", data.user.email.toLowerCase())
    .eq("status", "approved");

  if (updateError) {
    console.error("[account/recovery/complete] Could not complete recovery ticket.", updateError.code);
    return NextResponse.json({ error: "Password updated; support case status will need manual reconciliation." }, { status: 503 });
  }
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
