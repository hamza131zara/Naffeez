import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAuthSessionId, hashAccountIdentifier } from "@/lib/auth/security";
import { signOutOtherSessions } from "./actions";

export const metadata = { title: "Security and sessions" };

type PageProps = { searchParams: Promise<{ error?: string; revoked?: string }> };

function labelDevice(agent: string | null) {
  if (!agent) return "Unknown device";
  const browser = /Edg\//.test(agent) ? "Edge" : /Chrome\//.test(agent) ? "Chrome" : /Firefox\//.test(agent) ? "Firefox" : /Safari\//.test(agent) ? "Safari" : "Browser";
  const device = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iPhone/iPad" : /Windows/.test(agent) ? "Windows" : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "Device";
  return device + " · " + browser;
}

export default async function AccountSecurityPage({ searchParams }: PageProps) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login");
  const [{ data: userData, error }, { data: currentSession }, messages] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getSession(),
    searchParams
  ]);
  if (error || !userData.user) redirect("/account/login");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const accountKeyHash = hashAccountIdentifier(userData.user.email || "");
  const [{ data: sessions, error: sessionsError }, { data: loginEvents, error: eventsError }] = await Promise.all([
    admin.from("auth_login_sessions")
    .select("session_id,user_agent,authentication_level,status,created_at,last_seen_at,expires_at,ended_at,end_reason")
    .eq("deployment_environment", environment)
    .eq("user_id", userData.user.id)
    .order("last_seen_at", { ascending: false })
    .limit(25),
    admin.from("auth_login_events").select("outcome,failure_reason,user_agent,created_at")
      .eq("deployment_environment", environment).eq("account_key_hash", accountKeyHash)
      .order("created_at", { ascending: false }).limit(25)
  ]);
  const currentId = currentSession.session ? getAuthSessionId(currentSession.session.access_token) : null;
  const otherActive = (sessions || []).some((item) => item.status === "active" && item.session_id !== currentId);

  return <div className="container page-section account-page">
    <div className="account-heading"><div><p className="eyebrow">YOUR NAFFEEZ ACCOUNT</p><h1>Security & sessions</h1>
      <p>Review sign-in sessions recorded by Naffeez on this device and browser.</p></div>
      <Link className="button button--secondary" href="/account">Back to account</Link>
    </div>
    {messages.revoked && <p className="auth-message auth-message--success" role="status">Other active sessions have been signed out.</p>}
    {messages.error && <p className="auth-message auth-message--error" role="alert">We could not sign out other sessions. Please retry.</p>}
    <section className="account-panel">
      <p className="eyebrow">SIGN-IN HISTORY</p><h2>Recent login attempts</h2>
      <p className="account-muted">Successful sign-ins and failed password attempts are recorded without storing passwords or raw IP addresses.</p>
      {eventsError && <p className="auth-message auth-message--error">Login history could not be loaded.</p>}
      {(loginEvents || []).length ? <div className="account-session-list">{(loginEvents || []).map((item, index) => <article className="account-session-card" key={item.created_at + "-" + index}>
        <strong>{item.outcome.replaceAll("_", " ")}</strong>
        <small>{new Date(item.created_at).toLocaleString("en-PK")}</small>
        {item.failure_reason && <small>{item.failure_reason.replaceAll("_", " ")}</small>}
        {item.user_agent && <small>{labelDevice(item.user_agent)}</small>}
      </article>)}</div> : <p className="account-muted">No sign-in attempts are recorded for this email yet.</p>}
    </section>
    <section className="account-panel">
      <p className="eyebrow">ACTIVE SESSIONS</p><h2>Where you are signed in</h2>
      <p className="account-muted">Session history is recorded when you sign in through the Naffeez website. It may not show sessions created through third-party integrations or direct Supabase Auth clients.</p>
      {sessionsError && <p className="auth-message auth-message--error">Session history could not be loaded.</p>}
      {(sessions || []).length ? <div className="account-session-list">{(sessions || []).map((item) => {
        const isCurrent = item.session_id === currentId;
        return <article className="account-session-card" key={item.session_id}>
          <div><strong>{labelDevice(item.user_agent)}</strong>{isCurrent && <span className="address-default">THIS DEVICE</span>}</div>
          <p>{item.status.replaceAll("_", " ")} · {item.authentication_level.toUpperCase()}</p>
          <small>Signed in: {new Date(item.created_at).toLocaleString("en-PK")}</small>
          <small>Last recorded activity: {new Date(item.last_seen_at).toLocaleString("en-PK")}</small>
          {item.ended_at && <small>Ended: {new Date(item.ended_at).toLocaleString("en-PK")} {item.end_reason ? "· " + item.end_reason.replaceAll("_", " ") : ""}</small>}
        </article>;
      })}</div> : <p className="account-muted">No website session history is recorded yet. Sign out and sign in again to start tracking this session.</p>}
      <form action={signOutOtherSessions} className="account-security-actions">
        <button className="button button--secondary" type="submit" disabled={!otherActive}>Sign out other devices</button>
      </form>
    </section>
    <p className="account-footnote">Naffeez does not store passwords or raw IP addresses in this history. Device details are based on the browser&apos;s user-agent string.</p>
  </div>;
}
