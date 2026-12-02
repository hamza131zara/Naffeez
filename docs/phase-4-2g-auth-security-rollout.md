# Phase 4.2G — Authentication Security Rollout

## Current scope

This phase is Staging-first. The migration `20261202135647_auth_security_sessions_recovery.sql` has been applied to the shared Naffeez Supabase project.

- `staging.login_protection_enabled = true`
- `production.login_protection_enabled = false`
- 2nd invalid password on the Naffeez web login: 30-second cooldown
- 3rd and subsequent invalid password after cooldown expiry: 2-hour cooldown
- Separate IP threshold: 12 failed web-login attempts per 15 minutes, then a 15-minute network cooldown
- Account keys and IPs are stored as HMAC-SHA256 digests, not cleartext
- Login/session and recovery tables have RLS enabled and no anon/authenticated table grants
- The auth RPCs are executable only by `service_role`

## Important enforcement boundary

The progressive account cooldown is enforced by the Naffeez website login endpoint at `/api/auth/login`. It protects sign-ins made through the Naffeez login pages.

A caller who bypasses the website and calls the public Supabase Auth password-token endpoint directly does not pass through this custom account cooldown. Supabase's built-in Auth endpoint/IP rate limits still apply. Do not describe this website-level feature as a universal account lockout across every possible Auth client. A stronger universal enforcement design requires a Supabase-native Auth control/hook or a separate identity gateway, and must be reviewed against the project's current plan and Auth configuration before rollout.

## Super Admin MFA

- Password sign-in is the first factor.
- A verified TOTP authenticator factor is required for the Super Admin role.
- Protected server routes require an `aal2` session.
- First Staging sign-in routes the Super Admin to authenticator enrollment; subsequent sign-ins require the current authenticator code.
- Childhood names, childhood friends and favourite numbers are not used as authenticators because they are guessable knowledge questions. Use the support recovery process for account recovery instead.

## Turnstile activation checklist

The Turnstile code is integrated but the database toggles default to `false` until Staging keys exist.

1. Create a Cloudflare Turnstile widget with `naffeez-staging.onrender.com` in its hostname allowlist.
2. Add these variables to the Render **Staging** service:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
   - `TURNSTILE_SECRET_KEY`
3. Redeploy the Staging service after setting build/runtime environment variables.
4. Sign in as Super Admin using TOTP.
5. Open **Admin → Security & Support → Security settings** and enable the administrator human check. Enable recovery human verification separately if required.
6. Verify success, expiry and failed-challenge behavior before any production rollout.

Never commit Turnstile secret keys or the Supabase secret key to the repository.

## Customer recovery

- Public form always responds without revealing whether an account exists.
- Recovery request email is the registered contact; alternate details/order information are supporting evidence only.
- Staff can mark requests submitted/under review/verification required/approved/rejected.
- Approval sends a Supabase reset email to the submitted registered email; staff never view or set passwords.
- After reset, the customer must sign in again and other sessions are revoked.

## Session history coverage

Session history records sessions observed through the Naffeez web sign-in flow. It is not a complete inventory of external integrations or sessions created by direct Supabase Auth clients. Activity timestamps update on authenticated Naffeez web requests.

## Production boundary

Do not enable production login protection, enable production Turnstile or enroll/modify Production accounts as part of this Staging phase. Production requires a separate rollout and verification.
