"use client";

import { useActionState } from "react";
import { createGiftCard, type GiftCardCreateState } from "@/app/admin/(protected)/promotions/actions";

const initialState: GiftCardCreateState = { status: "idle", message: "" };

export function AdminGiftCardCreator() {
  const [state, action, pending] = useActionState(createGiftCard, initialState);
  return <section className="admin-settings-panel">
    <div className="admin-panel-heading">
      <div>
        <p className="eyebrow">STORED VALUE</p>
        <h2>Issue a gift card</h2>
        <p>Gift cards hold a PKR balance. They are separate from percentage voucher campaigns.</p>
      </div>
    </div>
    <form action={action} className="admin-form-grid">
      <label className="admin-field">
        <span>Initial balance (PKR)</span>
        <input name="initial_balance" type="number" min="1" step="0.01" required placeholder="e.g. 5000" />
      </label>
      <label className="admin-field">
        <span>Recipient email (optional)</span>
        <input name="recipient_email" type="email" maxLength={254} placeholder="recipient@example.com" />
      </label>
      <label className="admin-field">
        <span>Expiry date (optional)</span>
        <input name="expires_at" type="datetime-local" />
      </label>
      <button className="button button--primary" type="submit" disabled={pending}>
        {pending ? "Issuing…" : "Issue gift card"}
      </button>
    </form>
    {state.status === "error" && <p className="auth-message auth-message--error" role="alert">{state.message}</p>}
    {state.status === "success" && <div className="gift-card-issued" role="status">
      <p className="auth-message auth-message--success">{state.message}</p>
      <strong className="gift-card-issued__code">{state.code}</strong>
      <button
        className="button button--secondary"
        type="button"
        onClick={() => navigator.clipboard.writeText(state.code || "")}
      >Copy gift-card code</button>
    </div>}
  </section>;
}
