import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Render terminates public HTTPS and forwards the original host/protocol.
 * NextRequest.nextUrl may describe the internal hop, so compare Origin with
 * the trusted proxy-forwarded public origin when those headers are present.
 */
function hasValidRequestOrigin(request: NextRequest): boolean {
  const rawOrigin = request.headers.get("origin");
  if (!rawOrigin) return false;

  let origin: URL;
  try {
    origin = new URL(rawOrigin);
  } catch {
    return false;
  }

  if (origin.username || origin.password || !["https:", "http:"].includes(origin.protocol)) {
    return false;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const expectedHost = (forwardedHost || request.headers.get("host") || "").toLowerCase();
  if (!expectedHost || origin.host.toLowerCase() !== expectedHost) return false;

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const expectedProtocol = forwardedProto
    ? forwardedProto + ":"
    : origin.hostname === "localhost" || origin.hostname === "127.0.0.1"
      ? "http:"
      : "https:";

  return origin.protocol === expectedProtocol;
}

export async function POST(request: NextRequest) {
  if (!hasValidRequestOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const ownerEmail = process.env.NAFFEEZ_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || !process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ error: "The one-time owner bootstrap is not configured." }, { status: 503 });
  }

  const sessionClient = await createSupabaseServerClient();
  if (!sessionClient) return NextResponse.json({ error: "Authentication is not configured." }, { status: 503 });

  const { data: authData, error: authError } = await sessionClient.auth.getUser();
  const user = authData.user;
  if (authError || !user?.email || user.email.toLowerCase() !== ownerEmail || !user.email_confirmed_at) {
    return NextResponse.json({ error: "Only the owner email with a confirmed sign-in can initialize Super Admin." }, { status: 403 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.rpc("bootstrap_first_super_admin", { target_user_id: user.id });
    if (error) {
      if (/already exists|already active/i.test(error.message)) {
        return NextResponse.json({ error: "A Super Admin has already been initialized. Bootstrap is permanently closed." }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ message: "The first Super Admin membership has been created." });
  } catch {
    console.error("[admin/bootstrap] Super Admin bootstrap failed.");
    return NextResponse.json({ error: "The server could not complete the secure bootstrap. Review the server configuration and try again." }, { status: 500 });
  }
}
