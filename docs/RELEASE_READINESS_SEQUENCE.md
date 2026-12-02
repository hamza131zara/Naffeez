# Naffeez — Remaining Work and Final Release Sequence

**Document ID:** NAF-REL-001  
**Version:** 1.0  
**Date:** 2026-12-02  
**Status:** Proposed execution sequence; owner acceptance and Phase 5 evidence are still required  
**Target:** Controlled Staging acceptance followed by an explicitly approved Production release

## Release principles

- Staging remains the validation environment. Do not enable Production checkout, edit Production customer data, or deploy Production changes as part of the Staging work.
- The owner controls Turnstile credentials, Super Admin identity, TOTP enrollment, business content, payment details, domain DNS and final go-live approval.
- Do not invent product stock/costs, delivery charges, invoice seller/tax details, privacy/legal terms or payment configuration.
- Every technical change uses a feature branch and pull request, with migration review, automated checks and evidence.
- A successful build or live Staging deployment is not the same as a passed customer acceptance test.

## Current verified baseline (2026-12-02)

- Render Staging service `naffeez-staging` is live on `phase-4-2e-admin-inventory-media`, commit `1be09e487ccf03b8c5542d211e74d2b09563d6c5`.
- The connected Render workspace lists the Staging service; it does not currently list a Naffeez Production service.
- GitHub `main` remains at the Phase 4.2C base. Phase 4.2D checkout PR #9 remains Draft and unmerged to `main`; the Staging integration branch contains later stacked work.
- Supabase project `tglnolhzjapcbkzdwybe` is shared by the two app environments with environment-scoped rows. Staging checkout is enabled with Easypaisa active; COD and bank transfer are inactive. Production checkout is disabled.
- Staging database has 7 products, 16 variants, 2 inventory volumes, 1 customer profile, 0 saved addresses and 0 orders. The non-sample Blue Shirt has one active variant and 8 units, but the owner must confirm it is genuine launch content and complete the intended size/colour/stock setup.
- All 16 Staging inventory volume items currently have unknown unit acquisition cost. Profitability figures must not be treated as accurate until actual costs are entered.
- The 30-second / 2-hour website-login cooldown is enabled for Staging; Production login protection remains disabled.
- The Phase 4.2G application is deployed. Owner-provided Turnstile site/secret keys, enabled Turnstile toggles and the first Super Admin TOTP enrollment remain pending.
- Supabase Security Advisor still reports leaked-password protection disabled. Do not represent this as fixed. The custom progressive login cooldown applies to the Naffeez website login route; direct requests to Supabase Auth do not pass through that custom cooldown.

## Ordered release sequence

### Step 1 — Owner configuration (owner-owned; no delegated credentials)

**Purpose:** Finish the human-verification and owner identity setup on Staging.

Owner actions:
1. Create a Cloudflare Turnstile widget allowing the Staging hostname `naffeez-staging.onrender.com`.
2. Add `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` to the Render Staging service. The site key is public; the secret key must remain server-side and must never be committed.
3. Redeploy Staging after adding the environment variables.
4. Open Admin → Security & Support → Security settings and enable the administrator Turnstile check. Enable the customer recovery challenge separately after testing it.
5. Sign in using the designated Super Admin account and enroll TOTP with an authenticator app. Store recovery material securely.
6. Verify a later Super Admin login requires both password and TOTP and that the verified session is AAL2.

Acceptance:
- Human verification succeeds, fails closed when invalid/expired, and does not block customers when its toggle is intentionally off.
- Super Admin reaches the dashboard only with a verified TOTP AAL2 session.
- No developer or assistant receives the Turnstile secret, authenticator seed or Super Admin password.

### Step 2 — Staging content and business configuration

**Purpose:** Ensure the store contains genuine, correct information rather than test/sample content.

Owner/admin work:
1. Confirm launch products and remove, unpublish or clearly isolate all sample products.
2. Complete each real product's title, description, category, season/audience, price, compare-at price where appropriate, images/video, alt text and homepage placement.
3. Create the exact colour/size matrix for every product. For each colour, select available sizes (S/M/L/XL or the approved custom chart) and enter real quantities. Confirm sold-out sizes display correctly.
4. Enter real stock acquisition costs and supplier/purchase-volume details. Reconcile the 16 existing uncosted Staging inventory items without guessing historical costs; preserve unknown costs as unknown until supporting information is available.
5. Confirm delivery zones, COD coverage and the actual non-Lahore delivery fee for orders at/below PKR 5,000. Keep the current free-Lahore and over-PKR-5,000 nationwide rules only if the owner reconfirms them.
6. Confirm which payment methods will be used at launch and verify owner-supplied QR/account instructions. Do not activate COD or bank transfer without complete approved details and an operational process.
7. Complete owner-approved About, FAQ, size guide, shipping/returns, privacy and terms pages. Replace placeholder or draft text only after owner/legal review.
8. Confirm support contact details, WhatsApp destination and business hours.

