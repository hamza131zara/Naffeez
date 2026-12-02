import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdmin } from "@/lib/supabase/authorization";
import { updateAuthSecuritySettings } from "./actions";

export const metadata = { title: "Authentication security" };
type PageProps = { searchParams: Promise<{ error?: string; updated?: string }> };

export default async function AdminSecuritySettingsPage({ searchParams }: PageProps) {
  const { role } = await requireAdmin();
  if (role !== "super_admin") redirect("/admin/no-access");
  const [environment, params] = await Promise.all([getDeploymentEnvironment(), searchParams]);
  const admin = createSupabaseAdminClient();
  const { data: settings, error } = await admin.from("auth_security_settings")
    .select("*").eq("deployment_environment", environment).maybeSingle();
  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">SUPER ADMIN · SECURITY</p><h1>Authentication security</h1>
      <p>Configure login cooldowns, request-rate protection and human verification for this deployment environment.</p></div>
      <span className="admin-role-pill">{environment}</span></header>
    {params.updated && <p className="auth-message auth-message--success" role="status">Security settings saved and audited.</p>}
    {params.error && <p className="auth-message auth-message--error" role="alert">{params.error === "captcha-config" ? "Configure both Turnstile environment keys in Render before enabling human verification." : "Security settings could not be saved. Review the values and try again."}</p>}
    {error || !settings ? <p className="auth-message auth-message--error">The security settings could not be loaded.</p> : <form action={updateAuthSecuritySettings} className="admin-settings-panel admin-form-grid">
      <div className="admin-panel-heading admin-field--wide"><div><p className="eyebrow">LOGIN ATTEMPT POLICY</p><h2>Progressive cooldowns</h2>
        <p>Second failed password attempt triggers the first cooldown. The next failed attempt after the cooldown triggers the longer restriction.</p></div></div>
      <label className="admin-checkbox admin-field--wide"><input type="checkbox" name="loginProtectionEnabled" defaultChecked={settings.login_protection_enabled} /> Enable server-side login protection in {environment}</label>
      <label className="admin-field"><span>Second failed attempt · cooldown (seconds)</span><input type="number" name="secondAttemptCooldownSeconds" min="1" max="3600" required defaultValue={settings.second_attempt_cooldown_seconds} /></label>
      <label className="admin-field"><span>Third and later failed attempts · cooldown (seconds)</span><input type="number" name="thirdAttemptCooldownSeconds" min="60" max="86400" required defaultValue={settings.third_attempt_cooldown_seconds} /></label>
      <label className="admin-field"><span>IP failures before network cooldown</span><input type="number" name="ipAttemptLimit" min="3" max="1000" required defaultValue={settings.ip_attempt_limit} /></label>
      <label className="admin-field"><span>IP counting window (seconds)</span><input type="number" name="ipWindowSeconds" min="60" max="86400" required defaultValue={settings.ip_window_seconds} /></label>
      <label className="admin-field"><span>IP cooldown (seconds)</span><input type="number" name="ipBlockSeconds" min="60" max="86400" required defaultValue={settings.ip_block_seconds} /></label>
      <label className="admin-field"><span>Session history retention (days)</span><input type="number" name="sessionHistoryDays" min="7" max="365" required defaultValue={settings.session_history_days} /></label>
      <div className="admin-panel-heading admin-field--wide"><div><p className="eyebrow">HUMAN VERIFICATION</p><h2>Abuse protection</h2>
        <p>Cloudflare Turnstile is verified server-side. Both site and secret keys must be configured in Render before enabling these checks.</p></div></div>
      <label className="admin-checkbox admin-field--wide"><input type="checkbox" name="requireAdminTurnstile" defaultChecked={settings.require_admin_turnstile} /> Require human verification for Super Admin login</label>
      <label className="admin-checkbox admin-field--wide"><input type="checkbox" name="requireRecoveryTurnstile" defaultChecked={settings.require_recovery_turnstile} /> Require human verification for account recovery requests</label>
      <p className="form-note admin-field--wide">Super Admin authenticator-based MFA is mandatory and is enforced separately from these settings. Disabling login protection here does not bypass that requirement.</p>
      <button className="button button--primary" type="submit">Save security settings</button>
    </form>}
  </div>;
}
