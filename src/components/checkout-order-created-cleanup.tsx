"use client";

import { useEffect } from "react";

export function CheckoutOrderCreatedCleanup() {
  useEffect(() => {
    try {
      window.localStorage.removeItem("naffeez-cart-v1");
      window.dispatchEvent(new Event("naffeez:cart-updated"));
    } catch {
      // A storage restriction must not prevent the customer from viewing the order.
    }
  }, []);
  return null;
}
