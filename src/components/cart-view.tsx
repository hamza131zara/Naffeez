"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatPKR } from "@/lib/format";
import { parseCartLines } from "@/lib/cart/cart-helpers.mjs";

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

const CART_KEY = "naffeez-cart-v1";

function readCartSnapshot(): CartLine[] {
  const stored = window.localStorage.getItem(CART_KEY);
  return parseCartLines(stored ?? "[]");
}

export function CartView() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    function syncCart() {
      try {
        const next = readCartSnapshot();
        if (!active) return;
        setLines(next);
        setStorageError(null);
      } catch {
        if (!active) return;
        setLines([]);
        setStorageError("Your browser is blocking bag storage. Enable site storage and refresh before continuing to checkout.");
      } finally {
        if (active) setReady(true);
      }
    }

    syncCart();
    window.addEventListener("naffeez:cart-updated", syncCart);
    return () => {
      active = false;
      window.removeEventListener("naffeez:cart-updated", syncCart);
    };
  }, []);

  function save(next: CartLine[]) {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(next));
      setLines(next);
      setStorageError(null);
      window.dispatchEvent(new Event("naffeez:cart-updated"));
    } catch {
      setStorageError("We could not save this bag change in your browser. Your previous bag is unchanged; enable site storage and try again.");
    }
  }

  const subtotalEstimate = lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);

  if (!ready) return <div className="loading-panel" aria-live="polite">Loading your bag…</div>;
  if (storageError && !lines.length) {
    return <div className="empty-state">
      <p className="eyebrow">YOUR BAG</p>
      <h1>Your bag could not be loaded.</h1>
      <p className="auth-message auth-message--error" role="alert">{storageError}</p>
      <Link className="button button--primary" href="/shop">Return to shop</Link>
    </div>;
  }
  if (!lines.length) {
    return (
      <div className="empty-state">
        <p className="eyebrow">YOUR BAG</p>
        <h1>Your bag is waiting.</h1>
        <p>Explore the collection and add a piece when something feels right.</p>
        <Link className="button button--primary" href="/shop">Explore the collection</Link>
      </div>
    );
  }

  return (
    <div className="cart-layout">
      <div className="cart-lines">
        {storageError && <p className="auth-message auth-message--error" role="alert">{storageError}</p>}
        {lines.map((line) => (
          <article className="cart-line" key={line.variantId}>
            <div className="cart-line__image">
              {line.image && <Image src={line.image} alt="" fill sizes="120px" unoptimized />}
            </div>
            <div className="cart-line__details">
              <Link href={"/products/" + line.slug}>{line.title}</Link>
              <span>{[line.colorName, line.sizeLabel].filter(Boolean).join(" · ") || "Selected variant"}</span>
              <strong>{formatPKR(line.unitPriceMinor)}</strong>
              <div className="quantity-control" aria-label={"Quantity for " + line.title}>
                <button type="button" onClick={() => save(lines.map((item) => item.variantId === line.variantId ? { ...item, quantity: Math.max(1, item.quantity - 1) } : item))} aria-label="Decrease quantity">−</button>
                <span>{line.quantity}</span>
                <button type="button" onClick={() => save(lines.map((item) => item.variantId === line.variantId ? { ...item, quantity: Math.min(10, item.quantity + 1) } : item))} aria-label="Increase quantity" disabled={line.quantity >= 10}>+</button>
              </div>
              <button className="text-button" type="button" onClick={() => save(lines.filter((item) => item.variantId !== line.variantId))}>Remove</button>
            </div>
            <strong className="cart-line__total">{formatPKR(line.unitPriceMinor * line.quantity)}</strong>
          </article>
        ))}
      </div>
      <aside className="cart-summary">
        <p className="eyebrow">ORDER SUMMARY</p>
        <div><span>Merchandise estimate</span><strong>{formatPKR(subtotalEstimate)}</strong></div>
        <div><span>Delivery</span><span>Calculated after address verification</span></div>
        <div className="cart-summary__total"><span>Final total</span><strong>Verified at checkout</strong></div>
        <p className="form-note">Your bag is stored in this browser. Guest checkout is available — no account is required. Final prices, stock, delivery, vouchers and payment availability are revalidated by the server before an order is created.</p>
        {storageError
          ? <p className="form-note">Checkout is paused until the bag can be saved in browser storage.</p>
          : <Link className="button button--primary" href="/checkout">Continue to secure checkout</Link>}
        <Link className="text-link" href="/shop">Continue shopping</Link>
      </aside>
    </div>
  );
}
