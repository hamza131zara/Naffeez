"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useMemo, useState, useSyncExternalStore } from "react";
import { formatPKR } from "@/lib/format";
import { parseCartLines } from "@/lib/cart/cart-helpers.mjs";
import {
  previewCheckoutQuote,
  createCustomerCheckoutOrder,
  type CheckoutActionState
} from "@/app/checkout/actions";

type CartLine = {
  productId: string;
  slug: string;
  title: string;
  variantId: string;
  sizeLabel: string | null;
  colorName: string | null;
  unitPriceMinor: number;
  quantity: number;
  image: string | null;
};

type Address = {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  province: string | null;
  postal_code: string | null;
  second_phone?: string | null;
  contact_email?: string | null;
};

type PaymentMethod = {
  method_code: "cod" | "easypaisa" | "bank_transfer";
  display_name: string;
  provider_name: string | null;
  account_title: string | null;
  account_reference: string | null;
  bank_name: string | null;
  instructions: string | null;
  qrUrl: string | null;
};

const CART_KEY = "naffeez-cart-v1";
const SERVER_CART_SNAPSHOT = "__naffeez_cart_server_snapshot__";
const initialState: CheckoutActionState = { status: "idle", message: "" };

function subscribeToCart(onChange: () => void) {
  window.addEventListener("naffeez:cart-updated", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("naffeez:cart-updated", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getCartSnapshot(): string {
  try {
    return window.localStorage.getItem(CART_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerCartSnapshot() {
  return SERVER_CART_SNAPSHOT;
}

function parseCartSnapshot(snapshot: string): CartLine[] {
  if (snapshot === SERVER_CART_SNAPSHOT) return [];
  return parseCartLines(snapshot);
}

export function CheckoutForm({
  addresses,
  methods,
  idempotencyKey,
  guestMode
}: {
  addresses: Address[];
  methods: PaymentMethod[];
  idempotencyKey: string;
  guestMode: boolean;
}) {
  const cartSnapshot = useSyncExternalStore(
    subscribeToCart,
    getCartSnapshot,
    getServerCartSnapshot
  );
  const lines = useMemo(() => parseCartSnapshot(cartSnapshot), [cartSnapshot]);
  const ready = cartSnapshot !== SERVER_CART_SNAPSHOT;
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod["method_code"]>(
    methods.find((method) => method.method_code === "cod")?.method_code
      ?? methods[0]?.method_code
      ?? "cod"
  );
  const orderedMethods = useMemo(
    () => [...methods].sort((left, right) =>
      left.method_code === "cod" ? -1 : right.method_code === "cod" ? 1 : 0
    ),
    [methods]
  );
  const [voucherCode, setVoucherCode] = useState("");
  const [giftCardCode, setGiftCardCode] = useState("");
  const [paymentProofFile, setPaymentProofFile] = useState<File | null>(null);
  const [paymentReference, setPaymentReference] = useState("");
  const [guestDetails, setGuestDetails] = useState({
    recipientName: "",
    phone: "",
    secondPhone: "",
    email: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    province: "",
    postalCode: "",
    note: ""
  });
  const [previewState, previewAction, previewPending] = useActionState(
    previewCheckoutQuote,
    initialState
  );

  const itemsJson = useMemo(
    () => JSON.stringify(lines.map((line) => ({
      variant_id: line.variantId,
      quantity: line.quantity
    }))),
    [lines]
  );

  const guestDetailsFingerprint = guestMode ? JSON.stringify(guestDetails) : "";
  const quoteFingerprint = useMemo(
    () => [
      itemsJson,
      guestMode ? guestDetailsFingerprint : addressId,
      paymentMethod,
      voucherCode.trim().toUpperCase(),
      giftCardCode.trim().toUpperCase()
    ].join("|"),
    [itemsJson, guestMode, guestDetailsFingerprint, addressId, paymentMethod, voucherCode, giftCardCode]
  );

  const isValidGuestPhone = (value: string) =>
    /^[+0-9() .-]{7,24}$/.test(value) && value.replace(/\D/g, "").length >= 7;
  const guestDetailsValid = !guestMode || (
    guestDetails.recipientName.trim().length >= 2 &&
    isValidGuestPhone(guestDetails.phone.trim()) &&
    (!guestDetails.secondPhone.trim() || isValidGuestPhone(guestDetails.secondPhone.trim())) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestDetails.email.trim()) &&
    guestDetails.addressLine1.trim().length >= 5 &&
    guestDetails.city.trim().length >= 2 &&
    /^\d{5}$/.test(guestDetails.postalCode.trim()) &&
    guestDetails.note.length <= 500
  );
  const canVerify = guestMode ? guestDetailsValid : Boolean(addressId);

  function updateGuestDetail(field: keyof typeof guestDetails, value: string) {
    setGuestDetails((current) => ({ ...current, [field]: value }));
  }

  const quoteIsCurrent =
    previewState.status === "success" &&
    previewState.fingerprint === quoteFingerprint;

  const selectedMethod = methods.find((method) => method.method_code === paymentMethod);
  const proofRequired = quoteIsCurrent && Boolean(
    previewState.quote &&
    previewState.quote.total_minor > 0 &&
    previewState.quote.payment_method_code !== "cod" &&
    previewState.quote.payment_method_code !== "gift_card"
  );

  function saveCart(next: CartLine[]) {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("naffeez:cart-updated"));
    } catch {
      // The server still performs authoritative validation; storage is only the local bag.
    }
  }

  function updateQuantity(variantId: string, quantity: number) {
    saveCart(lines.map((line) => line.variantId === variantId
      ? { ...line, quantity: Math.max(1, Math.min(10, quantity)) }
      : line
    ));
  }

  function removeLine(variantId: string) {
    saveCart(lines.filter((line) => line.variantId !== variantId));
  }

  if (!ready) return <div className="loading-panel" aria-live="polite">Loading your bag…</div>;

  if (!lines.length) {
    return <div className="empty-state">
      <p className="eyebrow">SECURE CHECKOUT</p>
      <h1>Your bag is empty.</h1>
      <p>Add a product before continuing to checkout.</p>
      <Link className="button button--primary" href="/shop">Explore products</Link>
    </div>;
  }

  if (!guestMode && !addresses.length) {
    return <div className="empty-state">
      <p className="eyebrow">DELIVERY ADDRESS</p>
      <h1>Add a delivery address first.</h1>
      <p>Save an address in your account or continue through guest checkout in a private browser session.</p>
      <Link className="button button--primary" href="/account">Manage your addresses</Link>
    </div>;
  }

  if (!methods.length) {
    return <div className="empty-state">
      <p className="eyebrow">PAYMENT METHODS</p>
      <h1>Payment setup is not finished.</h1>
      <p>The store team has not enabled a payment method for this environment.</p>
      <Link className="button button--secondary" href="/cart">Return to your bag</Link>
    </div>;
  }

  const hiddenFields = (
    <>
      <input type="hidden" name="items_json" value={itemsJson} />
      <input type="hidden" name="address_id" value={addressId} />
      <input type="hidden" name="payment_method_code" value={paymentMethod} />
      <input type="hidden" name="voucher_code" value={voucherCode} />
      <input type="hidden" name="gift_card_code" value={giftCardCode} />
      <input type="hidden" name="guest_mode" value={guestMode ? "1" : "0"} />
      {guestMode && <>
        <input type="hidden" name="recipient_name" value={guestDetails.recipientName} />
        <input type="hidden" name="phone" value={guestDetails.phone} />
        <input type="hidden" name="second_phone" value={guestDetails.secondPhone} />
        <input type="hidden" name="contact_email" value={guestDetails.email} />
        <input type="hidden" name="address_line1" value={guestDetails.addressLine1} />
        <input type="hidden" name="address_line2" value={guestDetails.addressLine2} />
        <input type="hidden" name="city" value={guestDetails.city} />
        <input type="hidden" name="province" value={guestDetails.province} />
        <input type="hidden" name="postal_code" value={guestDetails.postalCode} />
        <input type="hidden" name="delivery_note" value={guestDetails.note} />
      </>}
    </>
  );

  return <div className="checkout-layout">
    <div className="checkout-main">
      {guestMode ? <section className="checkout-panel">
        <p className="eyebrow">01 · DELIVERY DETAILS</p>
        <h2>Where should we send your order?</h2>
        <p className="form-note">No account or password is needed. Enter the details our delivery team will use to contact you and deliver your parcel.</p>
        <div className="checkout-code-grid">
          <label className="checkout-field">
            <span>Full name</span>
            <input value={guestDetails.recipientName} onChange={(event) => updateGuestDetail("recipientName", event.target.value)} required minLength={2} maxLength={120} autoComplete="name" placeholder="Your full name" />
          </label>
          <label className="checkout-field">
            <span>Phone / WhatsApp</span>
            <input type="tel" value={guestDetails.phone} onChange={(event) => updateGuestDetail("phone", event.target.value)} required minLength={7} maxLength={24} autoComplete="tel" placeholder="+92 3XX XXXXXXX" />
          </label>
          <label className="checkout-field">
            <span>Second phone <small>(optional)</small></span>
            <input type="tel" value={guestDetails.secondPhone} onChange={(event) => updateGuestDetail("secondPhone", event.target.value)} maxLength={24} placeholder="Alternate contact number" />
          </label>
          <label className="checkout-field">
            <span>Email address</span>
            <input type="email" value={guestDetails.email} onChange={(event) => updateGuestDetail("email", event.target.value)} required maxLength={254} autoComplete="email" placeholder="you@example.com" />
          </label>
        </div>
        <label className="checkout-field">
          <span>Delivery address</span>
          <input value={guestDetails.addressLine1} onChange={(event) => updateGuestDetail("addressLine1", event.target.value)} required minLength={5} maxLength={240} autoComplete="street-address" placeholder="House number, street, area and landmark" />
        </label>
        <label className="checkout-field">
          <span>Address line 2 <small>(optional)</small></span>
          <input value={guestDetails.addressLine2} onChange={(event) => updateGuestDetail("addressLine2", event.target.value)} maxLength={240} placeholder="Apartment, floor or nearby landmark" />
        </label>
        <div className="checkout-code-grid">
          <label className="checkout-field">
            <span>City</span>
            <input value={guestDetails.city} onChange={(event) => updateGuestDetail("city", event.target.value)} required minLength={2} maxLength={100} autoComplete="address-level2" placeholder="e.g. Lahore" />
          </label>
          <label className="checkout-field">
            <span>Province / region <small>(optional)</small></span>
            <input value={guestDetails.province} onChange={(event) => updateGuestDetail("province", event.target.value)} maxLength={100} autoComplete="address-level1" placeholder="e.g. Punjab" />
          </label>
          <label className="checkout-field">
            <span>Postal code</span>
            <input value={guestDetails.postalCode} onChange={(event) => updateGuestDetail("postalCode", event.target.value)} required inputMode="numeric" pattern="[0-9]{5}" minLength={5} maxLength={5} autoComplete="postal-code" placeholder="5-digit postal code" />
          </label>
        </div>
        <label className="checkout-field">
          <span>Delivery note <small>(optional)</small></span>
          <textarea value={guestDetails.note} onChange={(event) => updateGuestDetail("note", event.target.value)} maxLength={500} rows={3} placeholder="Gate code, preferred delivery time or directions for the rider." />
        </label>
      </section> : <section className="checkout-panel">
        <p className="eyebrow">01 · DELIVERY ADDRESS</p>
        <h2>Where should we send it?</h2>
        <label className="checkout-field">
          <span>Choose a saved address</span>
          <select value={addressId} onChange={(event) => setAddressId(event.target.value)} required>
            <option value="" disabled>Select an address</option>
            {addresses.map((address) => <option value={address.id} key={address.id}>
              {address.label} · {address.recipient_name} · {address.city}
            </option>)}
          </select>
        </label>
        {addresses.filter((address) => address.id === addressId).map((address) =>
          <div className="checkout-address-preview" key={address.id}>
            <strong>{address.recipient_name} · {address.phone}</strong>
            <span>{address.address_line1}{address.address_line2 ? ", " + address.address_line2 : ""}</span>
            <span>{address.city}{address.province ? ", " + address.province : ""}{address.postal_code ? " · " + address.postal_code : ""}, Pakistan</span>
          </div>
        )}
        <Link className="text-link" href="/account">Add or edit saved addresses ↗</Link>
      </section>}

      <section className="checkout-panel">
        <p className="eyebrow">02 · PAYMENT METHOD</p>
        <h2>How would you like to pay?</h2>
        <div className="checkout-method-grid">
          {orderedMethods.map((method) => <label
            className={"checkout-method" + (paymentMethod === method.method_code ? " is-selected" : "")}
            key={method.method_code}
          >
            <input
              type="radio"
              name="payment_method_choice"
              value={method.method_code}
              checked={paymentMethod === method.method_code}
              onChange={() => setPaymentMethod(method.method_code)}
            />
            <span>
              <strong>{method.display_name}</strong>
              <small>{method.method_code === "cod"
                ? "Default option · Pay when your order arrives"
                : "Optional · Pay now and upload your receipt"}
              </small>
            </span>
          </label>)}
        </div>
        {selectedMethod && selectedMethod.method_code !== "cod" && <div className="checkout-payment-instructions">
          {selectedMethod.qrUrl && <div className="checkout-qr">
            <Image src={selectedMethod.qrUrl} alt={selectedMethod.display_name + " QR code"} width={220} height={220} unoptimized />
          </div>}
          {selectedMethod.account_title && <p><strong>Account title:</strong> {selectedMethod.account_title}</p>}
          {selectedMethod.bank_name && <p><strong>Bank:</strong> {selectedMethod.bank_name}</p>}
          {selectedMethod.account_reference && <p><strong>Account / mobile:</strong> {selectedMethod.account_reference}</p>}
          {selectedMethod.instructions && <p>{selectedMethod.instructions}</p>}
          <p className="form-note">First verify your order total. Then attach your payment screenshot in the order summary before placing the order. Naffeez will receive the screenshot with your order for payment review.</p>
        </div>}
      </section>

      <section className="checkout-panel">
        <p className="eyebrow">03 · OFFERS & GIFT CARDS</p>
        <h2>Use a voucher or gift card</h2>
        <div className="checkout-code-grid">
          <label className="checkout-field">
            <span>Voucher / coupon code</span>
            <input
              value={voucherCode}
              maxLength={32}
              onChange={(event) => setVoucherCode(event.target.value.toUpperCase())}
              placeholder="e.g. NAFFEEZ15"
            />
          </label>
          <label className="checkout-field">
            <span>Gift card code</span>
            <input
              value={giftCardCode}
              maxLength={64}
              onChange={(event) => setGiftCardCode(event.target.value.toUpperCase())}
              placeholder="Enter your gift card code"
            />
          </label>
        </div>
        <p className="form-note">Use one voucher per order. A valid gift-card balance can be combined with one voucher. The server enforces every campaign term and gift-card balance.</p>
      </section>

      <section className="checkout-panel">
        <p className="eyebrow">04 · VERIFY ORDER</p>
        <h2>Confirm your current total</h2>
        <form action={previewAction}>
          {hiddenFields}
          <input type="hidden" name="quote_fingerprint" value={quoteFingerprint} />
          <button className="button button--secondary" type="submit" disabled={previewPending || !canVerify}>
            {previewPending ? "Checking prices and stock…" : "Verify prices, delivery & offers"}
          </button>
        </form>

        {previewState.status === "error" && <p className="auth-message auth-message--error" role="alert">
          {previewState.message}
        </p>}

        {quoteIsCurrent && previewState.quote && <div className="checkout-verified-quote" role="status">
          <p className="auth-message auth-message--success">{previewState.message}</p>
          <strong>Server-verified items</strong>
          {previewState.quote.lines.map((line) => <div className="checkout-quote-line" key={line.variant_id}>
            <span>{line.title} · {[line.color, line.size].filter(Boolean).join(" / ") || "Selected variant"} × {line.quantity}</span>
            <strong>{formatPKR(line.line_total_minor)}</strong>
          </div>)}
          <div><span>Merchandise subtotal</span><strong>{formatPKR(previewState.quote.subtotal_minor)}</strong></div>
          <div><span>Delivery · {previewState.quote.delivery_zone_name}</span><strong>{formatPKR(previewState.quote.shipping_minor)}</strong></div>
          {previewState.quote.discount_minor > 0 && <div>
            <span>Voucher discount{previewState.quote.voucher_code ? " · " + previewState.quote.voucher_code : ""}</span>
            <strong>−{formatPKR(previewState.quote.discount_minor)}</strong>
          </div>}
          {previewState.quote.gift_card_minor > 0 && <div>
            <span>Gift card · •••• {previewState.quote.gift_card_suffix}</span>
            <strong>−{formatPKR(previewState.quote.gift_card_minor)}</strong>
          </div>}
          <div className="checkout-grand-total">
            <span>Total payable</span><strong>{formatPKR(previewState.quote.total_minor)}</strong>
          </div>
        </div>}
      </section>
    </div>

    <aside className="checkout-summary checkout-panel">
      <p className="eyebrow">YOUR ORDER</p>
      <h2>Order review</h2>
      {lines.map((line) => <div className="checkout-cart-line" key={line.variantId}>
        {line.image && <div className="checkout-cart-line__image">
          <Image src={line.image} alt="" fill sizes="64px" unoptimized />
        </div>}
        <div className="checkout-cart-line__info">
          <strong>{line.title}</strong>
          <span>{[line.colorName, line.sizeLabel].filter(Boolean).join(" · ")}</span>
          <div className="checkout-quantity">
            <button type="button" onClick={() => updateQuantity(line.variantId, line.quantity - 1)} aria-label="Decrease quantity">−</button>
            <span>{line.quantity}</span>
            <button type="button" onClick={() => updateQuantity(line.variantId, line.quantity + 1)} aria-label="Increase quantity" disabled={line.quantity >= 10}>+</button>
            <button className="text-button" type="button" onClick={() => removeLine(line.variantId)}>Remove</button>
          </div>
        </div>
      </div>)}
      <form action={createCustomerCheckoutOrder} className="checkout-place-form" encType="multipart/form-data">
        {hiddenFields}
        <input type="hidden" name="idempotency_key" value={idempotencyKey} />
        {proofRequired && <section className="checkout-proof-inline" aria-label="Payment screenshot">
          <p className="eyebrow">PAYMENT CONFIRMATION</p>
          <h3>Attach your payment screenshot</h3>
          <p className="form-note">
            Transfer {formatPKR(previewState.quote?.total_minor || 0)} using the selected payment method, then attach the screenshot here.
            Your order and receipt will be submitted together.
          </p>
          <label className="checkout-field">
            <span>Payment screenshot · JPG, PNG or PDF · up to 5 MB</span>
            <input
              type="file"
              name="payment_proof_file"
              accept="image/jpeg,image/png,application/pdf"
              required
              onChange={(event) => setPaymentProofFile(event.target.files?.[0] || null)}
            />
          </label>
          <label className="checkout-field">
            <span>Transaction reference <small>(optional)</small></span>
            <input
              name="customer_reference"
              value={paymentReference}
              onChange={(event) => setPaymentReference(event.target.value)}
              maxLength={120}
              placeholder="Easypaisa / bank transaction ID"
            />
          </label>
          {paymentProofFile && <p className="auth-message auth-message--success" role="status">
            Screenshot selected: {paymentProofFile.name}
          </p>}
          <p className="form-note">Your receipt is uploaded to private storage and is only visible to authorized Naffeez staff for payment review.</p>
        </section>}
        <button
          className="button button--primary"
          type="submit"
          disabled={!quoteIsCurrent || !canVerify || (proofRequired && !paymentProofFile)}
        >
          {!quoteIsCurrent
            ? "Verify your order to continue"
            : proofRequired
              ? "Place order & submit receipt · " + formatPKR(previewState.quote?.total_minor || 0)
              : "Place order · " + formatPKR(previewState.quote?.total_minor || 0)}
        </button>
      </form>
      <p className="form-note">Place Order rechecks current prices, stock, delivery, voucher usage, gift-card balance and payment settings inside one database transaction.</p>
      <Link className="text-link" href="/cart">Back to bag</Link>
    </aside>
  </div>;
}
