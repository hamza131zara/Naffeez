"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { refreshCartThumbnails } from "@/app/cart/actions";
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
  try {
    return parseCartLines(window.localStorage.getItem(CART_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function CartView() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    async function syncCart() {
      const next = readCartSnapshot();
      if (!active) return;
      setLines(next);
      setReady(true);
      if (!next.length) return;

      // Cart data lives in localStorage, so its private Storage signed URLs may
      // have expired since the shopper first added the product. Re-sign them
      // from the current published media paths every time the bag is opened.
      try {
        const refreshedBySlug = await refreshCartThumbnails([...new Set(next.map((line) => line.slug))]);
        if (!active) return;

        const refreshed = next.map((line) => ({
          ...line,
          image: refreshedBySlug[line.slug] ?? line.image
        }));
        const changed = refreshed.some((line, index) => line.image !== next[index]?.image);
        if (changed) {
          setLines(refreshed);
          window.localStorage.setItem(CART_KEY, JSON.stringify(refreshed));
        }
      } catch (error) {
        console.warn("[cart] Thumbnail refresh was unavailable", error);
      }
    }

    void syncCart();
    window.addEventListener("naffeez:cart-updated", syncCart);
    return () => {
      active = false;
      window.removeEventListener("naffeez:cart-updated", syncCart);
    };
  }, []);

  function save(next: CartLine[]) {
    setLines(next);
    window.localStorage.setItem(CART_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("naffeez:cart-updated"));
  }

  const subtotalEstimate = lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);

  if (!ready) return <div className="loading-panel" aria-live="polite">Loading your bag…</div>;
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
        {lines.map((line) => (
          <article className="cart-line" key={line.variantId}>
            <div className="cart-line__image">
              {line.image
                ? <Image
                    src={line.image}
                    alt=""
                    fill
                    sizes="120px"
                    unoptimized
                    onError={() => setLines((current) => current.map((item) =>
                      item.variantId === line.variantId ? { ...item, image: null } : item
                    ))}
                  />
                : <span className="cart-line__image-placeholder" aria-hidden="true">NAFFEEZ</span>}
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
        <div><span>Catalogue estimate</span><strong>{formatPKR(subtotalEstimate)}</strong></div>
        <div><span>Delivery</span><span>Calculated after address and coverage are configured</span></div>
        <div className="cart-summary__total"><span>Catalogue estimate</span><strong>{formatPKR(subtotalEstimate)}</strong></div>
        <p className="form-note">This bag is stored in your browser. Sign-in is optional; continue as a guest or while signed in. Prices, stock, delivery and vouchers are revalidated when you place the order.</p>
        <Link className="button button--primary" href="/checkout">Proceed to secure checkout</Link>
        <Link className="text-link" href="/shop">Continue shopping</Link>
      </aside>
    </div>
  );
}
