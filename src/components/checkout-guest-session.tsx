"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function CheckoutGuestSessionBootstrap() {
  const router = useRouter();
  const started = useRef(false);
  const [message, setMessage] = useState("Preparing secure guest checkout…");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let cancelled = false;

    async function prepareGuestSession() {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        if (!cancelled) setMessage("Guest checkout is temporarily unavailable. Please contact Naffeez support.");
        return;
      }

      const { data: current, error: currentError } = await supabase.auth.getUser();
      if (current.user) {
        router.refresh();
        return;
      }

      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data.user) {
        console.error("[checkout] Guest session could not be created", {
          message: error?.message || "No guest session returned"
        });
        if (!cancelled) {
          setMessage("Guest checkout needs to be enabled by the store team. No account or password is required; please try again shortly or contact support.");
        }
        return;
      }

      router.refresh();
    }

    void prepareGuestSession();
    return () => { cancelled = true; };
  }, [router]);

  return <div className="loading-panel" role="status" aria-live="polite">
    {message}
  </div>;
}
