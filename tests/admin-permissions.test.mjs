import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const permissions = readFileSync(new URL("../src/lib/supabase/permissions.ts", import.meta.url), "utf8");

test("staff permission policy gives Super Admin critical settings and staff controls", () => {
  assert.match(permissions, /super_admin: \[[\s\S]*?"payments\.settings"[\s\S]*?"staff\.manage"/);
  assert.match(permissions, /admin: \[[\s\S]*?"payments\.review"/);
  assert.doesNotMatch(permissions.slice(permissions.indexOf("\n  admin: ["), permissions.indexOf("\n  fulfillment: [")), /"payments\.settings"|"staff\.manage"/);
});

test("fulfillment staff can dispatch orders without payment settings or staff management", () => {
  const fulfillment = permissions.slice(permissions.indexOf("\n  fulfillment: ["), permissions.indexOf("\n  content_manager: ["));
  assert.match(fulfillment, /"orders\.fulfill"/);
  assert.match(fulfillment, /"dispatch\.manage"/);
  assert.doesNotMatch(fulfillment, /"payments\.settings"|"payments\.review"|"staff\.manage"/);
});

test("content managers do not receive payment, customer or staff-management permissions", () => {
  const content = permissions.slice(permissions.indexOf("\n  content_manager: ["));
  assert.match(content, /"journal\.manage"/);
  assert.match(content, /"collections\.manage"/);
  assert.doesNotMatch(content, /"payments\.settings"|"payments\.review"|"staff\.manage"|"customers\.manage"/);
});

test("route-level permission helper reuses verified admin membership", () => {
  assert.match(permissions, /await requireAdmin\(\)/);
  assert.match(permissions, /hasAdminPermission\(access\.role, permission\)/);
  assert.match(permissions, /redirect\("\/admin\/no-access"\)/);
});
