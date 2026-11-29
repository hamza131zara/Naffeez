"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AdminBootstrapPanel({ ownerEmail, configured }: { ownerEmail: string; configured: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function bootstrap() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "The Super Admin setup could not be completed.");
      router.replace("/admin");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The bootstrap request failed.");
    } finally { setBusy(false); }
  }

  return <section className="auth-card">
    <p className="eyebrow">ONE-TIME OWNER SETUP</p><h1>Initialize Super Admin</h1>
    {configured
      ? <><p className="auth-card__intro">The signed-in account is {ownerEmail}. The server will verify the confirmed email and ensure no active Super Admin exists.</p>
        <button className="button button--primary auth-submit" onClick={bootstrap} disabled={busy}>{busy ? "Verifying…" : "Create the first Super Admin"}</button></>
      : <p className="auth-card__intro">Bootstrap is locked until the owner email and server-only Supabase secret are added to Render after the MVP configuration step. No admin account has been created.</p>}
    {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
  </section>;
}
