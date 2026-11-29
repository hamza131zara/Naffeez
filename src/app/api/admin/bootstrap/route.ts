import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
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
    const { data: existing, error: lookupError } = await admin.schema("private")
      .from("admin_memberships").select("user_id").eq("role", "super_admin").eq("is_active", true).limit(1).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) return NextResponse.json({ error: "A Super Admin is already active. Bootstrap is permanently closed." }, { status: 409 });

    const { error: insertError } = await admin.schema("private").from("admin_memberships")
      .insert({ user_id: user.id, role: "super_admin", is_active: true, granted_by: user.id });
    if (insertError) {
      if (insertError.code === "23505") return NextResponse.json({ error: "A Super Admin has already been initialized." }, { status: 409 });
      throw insertError;
    }

    const { error: auditError } = await admin.schema("private").from("audit_events").insert({
      actor_id: user.id, action: "admin.bootstrap", entity_type: "admin_membership",
      entity_id: user.id, after_json: { role: "super_admin", is_active: true }
    });
    if (auditError) console.error("[admin/bootstrap] Audit insert failed after successful membership creation.");
    return NextResponse.json({ message: "The first Super Admin membership has been created." });
  } catch {
    console.error("[admin/bootstrap] Super Admin bootstrap failed.");
    return NextResponse.json({ error: "The server could not complete the secure bootstrap. Review the server configuration and try again." }, { status: 500 });
  }
}
