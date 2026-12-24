import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/migrations/20261215061006_staging_only_invoice_notification_trigger.sql", import.meta.url),
  "utf8"
);

test("new invoice and notification event trigger exits for every non-Staging environment", () => {
  assert.match(migration, /if v_order\.deployment_environment <> 'staging' then[\s\S]*?return new;/);
  assert.match(migration, /shared by Staging and Production/);
  assert.match(migration, /invoice\/outbox event automation Staging-only/);
});
