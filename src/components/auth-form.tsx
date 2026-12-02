"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type AuthFormProps = { mode: "login" | "signup"; nextPath?: string };

function safeNextPath(value: string | undefined) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/account";
}

export function AuthForm({ mode, nextPath }: AuthFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [retryUntil, setRetryUntil] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const isAdminLogin = !isSignup && destination.startsWith("/admin");
  const handleCaptchaToken = useCallback((token: string) => setCaptchaToken(token), []);
  useEffect(() => {
    const update = () => setRemainingSeconds(Math.max(0, Math.ceil((retryUntil - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryUntil]);
  const isSignup = mode === "signup";
  const destination = safeNextPath(nextPath);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setRetryUntil(0);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Account services are not configured yet. Please try again later.");
      return;
    }
    if (isSignup && fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (isSignup && !/^[+0-9() .-]{7,24}$/.test(phone.trim())) {
      setError("Please enter a valid mobile/WhatsApp number.");
      return;
    }
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      if (isSignup) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: window.location.origin + "/auth/callback?next=" + encodeURIComponent(destination),
            data: { full_name: fullName.trim(), phone: phone.trim() }
          }
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          router.replace(destination);
          router.refresh();
          return;
        }
        setMessage("Your account request is ready. Check your email and confirm your address before signing in.");
      } else {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            intent: isAdminLogin ? "admin" : "customer",
            nextPath: destination,
            captchaToken
          }),
          cache: "no-store"
        });
        const result = await response.json() as { success?: boolean; error?: string; retryAfterSeconds?: number; nextPath?: string };
        if (!response.ok || !result.success) {
          if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
            setRetryUntil(Date.now() + result.retryAfterSeconds * 1000);
          }
          throw new Error(result.error || "We could not complete sign-in. Please try again.");
        }
        router.replace(result.nextPath || destination);
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We could not complete account access. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card">
      <p className="eyebrow">{isSignup ? "JOIN NAFFEEZ" : "WELCOME BACK"}</p>
      <h1>{isSignup ? "Create your account" : "Sign in to your account"}</h1>
      <p className="auth-card__intro">{isSignup
        ? "Save your details and delivery addresses, then use your account when checkout opens."
        : "Sign in to manage your profile, saved addresses and future orders."}</p>
      <form className="auth-form" onSubmit={submit}>
        {isSignup && <>
          <label>Full name<input autoComplete="name" required maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
          <label>Mobile / WhatsApp<input autoComplete="tel" type="tel" required maxLength={24} placeholder="+92 3XX XXXXXXX" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        </>}
        <label>Email address<input autoComplete="email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input autoComplete={isSignup ? "new-password" : "current-password"} type="password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {isAdminLogin && <div className="auth-human-check"><span>HUMAN VERIFICATION</span><TurnstileWidget onToken={handleCaptchaToken} /></div>}
        {!isSignup && <div className="auth-form__help"><Link href="/account/forgot-password">Forgot password?</Link><Link href="/account/recovery">Need account recovery?</Link></div>}
        {error && <p className="auth-message auth-message--error" role="alert">{error}{remainingSeconds > 0 ? " Try again in " + remainingSeconds + " seconds." : ""}</p>}
        {message && <p className="auth-message auth-message--success" role="status">{message}</p>}
        <button className="button button--primary auth-submit" type="submit" disabled={busy || (!isSignup && remainingSeconds > 0) || (isAdminLogin && Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) && !captchaToken)}>{busy ? "Please wait…" : isSignup ? "Create account" : remainingSeconds > 0 ? "Please wait " + remainingSeconds + "s" : "Sign in"}</button>
      </form>
      <p className="auth-switch">{isSignup ? "Already have an account?" : "New to Naffeez?"}{" "}
        <Link href={isSignup ? "/account/login" : "/account/signup"}>{isSignup ? "Sign in" : "Create an account"}</Link>
      </p>
    </section>
  );
}