Acceptance:
- Product pages show only genuine owner-approved launch content.
- Every purchasable variant has correct price and stock.
- Delivery quotes return the correct fee for approved test addresses.
- No test prices, sample photographs, unknown shipping fees or invented purchase costs are presented as facts.

### Step 3 — Staging customer and business acceptance

**Purpose:** Prove the complete customer-to-fulfilment workflow on Staging.

Required test data:
- A customer test account and a second customer account for ownership/IDOR checks.
- At least one genuine, published, in-stock product with complete size and colour variants.
- Saved delivery addresses in Lahore and at least one non-Lahore city. Use real business-approved delivery fees for the non-Lahore test.
- A controlled payment test approved by the owner. Do not use an uncontrolled or unapproved transfer.

Test cases:
1. Customer signup, email verification, login, logout and password reset.
2. Customer profile and delivery address create/edit/default/delete.
3. Login failure progression: first wrong password, second wrong password and 30-second cooldown, then next wrong attempt after cooldown and 2-hour cooldown. Check server enforcement and safe recovery availability.
4. Super Admin TOTP login, MFA enforcement, session history and sign-out-other-sessions.
5. Submit an account recovery request; review it as staff; request more evidence; approve/reject; verify reset email delivery; complete password reset and revoke sessions.
6. Browse catalogue, select colour/size, add to bag, modify quantity, remove item and verify unavailable/sold-out states.
7. Verify server quote, price integrity, address eligibility, shipping, vouchers and gift cards.
8. Create a Staging order using the approved payment method, upload a private receipt and verify/reject it through Admin. Uploading a receipt must never itself confirm payment.
9. Check customer order status and Admin order timeline.
10. Test cancellation, proof timeout, reservation expiry/release, dispatch stock deduction and duplicate/idempotent requests.
11. Test FIFO volume allocation, manual sales, stock adjustment, product-level cost and volume profit reports.
12. Verify one customer cannot access another customer's address, order, receipt, invoice or session data.

Acceptance:
- Record test case, account role, expected result, actual result and screenshot/log evidence.
- No cross-customer access, stock oversell, payment false-positive, duplicate order or privilege escalation.
- All failed cases fixed and rerun before Phase 5 sign-off.

### Step 4 — Complete remaining development

Create focused branches and PRs. Do not put unrelated changes in one unreviewed commit.

#### 4A. Invoice service and printing (new required scope)

Implement a server-authoritative invoice service:
- Generate an immutable invoice snapshot when an order reaches the configured invoice-eligible state. The snapshot uses order-time customer/address, items, variant, price, shipping, discounts, payment and seller details; changing a customer's address or a later product price must not rewrite an old invoice.
- Allocate a unique invoice number safely under concurrent order creation.
- Render a consistent print-ready invoice and downloadable PDF from the snapshot.
- Let a signed-in customer view, download and print only their own invoice from Account → Orders → Order Details.
- Let an authorized Admin/fulfilment role open, preview, download and print an invoice for an order they are allowed to manage. Sensitive actions remain server-authorized and audited.

**Manual print-size controls for both customer and Admin:**
- Provide a print preview and explicit size selector rather than forcing one paper size.
- Proposed presets: A4, A5, Letter, 80 mm thermal receipt, 58 mm thermal receipt, and 4 × 6 inch (approximately 100 × 150 mm) shipping/parcel label.
- Provide a custom width and height option with validated units (mm/inches), orientation, margin and scale controls. Apply the selected format to the print stylesheet/PDF and show the preview before printing.
- The selected paper size is a print layout preference; it must not alter invoice amounts, order records or the immutable invoice snapshot.
- Customer and Admin can choose a size independently. Super Admin can configure the default print preset and permitted presets; Admin can use the allowed presets but cannot alter seller/legal invoice identity unless separately authorized.

**Separate delivery-address label for Admin dispatch:**
- Provide a dedicated print action such as **Print parcel label** beside **Print invoice**.
- Generate the address block from the immutable order delivery-address snapshot, not the customer's current address-book entry.
- Include recipient name, delivery phone, full address line(s), city, province and postal code when supplied, plus order number/reference.
- Use the approved parcel-label size (initial preset 4 × 6 inch / about 100 × 150 mm) and allow manual size selection where the printer supports it.
- Keep invoice and parcel label as separate print layouts, with an option to print both in one action.
- Do not print internal notes, acquisition costs, staff-only details or unnecessary personal data on the invoice/label. Never invent a missing address field.
- Add tests for address snapshot correctness, custom paper size, browser print CSS, PDF/page dimensions, access control, invoice immutability and print preview.

