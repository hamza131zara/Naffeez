import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function recordAdminAudit(input: {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}) {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("admin_record_audit_event", {
    p_actor_id: input.actorId,
    p_action: input.action,
    p_entity_type: input.entityType,
    p_entity_id: input.entityId ?? null,
    p_before_json: input.before ?? null,
    p_after_json: input.after ?? null
  });

  if (error) {
    console.error("[admin/audit] Audit event failed", { action: input.action, entityType: input.entityType, code: error.code });
    throw new Error("The change could not be audited, so it was not reported as complete.");
  }
}
