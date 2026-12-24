import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { dispatchNotificationOutbox } from "@/lib/notifications/dispatch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorised(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    request.headers.get("x-cron-secret")?.trim() || "";
  const left = Buffer.from(secret);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}

function environmentFor(request: NextRequest): "staging" | "production" {
  const configured = process.env.NAFFEEZ_DEPLOYMENT_ENV?.trim().toLowerCase();
  if (configured === "staging" || configured === "production") return configured;
  const host = (request.headers.get("x-forwarded-host") || request.nextUrl.hostname).toLowerCase();
  return host.includes("staging") ? "staging" : "production";
}

async function run(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const environment = environmentFor(request);
  const admin = createSupabaseAdminClient();

  const { data: released, error: releaseError } = await admin.rpc("release_expired_checkout_reservations", {
    p_environment: environment
  });
  if (releaseError) {
    console.error("[maintenance] Reservation cleanup failed", { code: releaseError.code });
  }

  const notificationResult = await dispatchNotificationOutbox(environment, request.nextUrl.origin, 20);
  const successful = !releaseError;
  return NextResponse.json({
    environment,
    reservationCleanup: successful ? { released: Number(released || 0), status: "ok" } : { status: "error" },
    notifications: notificationResult,
    status: successful ? "ok" : "partial"
  }, { status: successful ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) { return run(request); }
export async function POST(request: NextRequest) { return run(request); }
