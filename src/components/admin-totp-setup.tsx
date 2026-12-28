"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type EnrolledFactor = { id: string; qr: string; secret: string };

export function AdminTotpSetup() {
  const router = useRouter();
  const [factor, setFactor] = useState<EnrolledFactor | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function startEnrollment() {
    setBusy(true); setError("");
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("Authentication is temporarily unavailable."); setBusy(false); return; }
    try {
      const { data: existing, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) throw listError;
      const verified = existing.totp.find((item) => item.status === "verified");
      if (verified) { router.replace("/admin/security/verify"); return; }
      const unverified = existing.totp.filter((item) => item.status !== "verified");
      for (const item of unverified) await supabase.auth.mfa.unenroll({ factorId: item.id });
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Naffeez Super Admin"
      });
      if (enrollError) throw enrollError;
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not start authenticator setup.");
    } finally { setBusy(false); }
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!factor || !/^\d{6,8}$/.test(code.trim())) { setError("Enter the current code from your authenticator app."); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("Authentication is temporarily unavailable."); return; }
    setBusy(true);
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (challengeError) throw challengeError;
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId: challenge.id,
        code: code.trim()
      });
      if (verifyError) throw verifyError;
      await supabase.auth.refreshSession();
      const completed = await fetch("/api/admin/security/mfa-complete", { method: "POST", cache: "no-store" });
      if (!completed.ok) throw new Error("The verified session could not be saved. Retry the verification.");
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("That authenticator code was not accepted. Check your device clock and try the latest code.");
    } finally { setBusy(false); }
  }

  return <section className="auth-card admin-mfa-card">
    <p className="eyebrow">SUPER ADMIN · TWO-FACTOR SECURITY</p>
    <h1>Secure your administrator account</h1>
    <p className="auth-card__intro">Before the Super Admin dashboard opens, connect an authenticator app such as 1Password, Google Authenticator, Microsoft Authenticator or Authy. Your password is the first factor; the rotating authenticator code is the second.</p>
    {!factor ? <>
      <div className="admin-mfa-explainer"><strong>One-time setup</strong><span>We will show a QR code and a manual setup key. Keep the key private and do not share it with support staff.</span></div>
      <button className="button button--primary auth-submit" type="button" onClick={startEnrollment} disabled={busy}>{busy ? "Preparing…" : "Set up authenticator"}</button>
    </> : <form className="auth-form" onSubmit={verify}>
      <div className="admin-mfa-qr"><Image src={factor.qr} alt="Authenticator setup QR code" width={240} height={240} unoptimized /></div>
      <p className="auth-field-note">Scan this QR code with your authenticator app. If scanning is unavailable, enter the setup key manually.</p>
      <div className="admin-mfa-secret"><code>{factor.secret}</code><button type="button" className="text-action" onClick={async () => { await navigator.clipboard.writeText(factor.secret); setCopied(true); }}>{copied ? "Copied" : "Copy key"}</button></div>
      <label>6-digit authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} /></label>
      <button className="button button--primary auth-submit" disabled={busy || !/^\d{6,8}$/.test(code)}>{busy ? "Verifying…" : "Verify and secure dashboard"}</button>
    </form>}
    {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
  </section>;
}