Owner inputs required before invoice publication:
- Legal seller/business name and approved contact/address.
- Any required registration/tax fields, or explicit confirmation that a field is not applicable.
- Invoice numbering prefix/format and invoice issue timing.
- Currency/rounding and approved wording for payment status/returns.
- Logo and approved invoice/parcel-label design.

#### 4B. Transactional notifications and operational alerts

Implement the required notification/outbox service and tested provider adapter:
- Order placed/received confirmation.
- Payment receipt received, verified or rejected.
- Order accepted, packed, dispatched, delivered or cancelled.
- Invoice ready.
- Password/security notifications where appropriate.
- Admin new-order, pending-payment, stock and operational failure alerts.
- Retry, deduplication, delivery status, signed/idempotent provider webhooks and suppression/error handling.
- Keep marketing consent separate from transactional messages; do not start marketing campaigns without explicit opt-in and owner approval.
- Configure approved sender identity and DNS authentication (SPF, DKIM, DMARC) before enabling outbound mail.

#### 4C. Reservation expiry scheduler

Implement a reliable scheduled worker/cron mechanism for abandoned checkout and reservation cleanup. It must call the existing safe/idempotent expiry function, log outcomes, retry transient failures and alert on backlog. Test it while the store is idle; request-triggered lazy cleanup alone is not sufficient for launch operations.

#### 4D. Dependency and build reproducibility

- Identify the exact high-severity npm advisory using the current dependency tree.
- Apply a targeted compatible fix; do not run an unreviewed forced major upgrade.
- Commit the project's package lockfile and verify clean install, TypeScript, lint, tests and production build against the locked dependency tree.
- Record residual advisories with package, severity, affected path, fix/version and explicit accepted risk if unresolved.

#### 4E. Supabase migration ledger and security

- Reconcile duplicate/mismatched remote migration versions with repository source filenames before any future `supabase db push`.
- Verify local migration replay against an isolated local database; never use a destructive linked/remote reset.
- Recheck grants, RLS, Storage policies, RPC execution rights, indexes and Supabase issues after all schema work.
- Address the remaining leaked-password protection warning through an approved plan/configuration decision; do not claim it is fixed merely because the application has login throttling.
- Keep Staging and Production environment-scoped configuration separate.

Acceptance:
- New features have tests, docs and passing CI.
- Invoice printing works for both customers and authorized Admin staff, including custom paper dimensions and correct delivery-address labels.
- Transactional notification flows, expiry scheduler and dependency/migration tasks have observable verification evidence.

### Step 5 — Phase 5 QA, security, accessibility and performance

Freeze the candidate commit SHA and use synthetic/test data. Complete the full Phase 5 plan:
1. Requirements traceability and unit/component/integration tests.
2. Storefront, Product Studio, size/stock and checkout end-to-end tests.
3. Orders, payment, stock reservation/release, dispatch, vouchers and gift cards.
4. Invoice immutability, PDF/print sizes, parcel-label address accuracy and customer/Admin authorization.
5. Email/outbox/webhook delivery, consent, unsubscribe and admin alerts.
6. Authentication, TOTP, recovery, cooldown, rate limiting, CSRF/origin, IDOR and session tests.
7. RLS, grants, RPC and private storage tests using anon, customer A/B and each staff role.
8. Keyboard/screen-reader, focus, contrast and reduced-motion checks.
9. Responsive checks at 320, 375, 768, 1024, 1280 and wide desktop widths.
10. Performance and Core Web Vitals measurements for Home, Shop, Product Studio, Cart, Checkout, Account, invoice and Admin.
11. SEO, metadata, sitemap, robots, canonical URL and noindex checks.
12. Database/storage/email outage, scheduler retry, backup restore and application rollback exercises.
13. Remediate all critical/high issues and rerun regression tests.

Acceptance:
- Publish a QA report tied to an exact release SHA, with pass/fail/skipped counts, evidence, residual risks and owner-approved exceptions.
- No unresolved Critical or High issue; payment, inventory, invoice, authorization and customer privacy gates pass.

### Step 6 — Production release preparation (includes Hostinger domain connection)

**6A. Confirm the Production hosting target first**
- Decide whether the Production Next.js application will run on Render or another approved host. Hostinger is confirmed as the domain provider, but the production hosting target is not yet verified.
- Obtain the chosen host's exact custom-domain instructions and DNS target values from its dashboard. Do not guess A, AAAA, ALIAS or CNAME values.
- Create/configure the Naffeez Production service only after the owner approves the host, plan and budget.
- Keep the Staging URL and Staging service working throughout the domain cutover.

