"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function AdminTotpVerify() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!/^\d{6,8}$/.test(code.trim())) { setError("Enter the current authenticator code."); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("Authentication is temporarily unavailable."); return; }
    setBusy(true);
    try {
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      const factor = factors.totp.find((item) => item.status === "verified");
      if (!factor) { router.replace("/admin/security/setup"); return; }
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
      setError("The code was not accepted. Enter the newest code from your authenticator app.");
      setCode("");
    } finally { setBusy(false); }
  }

  return <section className="auth-card admin-mfa-card">
    <p className="eyebrow">SUPER ADMIN · SECOND FACTOR</p>
    <h1>Verify it’s you</h1>
    <p className="auth-card__intro">Enter the current code from your enrolled authenticator app to open the Super Admin workspace.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>Authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} autoFocus required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} /></label>
      {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
      <button className="button button--primary auth-submit" disabled={busy || !/^\d{6,8}$/.test(code)}>{busy ? "Verifying…" : "Verify and continue"}</button>
    </form>
    <p className="auth-switch"><Link href="/admin/login">Return to administrator sign in</Link></p>
  </section>;
}
