"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { TurnstileWidget } from "@/components/turnstile-widget";

export function AccountRecoveryForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [alternateContact, setAlternateContact] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [lastPurchase, setLastPurchase] = useState("");
  const [explanation, setExplanation] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setReference("");
    setBusy(true);
    try {
      const response = await fetch("/api/account/recovery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName, email, phone, alternateContact, orderReference, lastPurchase,
          explanation, captchaToken, website: ""
        }),
        cache: "no-store"
      });
      const result = await response.json() as { error?: string; referenceCode?: string; message?: string };
      if (!response.ok) throw new Error(result.error || "We could not submit the recovery request.");
      setReference(result.referenceCode || "");
      setMessage(result.message || "Your recovery request has been received.");
      setFullName(""); setEmail(""); setPhone(""); setAlternateContact("");
      setOrderReference(""); setLastPurchase(""); setExplanation(""); setCaptchaToken("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not submit the recovery request. Please retry.");
    } finally { setBusy(false); }
  }

  return <section className="auth-card account-recovery-card">
    <p className="eyebrow">CUSTOMER SUPPORT · ACCOUNT RECOVERY</p>
    <h1>Recover your Naffeez account</h1>
    <p className="auth-card__intro">Tell our support team which account you are trying to recover. We will review the information and contact you through the details you provide. Never send a password, one-time code or recovery code.</p>
    {message ? <div className="account-recovery-result" role="status">
      <strong>Request received</strong><p>{message}</p>
      {reference && <p className="account-recovery-reference">Reference: <code>{reference}</code></p>}
      <p>Keep this reference for any follow-up with Naffeez Support. The request does not reveal whether an account exists for the email address.</p>
      <Link className="button button--primary" href="/account/login">Return to sign in</Link>
    </div> : <form className="auth-form" onSubmit={submit}>
      <label>Full name<input autoComplete="name" required minLength={2} maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
      <label>Registered account email<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label>Registered mobile / WhatsApp <span className="account-muted">(optional)</span><input type="tel" autoComplete="tel" maxLength={24} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+92 3XX XXXXXXX" /></label>
      <label>Alternate contact <span className="account-muted">(optional)</span><input maxLength={120} value={alternateContact} onChange={(event) => setAlternateContact(event.target.value)} placeholder="A reachable phone or email" /></label>
      <label>Previous order number <span className="account-muted">(optional)</span><input maxLength={80} value={orderReference} onChange={(event) => setOrderReference(event.target.value)} /></label>
      <label>Approximate last purchase <span className="account-muted">(optional)</span><input maxLength={80} value={lastPurchase} onChange={(event) => setLastPurchase(event.target.value)} placeholder="Month, year or product name" /></label>
      <label>Explain what happened<input required minLength={15} maxLength={2000} value={explanation} onChange={(event) => setExplanation(event.target.value)} placeholder="I cannot access my account because…" /></label>
      <div className="auth-human-check"><span>HUMAN VERIFICATION</span><TurnstileWidget onToken={setCaptchaToken} /></div>
      {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
      <button className="button button--primary auth-submit" disabled={busy}>{busy ? "Submitting…" : "Submit recovery request"}</button>
    </form>}
    <p className="auth-switch"><Link href="/account/login">Back to customer sign in</Link></p>
  </section>;
}