**6B. Connect the Hostinger-registered domain**
- Confirm the owner has access to Hostinger hPanel and the domain is active.
- Choose the canonical hostname (`naffeez.com` or `www.naffeez.com`) and redirect the other hostname to it.
- In Hostinger DNS Zone Editor, add only the exact root and `www` records required by the chosen production host (for example A/ALIAS for apex and CNAME for `www`, according to the host's instructions).
- Before editing, export/snapshot the current DNS zone. Preserve MX, SPF, DKIM, DMARC, verification TXT and any other email/service records. Do not change nameservers unless the owner intentionally wants to move all DNS management.
- Remove or replace only conflicting web records identified during review; do not delete unrelated DNS entries.
- Verify DNS resolution/propagation, provider-side domain verification and TLS/SSL issuance.
- Configure canonical redirects and confirm both apex and `www` resolve to the same intended site.
- Update production environment URLs, Supabase Auth site URL/redirect allowlist, callback URLs, email links, canonical metadata, sitemap and any CORS/allowed-origin configuration to use the final domain.
- Test HTTPS, redirect loops, login/signup/reset callbacks, order/email links and checkout on the custom domain.
- Keep Staging callbacks/URLs available for staging; never replace them with Production URLs indiscriminately.

**6C. Production service and data readiness**
- Configure Production environment variables and secret stores independently from Staging.
- Reconcile/verify all database migrations and apply reviewed Production schema changes only with backup and approval.
- Configure Production admin membership and mandatory Super Admin MFA.
- Populate owner-approved Production catalog, sizes, prices, real inventory and actual acquisition costs.
- Configure shipping, COD coverage, payment methods, QR instructions, invoice seller/legal details and support contacts.
- Configure transactional email provider/sender and SPF/DKIM/DMARC.
- Verify storage buckets, retention, backup/export and a tested restore procedure.
- Verify rollback to the last known-good application release and document migration rollback/recovery limitations.

**6D. Consolidated release PR**
- Review the complete Staging integration branch against `main`; do not merge the old Phase 4.2D PR in isolation.
- Resolve branch divergence and migration history; include all accepted Staging features and tests in a focused consolidated release PR.
- Run full CI on the exact release SHA and complete code review.
- Confirm Render/Production provider configuration and domain validation without enabling public checkout yet.

Acceptance:
- The production service is healthy on the final custom domain over HTTPS.
- Root/www redirects, Auth callbacks, email links and canonical SEO URLs are correct.
- Production database, secrets, admin access, content, backup and rollback are verified.
- Staging remains available and isolated.

### Step 7 — Owner approval and public release

Owner must explicitly approve:
- Final product catalogue, prices, quantities and photographs.
- Shipping fees/zones, COD policy, returns/exchanges, terms and privacy notice.
- Payment receiver details, QR images and manual verification procedure.
- Seller identity, invoice fields and print templates.
- Email sender, transactional copy and marketing consent configuration.
- Production hosting/domain budget and DNS change.
- Release SHA, unresolved risk register and rollout/rollback window.

After approval:
1. Merge the consolidated release PR into `main`.
2. Deploy the approved commit to the Production host.
3. Verify health, HTTPS, domain redirects, database and storage connectivity.
4. Run a limited Production smoke test with owner-approved test procedures.
5. Verify customer sign-in, product page, cart, delivery quote, payment pending state, Admin review, order status and invoice/parcel-label access without creating an unapproved real charge.
6. Enable Production checkout/payment methods only after the smoke test and owner authorization.
7. Monitor errors, orders, payment review, inventory, invoice jobs, notification queue, auth/security events and performance during the first 24–72 hours.
8. Keep a tested rollback path and an incident contact list.

## Hostinger references

- [Point a Hostinger domain to an external service](https://www.hostinger.com/support/4737652-how-to-point-domain-to-external-services/): use the production host's exact DNS targets; choose records or nameservers deliberately.
- [Manage Hostinger DNS records](https://www.hostinger.com/support/1583249-how-to-manage-dns-records-at-hostinger/): edit records in hPanel and preserve required mail/service records.
- [Hostinger DNS propagation](https://www.hostinger.com/support/4146975-what-is-dns-propagation-at-hostinger/): allow for global DNS propagation and verify record results.

Hostinger documentation notes DNS propagation can take up to 24 hours (occasionally longer) after changes. Do not promise an immediate cutover.

## Completion definition

Naffeez is ready for public release only when Steps 1–6 have objective evidence, Phase 5 has no unresolved Critical/High issues, the owner has approved every business/legal/payment/domain input, and Step 7 has been explicitly authorized. The public website is not declared launched simply because a Production deployment exists.
