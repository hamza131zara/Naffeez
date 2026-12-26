import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/supabase/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await requireAdminPermission("invoices.manage");
  return NextResponse.json(
    { error: "Template previews have been retired. Open a real order to print or download its invoice." },
    { status: 410, headers: { "Cache-Control": "no-store" } }
  );
}
