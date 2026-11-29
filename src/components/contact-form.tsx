"use client";

import { useState, type FormEvent } from "react";

type FormStatus = { kind: "idle" | "success" | "error"; message: string };

export function ContactForm() {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<FormStatus>({ kind: "idle", message: "" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setStatus({ kind: "idle", message: "" });

    const payload = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      subject: String(data.get("subject") ?? ""),
      orderReference: String(data.get("orderReference") ?? ""),
      message: String(data.get("message") ?? ""),
      website: String(data.get("website") ?? "")
    };

    try {
      const response = await fetch("/api/support/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json() as { error?: string; success?: boolean };
      if (!response.ok || !result.success) {
        setStatus({ kind: "error", message: result.error || "We couldn't send your message. Please use WhatsApp or email support." });
        return;
      }
      form.reset();
      setStatus({ kind: "success", message: "Thank you. Your message has been sent to Naffeez Support." });
    } catch {
      setStatus({ kind: "error", message: "A network issue prevented delivery. Please use WhatsApp or email support." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="contact-form" onSubmit={submit}>
      <div>
        <p className="eyebrow">SEND A MESSAGE</p>
        <h2>How can we help?</h2>
      </div>
      <div className="contact-form__row">
        <label>Your name
          <input name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Full name" />
        </label>
        <label>Email address
          <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" />
        </label>
      </div>
      <label>What do you need help with?
        <select name="subject" required defaultValue="">
          <option value="" disabled>Select a topic</option>
          <option value="Product question">Product question</option>
          <option value="Order support">Order support</option>
          <option value="Website issue">Website issue</option>
          <option value="Payment enquiry">Payment enquiry</option>
          <option value="Other">Other</option>
        </select>
      </label>
      <label>Order reference <span className="form-note">(optional)</span>
        <input name="orderReference" maxLength={60} placeholder="Enter an order or invoice reference, if available" />
      </label>
      <label>Message
        <textarea name="message" required minLength={10} maxLength={4000} rows={6} placeholder="Tell us what happened or what you would like to know." />
      </label>
      <label className="contact-form__honeypot" aria-hidden="true">
        Leave this field empty
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <p className="contact-form__hint">Please do not include passwords, card numbers or other sensitive payment credentials.</p>
      <button className="button button--primary" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send to Naffeez Support"}
      </button>
      {status.message && (
        <p className={"contact-form__status" + (status.kind === "success" ? " contact-form__status--success" : status.kind === "error" ? " contact-form__status--error" : "")} role="status" aria-live="polite">
          {status.message}
        </p>
      )}
    </form>
  );
}
