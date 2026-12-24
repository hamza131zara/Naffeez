"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function PasswordRecoveryForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("Account services are not configured yet."); return; }
    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: window.location.origin + "/auth/callback?next=%2Faccount%2Freset-password"
      });
      if (resetError) throw resetError;
      setMessage("When an account exists for this address, a password-reset link will be sent.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not request a reset link.");
    } finally { setBusy(false); }
  }

  return <section className="auth-card">
    <p className="eyebrow">ACCOUNT RECOVERY</p><h1>Reset your password</h1>
    <p className="auth-card__intro">Enter the email address registered to your Naffeez account.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>Email address<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
      {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
      <button className="button button--primary auth-submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
    </form>
    <p className="auth-switch"><Link href="/account/login">Back to sign in</Link></p>
  </section>;
}

export function PasswordUpdateForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage("");
    if (password.length < 8) { setError("Use a password with at least 8 characters."); return; }
    if (password !== confirmPassword) { setError("The password confirmation does not match."); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("Account services are not configured yet."); return; }
    setBusy(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw new Error("This reset link is missing or has expired. Request a new one.");
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      try {
        await fetch("/api/account/recovery/complete", { method: "POST", cache: "no-store" });
      } catch {
        // Password update is complete; support can reconcile an unavailable ticket update.
      }
      await supabase.auth.signOut({ scope: "global" });
      setMessage("Your password has been updated and other active sessions have been signed out. Please sign in again.");
      window.setTimeout(() => { router.replace("/account/login?reset=complete"); router.refresh(); }, 900);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not update the password.");
    } finally { setBusy(false); }
  }

  return <section className="auth-card">
    <p className="eyebrow">SECURE YOUR ACCOUNT</p><h1>Choose a new password</h1>
    <form className="auth-form" onSubmit={submit}>
      <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
      {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
      {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
      <button className="button button--primary auth-submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
    </form>
    <p className="auth-switch"><Link href="/account/login">Back to sign in</Link></p>
  </section>;
}

export function EmailChangeForm({ currentEmail }: { currentEmail: string }) {
  const [email, setEmail] = useState(currentEmail);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setError("");
    const nextEmail = email.trim().toLowerCase();
    if (!nextEmail || nextEmail === currentEmail.toLowerCase()) { setError("Enter a different email address."); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setError("Account services are not configured yet."); return; }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser(
        { email: nextEmail },
        { emailRedirectTo: window.location.origin + "/auth/callback?next=%2Faccount" }
      );
      if (updateError) throw updateError;
      setMessage("Check your new email address and follow the confirmation link to complete the change.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not request the email change.");
    } finally { setBusy(false); }
  }
  return <form className="auth-form account-email-form" onSubmit={submit}>
    <label>Account email<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
    {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
    <button className="button button--secondary" disabled={busy}>{busy ? "Requesting…" : "Request email change"}</button>
  </form>;
}
