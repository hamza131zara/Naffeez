import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });
  const { data: userData } = await supabase.auth.getUser();
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  const sessionId = accessToken ? (() => {
    try {
      const payload = accessToken.split(".")[1];
      if (!payload) return null;
      const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
      const claim = JSON.parse(atob(normalized)) as { session_id?: unknown };
      return typeof claim.session_id === "string" ? claim.session_id : null;
    } catch { return null; }
  })() : null;
  const adminKey = process.env.SUPABASE_SECRET_KEY;
  if (userData.user && sessionId && adminKey) {
    const configured = process.env.NAFFEEZ_DEPLOYMENT_ENV?.trim().toLowerCase();
    const host = request.nextUrl.hostname.toLowerCase();
    const environment = configured === "staging" || configured === "production"
      ? configured
      : host.includes("staging") || host === "localhost" || host === "127.0.0.1" ? "staging" : "production";
    const query = new URLSearchParams({
      deployment_environment: "eq." + environment,
      session_id: "eq." + sessionId,
      user_id: "eq." + userData.user.id,
      status: "eq.active"
    });
    try {
      await fetch(url + "/rest/v1/auth_login_sessions?" + query.toString(), {
        method: "PATCH",
        headers: {
          apikey: adminKey,
          Authorization: "Bearer " + adminKey,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({ last_seen_at: new Date().toISOString() }),
        cache: "no-store",
        signal: AbortSignal.timeout(1800)
      });
    } catch {
      // Session activity is best-effort; authentication and authorization do not depend on this write.
    }
  }
  return response;
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/auth/:path*"]
};
