# Naffeez — Phase 4.1 follow-up requirements

**Status:** Staging implementation slice; commerce/invoice workflows remain gated by database and owner decisions.

## Implemented in this branch

- Shared storefront icons are inline SVGs; the existing NAFFEEZ wordmark markup is preserved.
- Light mode is the first-visit default. Customers can still select Dark or System.
- Header typography and spacing use a Jost-led sans-serif system inspired by the clean menswear typography in the Blackenwhite reference. The exact configured font on that site is not reliably exposed in its public page, so this is a visual direction rather than a claim that the same font file was copied.
- Shop, Collections and New Arrivals have separate route experiences.
- The search link focuses and selects the shop search field on arrival.
- The contact page has a validated support form delivered through the server-side Resend API adapter when its credentials are configured.
- A Groq-powered support chat uses a server-side key and published catalog context only. It must not invent fabric composition, pricing, stock, delivery, directions, or policies.

## Required deployment configuration

- GROQ_API_KEY: server-side Groq API key.
- GROQ_MODEL: optional model override; default is openai/gpt-oss-20b.
- RESEND_API_KEY: server-side Resend API key.
- RESEND_FROM_EMAIL: sender address from a domain verified in Resend.
- SUPPORT_INBOX_EMAIL: support destination; defaults to naffeezofficial@gmail.com.

Never expose these secrets through NEXT_PUBLIC_* variables. Groq has model-specific account rate limits and paid tiers; do not assume that the API is unlimited or free for production usage. Verify available free-tier access and current limits in your Groq console. The contact form remains visible but returns a setup message until Resend credentials and a verified sender are configured.

## Invoice printing and QR receipt submission — not implemented yet

The current repository has no orders or payments tables, no customer/order authorization flow, and no invoice route or invoice generator. The checkout page explicitly remains a setup placeholder. The existing catalog migration intentionally creates catalog tables only. Therefore this branch does not pretend that invoice printing or QR receipt submission is already functional.

Implement these in a separate, security-reviewed commerce/database phase after orders, payments and customer/admin authorization are approved.

### Invoice requirements

1. Build an immutable invoice snapshot from the committed order snapshot; do not recalculate an old invoice from current product prices.
2. Provide customer-authorized invoice access and role-checked admin access.
3. Provide print presets for A4 and 80 mm receipt paper, plus an on-screen scale/layout control.
4. Use print CSS (@page and @media print) for the selected preset and hide site navigation/actions while printing.
5. Let customer/admin adjust scaling and use the browser print dialog's available paper-size settings. Browser and printer capabilities vary, so the app cannot guarantee arbitrary physical dimensions.

### QR receipt submission requirements

1. Create payment records and a private payment-proof storage bucket.
2. Verify customer ownership or a secure guest-order capability before accepting a receipt.
3. Validate file type, size and order/payment state on the server; never trust filename or client-supplied order totals.
4. Store the receipt privately and preserve the customer message with a timestamp.
5. Send an idempotent admin notification email containing the order reference, customer message and secure short-lived receipt link (or a policy-approved attachment).
6. Notify the authorized admin queue in-app when that system exists.
7. Uploading proof must set payment state to verification-pending, never paid. Only an authorized admin can verify actual receipt and mark it paid.
8. Keep a review/audit trail for accepted, rejected and replaced proofs.

### Dependencies and owner decisions

- Customer identity / guest-order lookup and admin role provisioning.
- Order/payment schema, order confirmation, idempotency and stock reservation.
- Approved QR payment instructions and proof-submission policy.
- Resend sender-domain verification and final support inbox.
- Invoice seller/legal/tax fields and approved invoice numbering policy.
- Receipt file limits, allowed types, retention period and admin review rules.


## Operational security note

The initial support API throttles use process-local in-memory counters. This is a lightweight abuse guard for staging, not a distributed rate-limit guarantee: ephemeral/serverless instances can restart or scale independently. Before production, move throttling to a shared store or an edge/WAF rule, add monitoring/retention controls, and review spam protections and privacy handling.


## Phase 4.1 visual motion system

- Exactly two theme modes: Light (default) and Dark. Legacy "system" preference values normalize to Light.
- The day/night control uses a keyboard-operable checkbox with animated sun/moon artwork.
- Header links use theme-aware underline motion; CTAs use a subtle diagonal shine and sliding arrow.
- Category chips sweep the current theme text color from right to left and reverse text contrast smoothly.
- Benefit-strip text and cards lift subtly on hover; the homepage campaign media uses a scoped, low-contrast starfield.
- Product-card actions use vector icons with staggered fade/slide/scale transitions.
- A branded Naffeez loading treatment reveals the existing wordmark letters without modifying the wordmark itself.
- Footer customer support expands from a circular headset affordance to a labelled pill.
- Social icon links are rendered only when the corresponding NEXT_PUBLIC_FACEBOOK_URL, NEXT_PUBLIC_INSTAGRAM_URL or NEXT_PUBLIC_TIKTOK_URL variable is set. Do not use placeholder or invented profile URLs.
- All motion has prefers-reduced-motion fallbacks; touch devices keep key product actions visible.


## Staging visual correction pass

- The campaign hero is full-bleed (100% viewport width) and starts immediately below the header. On desktop it uses a viewport-height two-column composition; tablet/mobile layouts stack the copy and media without horizontal overflow.
- The animated starfield is removed from the hero media and restricted to the announcement bar above the navigation.
- The hero media slot supports a public video URL (muted, autoplay, loop, inline), a poster image, or a standalone public image. Configure `NEXT_PUBLIC_HERO_VIDEO_URL`, `NEXT_PUBLIC_HERO_POSTER_URL`, or `NEXT_PUBLIC_HERO_IMAGE_URL` in Render Staging. These NEXT_PUBLIC values are read at build time, so redeploy after changing them. A media asset-management UI in the admin is not included yet; the current option is environment-based configuration or files in the public asset directory.
- Typeface direction is Plus Jakarta Sans for headings and DM Sans for UI/body. The original wordmark copy remains unchanged.
- Light-theme width tokens are defined on the root element and shared by both themes. The day/night toggle restores its checked state before paint and suppresses a false state transition during hydration/page remounts.
- Blank catalogue searches are prevented by native required-field validation; they do not navigate to an empty `?q=` route.
- Footer navigation underlines are positioned at the bottom edge of each actual link, and the support button foreground uses the appropriate theme contrast.


## Visual-cascade correction (2026-11-29)

The first staging correction commit did not actually replace the original global stylesheet rules: its later CSS blob was rebuilt from the pre-correction file, which left the Light-mode layout tokens in the Dark-only block and retained the boxed hero and hero starfield. The follow-up correction explicitly replaces those original declarations, removes the hero starfield block, sets the shared typography/spacing rules at the end of the stylesheet, and adds regression tests in `tests/storefront-layout.test.mjs`. Do not treat the earlier green CI run as proof of visual correctness; review the latest Render Staging commit and test both themes at desktop, tablet and mobile widths.


### Additional verified facts supported by the AI support assistant

The chat endpoint can also use these optional **server-only** Render environment variables when the owner has confirmed the exact business details:

- `NAFFEEZ_STORE_ADDRESS`
- `NAFFEEZ_STORE_MAPS_URL`
- `NAFFEEZ_STORE_HOURS`
- `NAFFEEZ_DELIVERY_POLICY`
- `NAFFEEZ_RETURNS_POLICY`

Until these values are supplied, the assistant must say it does not have verified location/hours/policy information and direct customers to official support. The assistant also receives published active size/colour variants and their published availability, but it must not infer a personal fit recommendation from a size label alone.
