import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/supabase/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await requireAdminPermission("dispatch.manage");
  return NextResponse.json(
    { error: "Template previews have been retired. Open a real order to print its parcel label." },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
