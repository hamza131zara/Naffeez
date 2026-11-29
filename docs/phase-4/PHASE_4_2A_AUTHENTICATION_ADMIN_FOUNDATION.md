# Naffeez Phase 4.2A — Authentication and Admin Foundation

**Status:** Implementation in progress

## Included

- Supabase Auth email/password signup and sign-in.
- Full name and mobile/WhatsApp captured at signup.
- Email confirmation callback and password reset/update.
- Customer profile, marketing email preference and account email-change request.
- Multiple saved delivery addresses, including default selection and removal.
- Customer profile/address mutations use the signed-in SSR client and RLS; identity is taken from verified auth.getUser().
- Supported staff roles: super_admin, admin, fulfillment and content_manager.
- A security-invoker view exposes only the signed-in user's own active admin membership.
- Protected admin route group and initial Overview shell.
- First Super Admin bootstrap requires the confirmed configured owner email plus a server-only Supabase secret. A unique database index and atomic service-only RPC prevent multiple active first owners.

## Owner bootstrap is not activated

No owner email was supplied and no account has been promoted. After the MVP setup is approved, configure the server-only Render variables NAFFEEZ_SUPER_ADMIN_EMAIL and SUPABASE_SECRET_KEY. The owner must register with that exact email, confirm it, sign in and visit /admin/bootstrap. Do not put either value in source control or a NEXT_PUBLIC_ variable.

## Supabase Auth email requirements

Email confirmation and password recovery depend on the project's Auth email sender/SMTP configuration and approved redirect URLs. SMS OTP is not part of this MVP.

## Validation boundary

- The customer-auth migration and the atomic bootstrap RPC migration have been applied to the remote Naffeez project.
- Security advisors returned no findings after the first migration; rerun after the bootstrap RPC.
- Local Docker migration replay has not been run.
- GitHub Actions validates TypeScript, lint, unit tests and production build.
- Render and live email confirmation/reset round-trips must be verified before 4.2A is marked complete.
