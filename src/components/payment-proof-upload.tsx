"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { submitCheckoutPaymentProof } from "@/app/checkout/actions";

export function PaymentProofUpload({ userId, orderId }: { userId: string; orderId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [storagePath, setStoragePath] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploaded, setUploaded] = useState(false);

  async function uploadReceipt() {
    setError("");
    setUploaded(false);
    if (!file) {
      setError("Choose a JPG, PNG or PDF receipt first.");
      return;
    }
    if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type) ||
        file.size < 1 || file.size > 5 * 1024 * 1024) {
      setError("Receipt must be a JPG, PNG or PDF file up to 5 MB.");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("The secure payment upload service is not configured.");
      return;
    }

    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "pdf";
    const path = userId + "/" + orderId + "/" + crypto.randomUUID() + "." + extension;

    setBusy(true);
    const { error: uploadError } = await supabase.storage
      .from("payment-proofs")
      .upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);

    if (uploadError) {
      setError("We could not upload the receipt. Check your connection or payment hold and try again.");
      return;
    }

    setStoragePath(path);
    setUploaded(true);
  }

  return <section className="payment-proof-panel">
    <p className="eyebrow">PAYMENT RECEIPT</p>
    <h3>Send your transfer proof</h3>
    <p>Your screenshot is normally submitted with your order during checkout. Use this secure upload only if the original receipt upload needs to be completed or replaced. Files remain private and are visible only to authorized Naffeez staff.</p>
    <label className="checkout-field">
      <span>Receipt file · JPG, PNG or PDF · up to 5 MB</span>
      <input
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        onChange={(event) => {
          setFile(event.target.files?.[0] || null);
          setStoragePath("");
          setUploaded(false);
          setError("");
        }}
      />
    </label>
    <label className="checkout-field">
      <span>Bank / Easypaisa transaction reference (optional)</span>
      <input
        maxLength={120}
        value={reference}
        onChange={(event) => setReference(event.target.value)}
        placeholder="Enter the transaction ID"
      />
    </label>
    <button className="button button--secondary" type="button" onClick={uploadReceipt} disabled={busy || !file}>
      {busy ? "Uploading receipt…" : "Upload receipt securely"}
    </button>
    {error && <p className="auth-message auth-message--error" role="alert">{error}</p>}
    {uploaded && <form action={submitCheckoutPaymentProof} className="payment-proof-submit">
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="storage_path" value={storagePath} />
      <input type="hidden" name="customer_reference" value={reference} />
      <p className="auth-message auth-message--success" role="status">
        Receipt uploaded privately. Submit it to send it to Naffeez for review.
      </p>
      <button className="button button--primary" type="submit">Submit receipt for review</button>
    </form>}
  </section>;
}
