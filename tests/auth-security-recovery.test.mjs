import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261202133000_auth_security_sessions_recovery.sql");
const loginRoute = read("src/app/api/auth/login/route.ts");
const authSecurity = read("src/lib/auth/security.ts");
const authorization = read("src/lib/supabase/authorization.ts");
const authForm = read("src/components/auth-form.tsx");
const totpSetup = read("src/components/admin-totp-setup.tsx");
const totpVerify = read("src/components/admin-totp-verify.tsx");
const recoveryRoute = read("src/app/api/account/recovery/route.ts");
const recoveryAdmin = read("src/app/admin/(protected)/account-recovery/actions.ts");
const sessionPage = read("src/app/account/security/page.tsx");
const sessionActions = read("src/app/account/security/actions.ts");
const proxy = read("src/proxy.ts");
const passwordForm = read("src/components/password-recovery-form.tsx");
const securitySettings = read("src/app/admin/(protected)/security/actions.ts");

test("Staging enables progressive account cooldown while Production remains disabled by default", () => {
  assert.match(migration, /\('staging', true, 30, 7200/);
  assert.match(migration, /\('production', false, 30, 7200/);
  assert.match(migration, /second_attempt_cooldown_seconds integer not null default 30/);
  assert.match(migration, /third_attempt_cooldown_seconds integer not null default 7200/);
  assert.match(migration, /when v_account_failures = 2 then v_settings\.second_attempt_cooldown_seconds/);
  assert.match(migration, /when v_account_failures >= 3 then v_settings\.third_attempt_cooldown_seconds/);
});

test("account throttle is device-independent and IP throttling remains separate", () => {
  assert.match(migration, /primary key \(deployment_environment, account_key_hash\)/);
  assert.match(migration, /primary key \(deployment_environment, ip_key_hash\)/);
  assert.match(migration, /auth_check_login_gate/);
  assert.match(migration, /auth_login_ip_throttles/);
  assert.match(loginRoute, /auth_check_login_gate/);
});

test("login is checked server-side and failed attempts never store passwords or raw IP addresses", () => {
  assert.match(loginRoute, /signInWithPassword/);
  assert.match(loginRoute, /auth_record_login_event/);
  assert.match(loginRoute, /retryAfterSeconds/);
  assert.match(authSecurity, /createHmac\("sha256"/);
  assert.doesNotMatch(migration, /password\s+text|raw_ip|client_ip text/i);
  assert.doesNotMatch(loginRoute, /console\.(log|error).*password/i);
});

test("login form displays server-provided cooldown and links to account recovery", () => {
  assert.match(authForm, /retryAfterSeconds/);
  assert.match(authForm, /remainingSeconds/);
  assert.match(authForm, /account\/recovery/);
  assert.match(authForm, /api\/auth\/login/);
});

test("Super Admin requires a verified TOTP factor and aal2 at the server boundary", () => {
  assert.match(authorization, /role === "super_admin"/);
  assert.match(authorization, /listFactors\(\)/);
  assert.match(authorization, /factor\.status === "verified"/);
  assert.match(authorization, /getAuthenticatorAssuranceLevel\(\)/);
  assert.match(authorization, /assurance\?\.currentLevel !== "aal2"/);
  assert.match(authorization, /admin\/security\/setup/);
  assert.match(authorization, /admin\/security\/verify/);
  assert.match(totpSetup, /mfa\.enroll/);
  assert.match(totpSetup, /mfa\.verify/);
  assert.match(totpVerify, /mfa\.challenge/);
  assert.match(totpVerify, /mfa\.verify/);
});

test("Turnstile verification is server-verified and does not replace MFA", () => {
  assert.match(loginRoute, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);
  assert.match(loginRoute, /require_admin_turnstile/);
  assert.match(securitySettings, /requireAdminTurnstile/);
  assert.match(securitySettings, /TURNSTILE_SECRET_KEY/);
});

test("customer recovery request is private and does not reveal whether an account exists", () => {
  assert.match(recoveryRoute, /auth_check_recovery_gate/);
  assert.match(recoveryRoute, /account_recovery_requests/);
  assert.match(recoveryRoute, /registered_email/);
  assert.match(recoveryRoute, /request_ip_hash/);
  assert.doesNotMatch(recoveryRoute, /auth\.admin\.(getUserById|listUsers)|\.from\("auth\.users"\)/);
  assert.match(recoveryRoute, /does not reveal whether an account exists/);
  assert.match(migration, /status text not null default 'submitted'/);
});

test("support approval sends a reset link, never sets a customer password", () => {
  assert.match(recoveryAdmin, /resetPasswordForEmail/);
  assert.match(recoveryAdmin, /registered_email/);
  assert.doesNotMatch(recoveryAdmin, /updateUserById|password\s*:/);
  assert.match(recoveryAdmin, /recordAdminAudit/);
});

test("session history uses JWT session_id and supports revoking other sessions", () => {
  assert.match(authSecurity, /session_id/);
  assert.match(sessionPage, /auth_login_sessions/);
  assert.match(sessionPage, /auth_login_events/);
  assert.match(sessionActions, /signOut\(\{ scope: "others" \}\)/);
  assert.match(sessionActions, /status: "revoked"/);
  assert.match(proxy, /last_seen_at/);
});

test("password reset signs out all sessions and completes approved recovery tickets", () => {
  assert.match(passwordForm, /api\/account\/recovery\/complete/);
  assert.match(passwordForm, /signOut\(\{ scope: "global" \}\)/);
});

test("auth security data is service-role only and admin memberships warning policy is removed", () => {
  assert.match(migration, /enable row level security/);
  assert.match(migration, /from public, anon, authenticated/);
  assert.match(migration, /to service_role/);
  assert.match(migration, /drop policy if exists "No direct client access to admin memberships"/);
  assert.equal((migration.match(/create or replace function/g) || []).length, 3);
});

test("Super Admin is the only role allowed to update environment-specific authentication controls", () => {
  assert.match(securitySettings, /role !== "super_admin"/);
  assert.match(securitySettings, /getDeploymentEnvironment\(\)/);
  assert.match(securitySettings, /recordAdminAudit/);
});
