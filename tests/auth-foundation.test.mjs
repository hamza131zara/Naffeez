import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261129065459_customer_auth_admin_foundation.sql");
const bootstrapMigration = read("supabase/migrations/20261129070016_admin_bootstrap_service_function.sql");
const browser = read("src/lib/supabase/browser.ts");
const proxy = read("src/proxy.ts");
const authForm = read("src/components/auth-form.tsx");
const adminApi = read("src/app/api/admin/bootstrap/route.ts");
const adminAuth = read("src/lib/supabase/authorization.ts");
const accountActions = read("src/app/account/actions.ts");

test("customer profile and address records are owned by auth.users and protected by RLS", () => {
  assert.match(migration, /customer_profiles[\s\S]*?references auth\.users\(id\) on delete cascade/);
  assert.match(migration, /customer_addresses[\s\S]*?user_id uuid not null references auth\.users\(id\) on delete cascade/);
  assert.match(migration, /alter table public\.customer_profiles enable row level security/);
  assert.match(migration, /alter table public\.customer_addresses enable row level security/);
  assert.match(migration, /using \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(migration, /with check \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(migration, /grant select, insert, update, delete on table public\.customer_addresses to authenticated/);
});

test("customer profile trigger reads only profile details and never grants a staff role", () => {
  assert.match(migration, /after insert on auth\.users/);
  assert.match(migration, /new\.raw_user_meta_data ->> 'full_name'/);
  assert.match(migration, /new\.raw_user_meta_data ->> 'phone'/);
  assert.doesNotMatch(migration, /raw_user_meta_data[^;]*(admin|super_admin|role)/i);
  assert.match(authForm, /data: \{ full_name: fullName\.trim\(\), phone: phone\.trim\(\) \}/);
});

test("browser authentication uses only the public Supabase publishable key", () => {
  assert.match(browser, /createBrowserClient<Database>/);
  assert.match(browser, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  assert.doesNotMatch(browser, /SUPABASE_SECRET_KEY|service_role/i);
});

test("session refresh is limited to account, admin and auth routes", () => {
  assert.match(proxy, /await supabase\.auth\.getUser\(\)/);
  assert.match(proxy, /matcher: \["\/account\/:path\*", "\/admin\/:path\*", "\/auth\/:path\*"\]/);
});

test("first Super Admin bootstrap requires confirmed owner email and calls only the server RPC", () => {
  assert.match(adminApi, /NAFFEEZ_SUPER_ADMIN_EMAIL/);
  assert.match(adminApi, /user\.email_confirmed_at/);
  assert.match(adminApi, /SUPABASE_SECRET_KEY/);
  assert.match(adminApi, /admin\.rpc\("bootstrap_first_super_admin"/);
  assert.doesNotMatch(adminApi, /\.schema\("private"\)/);
  assert.match(bootstrapMigration, /security definer/);
  assert.match(bootstrapMigration, /revoke all on function public\.bootstrap_first_super_admin\(uuid\) from public, anon, authenticated/);
  assert.match(bootstrapMigration, /grant execute on function public\.bootstrap_first_super_admin\(uuid\) to service_role/);
  assert.match(bootstrapMigration, /insert into private\.audit_events/);
});

test("protected admin pages check a live membership, never user-editable role metadata", () => {
  assert.match(adminAuth, /supabase\.auth\.getUser\(\)/);
  assert.match(adminAuth, /current_admin_membership/);
  assert.match(adminAuth, /redirect\("\/admin\/no-access"\)/);
  assert.doesNotMatch(adminAuth, /user_metadata.*role|raw_user_meta_data/i);
  assert.match(migration, /admin_memberships_single_active_super_admin_idx/);
  assert.match(migration, /role in \('super_admin', 'admin', 'fulfillment', 'content_manager'\)/);
});

test("customer write actions derive ownership from the verified server session", () => {
  assert.match(accountActions, /supabase\.auth\.getUser\(\)/);
  assert.match(accountActions, /user_id: user\.id/);
  assert.match(accountActions, /\.eq\("user_id", user\.id\)/);
});

test("owner bootstrap validates the public origin behind the Render reverse proxy", () => {
  assert.ok(adminApi.includes("function hasValidRequestOrigin(request: NextRequest)"));
  assert.ok(adminApi.includes('"https://naffeez-staging.onrender.com"'));
  assert.ok(adminApi.includes("x-forwarded-host"));
  assert.ok(adminApi.includes("x-forwarded-proto"));
  assert.ok(adminApi.includes("if (!hasValidRequestOrigin(request))"));
  assert.ok(!adminApi.includes("origin !== request.nextUrl.origin"));
});
