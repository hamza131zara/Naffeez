# Phase 4.2 — Admin Operations & Commerce MVP

**Branch:** `phase-4-2-admin-operations-mvp`  
**Base:** Phase 4.1 merged into `main` (squash commit `395eac5341bfe113cec2dd86cdf6a358c316259b`)  
**Goal:** Let the Naffeez owner manage store content, products, existing/manual orders, online orders and dispatch from one secure admin console. Prioritize an operational MVP over optional styling/AI features.

## Current verified baseline

- Phase 4.1 storefront is accepted and merged into main.
- The Supabase foundation currently has categories, collections, products, product media, variants, inventory levels/movements/reservations, private admin membership/audit/settings tables and a private product-media storage bucket.
- RLS is enabled and public catalog reads are limited to active/published data.
- The admin route is still a setup placeholder. There is no complete admin login/dashboard or admin CRUD workflow yet.
- The checkout route is still a setup placeholder. The cart is browser-local and is not an order.
- There are no orders, payment records, receipt-proof workflows, invoices or fulfilment/dispatch records yet.
- The existing private `store_settings` table is a natural source for admin-managed store configuration, but it needs an authenticated, audited server-side access path.
- Do not assume that an existing inventory schema means stock reservation and order processing are implemented; they are not.

## Product direction and launch assumptions

- Launch with men's clothing only.
- Keep the accepted storefront design, logo, typography and Light/Dark themes.
- The owner needs to record orders already received by WhatsApp, phone or in person, as well as new website orders. **Manual order entry is therefore a first-class MVP requirement**, not a later convenience.
- Launch payment methods: Cash on Delivery (COD) and manually verified QR/bank/Easypaisa transfer. Do not integrate a paid payment gateway without owner approval.
- Dispatch initially uses manual courier selection and tracking-reference entry. Courier API integrations can follow after the owner selects a courier and supplies approved credentials.
- No real store address, opening hours, delivery rules, returns policy or payment instructions are assumed. These start empty/unpublished and are set only by an authorized owner/admin in Store Settings.
- Prefer guest checkout for the first release to avoid delaying launch on a full customer account system. Use non-guessable, scoped order-access tokens for customer invoice/receipt actions; never authorize access using an order number alone.
- All prices, discounts, shipping charges, stock availability and totals must be recalculated/validated on the server.

## Delivery order — minimize time to operational use

### 4.2A — Secure Admin Foundation (P0)

1. Implement an owner/staff login and logout flow using Supabase Auth.
2. Disable public admin registration. The first owner account is provisioned by a controlled invite/one-time setup procedure, not an open registration form.
3. Enforce server-side authentication and role checks on every admin page, route handler and server action. Hiding UI is not authorization.
4. Use the existing private admin-membership table and define explicit roles/permissions, initially:
   - `owner`: all settings, users, payments, catalog and orders.
   - `admin`: normal store operations and content management; cannot remove/change the owner.
   - `fulfillment`: customer/order details needed to pack and dispatch; no secrets or global settings.
   - `content_manager`: products/media/collections/journal/site content; no payment verification or staff administration.
5. Add a protected admin shell/navigation and an operational dashboard with new orders, orders awaiting payment review, orders ready to pack, low-stock items and recent activity.
6. Add audit logging for every privileged mutation, recording actor, action, entity, timestamp and safe before/after values. Never record API secrets or private receipt contents in audit JSON.

**Acceptance:** anonymous users cannot load admin data or call admin mutations; staff without a permission cannot perform an action by calling an endpoint directly; the owner can sign in and access the dashboard; all writes create audit events.

### 4.2B — Owner Store Settings + Social Links (P0)

Create an Admin > Store Settings area backed by the private `store_settings` table, with validated settings schemas and safe server-only read/write operations.

Owner-editable fields (blank/unpublished until saved):
- Store display name and support email/phone/WhatsApp.
- Initial support WhatsApp supplied by the owner: `03716499220` (international link target: `https://wa.me/923716499220`); prefill it in Store Settings and use it on the public Contact page.
- Physical address, map/directions URL and opening hours.
- Delivery coverage areas, fee rules, estimated delivery text and free-delivery threshold (only when the owner supplies values).
- Shipping, cancellation, exchange and returns policy text.
- Payment methods and instructions, including uploaded QR image, account title and masked/limited account reference as the owner approves.
- Homepage announcement text and campaign media (image/video/poster).
- Footer social profiles: Facebook, Instagram, TikTok and Threads.
- Contact/support details and public FAQ/policy content.
- Journal/collection publication controls and homepage section visibility.

The user supplied these initial social profile URLs:
- Instagram: `https://www.instagram.com/naffeezofficial`
- Facebook: `https://www.facebook.com/share/1JUA8MGvGM/`
- TikTok: `https://www.tiktok.com/@naffeezofficial` (normalize the supplied trailing `?` away)
- Threads: `https://www.threads.com/@naffeezofficial`

Seed these as editable draft settings or show them prefilled in the first owner setup; do not make unsupported assumptions about other fields. Render only enabled social links. Add a real Threads SVG icon, not a Unicode glyph.

**Integration secrets:** Keep `GROQ_API_KEY`, `RESEND_API_KEY`, Supabase secret keys and similar credentials in Render's server-side environment (or a properly encrypted secret store). The admin console may show configured/missing status and run safe connection tests, but must never display or return the secret value. Do not put secrets into `NEXT_PUBLIC_*`, regular `store_settings`, logs, audit events or browser responses.

### 4.2C — Product, Media and Inventory Admin (P0)

- Create, edit, save draft, publish, unpublish and archive products.
- Manage categories, collections and collection ordering.
- Manage product title, slug, description, fabric/material, fit, season, price, active variants, SKU, size, colour and variant price override.
- Upload/reorder product gallery, zoom and variant media to the private product-media bucket; validate size/type and sign URLs only for authorized users.
- Adjust SKU-level stock and low-stock thresholds with reason-coded inventory movements.
- Prevent negative stock; reconcile edits with inventory history rather than silently overwriting history.
- Provide preview before publishing and clear validation errors.

**Acceptance:** real products can be created and published through the admin UI and immediately appear on the public storefront; inventory edits are auditable and cannot create negative stock.

### 4.2D — Orders & Manual Fulfilment (P0, start early)

Build an order system that the owner can use for existing orders without waiting for website checkout.

- Admin can create a manual order for WhatsApp, phone, social or in-person orders.
- Capture customer name, mobile/WhatsApp, optional email, delivery address, city/area, customer note, source, product/variant, quantity, unit price snapshot and shipping amount.
- Search, filter and sort orders by status, date, customer, phone, source, payment state and order reference.
- Order detail shows line items, totals, customer details, notes, payment history, receipt review, status timeline and audit trail.
- Statuses: `new`, `confirmed`, `processing`, `packed`, `ready_for_dispatch`, `dispatched`, `delivered`, `cancelled`, `returned`.
- Record courier, tracking number/URL, dispatched time and delivery outcome manually until a courier integration is selected.
- Preserve immutable order-line and invoice snapshots; do not recalculate old orders from current product prices.
- Support customer search/history while limiting access to authorized staff.

**Acceptance:** owner can enter an existing customer order, pack it, mark it dispatched with a courier/tracking reference, and mark its delivery outcome without editing the database manually.

### 4.2E — Customer Checkout, Payments and Proof Review (P0)

- Replace the local-only cart checkout placeholder with a real server-validated guest checkout.
- Collect customer name, phone/WhatsApp, email if available, delivery address/area, customer notes and selected product variants.
- Calculate product subtotals, current variant prices, stock and shipping totals on the server.
- Support COD and owner-configured QR/bank/Easypaisa instructions only. Reject checkout when required delivery/payment settings are incomplete.
- Create orders and reserve/reduce inventory atomically to prevent overselling and duplicate submissions.
- Provide a secure customer order-confirmation/access route using a cryptographically random scoped token, not a sequential order ID.
- Allow customers to upload a receipt image/PDF to a private payment-proof bucket with server-side MIME/size validation and scoped order authorization.
- Preserve the accompanying customer message and submitted timestamp.
- Receipt upload sets payment state to `verification_pending`, never `paid`. Only an authorized admin may verify/reject it and record reviewer/time/reason.
- COD remains unpaid until its configured collection/confirmation point.
- Send an idempotent admin email (Resend) for new orders and submitted payment proofs; show an in-app admin notification queue.

### 4.2F — Invoice & Dispatch Experience (P0)

- Provide invoice views for customer (secure order access) and admin (role-checked access).
- Generate invoices from immutable order snapshots with a unique invoice reference and owner-approved seller/tax fields.
- Add print layouts for A4 and 80 mm thermal receipt, plus a scale/layout control and print stylesheet.
- Explain browser/printer limits: the application can choose layout/scale and CSS page settings, but physical dimensions also depend on the print dialog and printer driver.
- Allow admin to print packing slips and copy/share a dispatch tracking link.
- Record status changes and notify customers through configured channels; WhatsApp API integration is not assumed or included until chosen/configured.

## MVP admin navigation

1. Overview
2. Orders
3. Products
4. Inventory
5. Customers
6. Collections
7. Journal & Pages
8. Store Settings
9. Payments & Receipt Review
10. Notifications
11. Staff & Permissions (owner only)
12. Activity / Audit Log (owner/admin)

The admin should control all customer-visible store content and operational workflows listed above. A control must not appear active unless its backing server operation exists.

## Security and data rules

- Supabase Auth establishes identity; admin membership is verified server-side on every privileged operation.
- Keep RLS enabled. Public roles can read only enabled public settings and published catalog content. Payment proofs, invoices, customer data, orders and membership records are private by default.
- Use a server-only Supabase secret client only after verifying the signed-in user's admin role. Never import it into Client Components.
- Do not trust client-provided price, discount, shipping fee, order total, payment state, stock quantity or role.
- Use SQL/RPC transactions for inventory reservation and order/payment transitions that must be atomic.
- Use idempotency keys for customer checkout, payment-proof email and other retriable requests.
- Use private Storage buckets and short-lived signed URLs for receipts and other restricted documents.
- Audit all privileged state changes; do not log secret credentials or receipt image bytes.
- Validate and sanitize URLs (HTTPS), file type/size, text lengths, upload ownership and role permissions.
- Use shared/distributed rate limiting for public forms and uploads before production; the existing in-memory throttles are staging-only guards.

## Owner decisions to capture inside the Admin Settings UI

These do not block building the empty fields/forms, but must be configured before accepting real customer orders:
- Verified store address/map and opening hours (if there is a customer-facing physical location).
- Delivery cities/areas, fee rules and delivery estimate.
- COD coverage and any COD limits.
- Approved QR images, account title and payment instructions.
- Shipping, cancellation, exchange and returns policy.
- Invoice seller details, numbering format and tax fields, if applicable.
- Initial owner/admin login email and any staff roles.
- Courier(s) the owner actually uses; for the MVP, manual dispatch entry is sufficient.
- Verified Resend sender domain and support inbox; Groq key/model for AI chat.

## Out of MVP unless specifically prioritized

- Paid payment gateway integration.
- Automatic courier booking/label generation.
- WhatsApp Business API automation.
- Customer account/wishlist sync and loyalty.
- AI Style Studio / virtual try-on.
- Advanced discount campaigns, subscriptions and analytics beyond basic operations.
- Automated stock purchasing/supplier management.

## MVP completion gate

Do not call the MVP ready until:
1. Owner can log in securely and manage products/media/prices/variants/stock.
2. Owner can add an existing/manual order, create a website order, and search/manage both.
3. Server accurately calculates totals and protects inventory against duplicate/overselling checkout.
4. COD and QR proof submission work with the correct verification states.
5. Owner can review proofs, verify/reject payments, issue invoices, print, mark packed/dispatched/delivered and record courier tracking.
6. Customers can safely access their own invoice/proof submission route without seeing other customers' records.
7. Admin settings control social links (including Threads), hero media, store contact/location/hours, delivery/returns/policies and payment instructions.
8. Admin notifications/email, audit history, role tests, RLS tests and full CI all pass.
9. The live Render service has the matching production environment variables, migration history, storage policies and verified domain.


---

# Final owner decisions — MVP v1 (approved 2026-11-29)

This section supersedes any earlier conflicting assumption in this document.

## 1. Admin navigation and complete control

The exact top-level navigation is:

1. Overview
2. Orders
3. Products
4. Inventory
5. Customers
6. Collections
7. Journal & Pages
8. Store Settings
9. Payments
10. Notifications
11. Staff & Permissions
12. Activity Log

The admin controls:
- Products: create, edit, draft, publish, archive and delete.
- Inventory: stock, SKUs, sizes, colours, low-stock thresholds and movement history.
- Orders: receive, manually create, confirm, cancel, process and fulfil.
- Customers: contact details, profile, addresses, order history and notifications.
- Payments: COD, QR, bank transfer, payment proofs, review and verification.
- Invoices: create, customer/admin view, print in adjustable A4/thermal layouts and share securely.
- Dispatch: courier, tracking reference/URL, packing, dispatch and delivery status.
- Homepage: hero video/images, poster, announcement and section visibility/order.
- Social: Facebook, Instagram, TikTok and Threads links, enable/disable and ordering.
- Store settings: verified address, map, hours, coverage, delivery charges, shipping/returns and payment instructions.
- Support: contact enquiries, customer chat support and support queue.
- Integrations: Groq and email configuration status, safe health checks and missing-config visibility.
- Staff: owner-controlled invitations, roles and revocation.
- Activity: searchable audit history of privileged changes.

Invoices and dispatch are functions under Orders/Payments, not additional top-level navigation items. No button should appear active unless its secure server-side action exists.

## 2. Super Admin and staff invitations

- The first and sole owner is `super_admin`, established through a controlled one-time bootstrap/invitation.
- There is no public admin registration.
- Super Admin may invite staff through expiring, single-use invitation links sent to the intended email address. The invited email must authenticate before membership activates.
- Initial roles: `super_admin`, `admin`, `fulfillment`, `content_manager`.
- Only Super Admin can manage roles, invite/revoke staff and change critical store/payment settings. No staff role may demote, remove or replace the Super Admin.
- The owner's email is a deployment-time value. Code and schema can be built before the email is supplied, but activation of the first Super Admin requires it.
- Owner-confirmed bootstrap email: `naffeezofficial@gmail.com`. Configure it as the Render server environment variable `NAFFEEZ_SUPER_ADMIN_EMAIL`; do not hardcode it or expose the Supabase secret key.

## 3. Customer accounts: mandatory before checkout

- Guests may browse all public pages/products/journal and use the Groq assistant without signing in.
- A customer must register/sign in before checkout and before accessing their private order, payment, invoice or address history.
- MVP authentication: Supabase email/password, email verification and password reset. Collect full name and mandatory mobile/WhatsApp number. Do not require SMS OTP in v1; this needs a separate SMS provider and may cost money.
- Customer account area: edit name/mobile/email preferences, add/edit/remove multiple delivery addresses, view orders, invoices, payment proof submissions, vouchers/referrals and notifications.
- Customers can access only their own records through server authorization and RLS.
- Transactional updates are separate from optional marketing emails. Customers can opt in/out of new arrivals, journal articles and promotions without suppressing order/payment/dispatch notifications.

## 4. Working notifications

- Admin notifications: new online/manual orders, new contact requests, receipt uploads/payment review, low stock, failed integrations and relevant order changes.
- Customer in-app notifications: order confirmation, payment proof received, payment verified/rejected, processing, packed, dispatched/tracking, delivered, cancellation/return, voucher earned and opt-in announcements.
- Email events use Resend when configured and an idempotent outbox/notification record to prevent duplicate messages.
- Admin can compose and send new-arrival, Journal/article and offer announcements to opted-in customers; preserve consent and unsubscribe.
- Each delivery records queued/sent/failed status and supports safe retry. Do not claim WhatsApp Business API or browser push notifications are included in v1.

## 5. Owner-controlled coupons, vouchers and referrals

### Next-purchase voucher
- Initial preset: a customer earns a 15% voucher after a qualifying completed purchase with merchandise subtotal strictly greater than PKR 4,000.
- Qualifying order must be delivered and fully paid. Cancelled, refunded, returned or unpaid orders do not qualify. Shipping is excluded from the threshold.
- Voucher is customer-bound, single-use and automatically validated/applied on the next checkout.
- Super Admin can change the threshold, reward, expiry, minimum next-order amount, max discount, stacking rules and product/category exclusions. The preset values are not hardcoded.
- Enforce idempotent reward issuance per qualifying order.

### Replacement/exchange delivery
- Authorized admin marks a replacement/exchange order and links it to the original order.
- Once the customer has paid the amount due for that replacement order, nationwide delivery in Pakistan is free.
- Eligibility is enforced server-side and recorded in the order timeline and audit log.

### Referral coupons
- Super Admin can create/pause/expire referral campaigns and define the reward rules.
- Generate unique referral codes/links and track the referrer and referred customer.
- Reject self-referrals and duplicate claims; issue rewards only after the referred customer's first qualifying order is delivered and fully paid.
- Admin controls reward type/value, whether referrer/referred/both benefit, expiry, minimum spend, use limits and exclusions. Do not invent a reward value before the owner configures it.
- Customers can see their own referral code/link, referral status and earned/used vouchers.

## 6. Social footer animation and supplied URLs

The exact initial profiles are:
- Instagram: `https://www.instagram.com/naffeezofficial`
- Facebook: `https://www.facebook.com/share/1JUA8MGvGM/`
- TikTok: `https://www.tiktok.com/@naffeezofficial` (strip the trailing question mark)
- Threads: `https://www.threads.com/@naffeezofficial`

The previous code contains basic hover CSS but gates Facebook/Instagram/TikTok on Render variables and omits Threads. Therefore, the supplied icons were not guaranteed to appear on the actual footer. Phase 4.2 must show all four initial links without requiring Render variables, add a Threads-style SVG icon and implement the requested compact animated social card (theme-matched surface, “SOCIALS / FOLLOW NAFFEEZ” label, icons lifting/revealing on hover/focus, small icon motion and subtle platform accent). Keep links visible/tappable on touch devices and support reduced motion.

Later, the owner can edit, enable/disable and reorder social URLs in Admin > Store Settings > Social Links without editing Render variables.

## 7. Environment variables and business facts

- Defer API-key configuration until the MVP feature work is ready for integration testing. Build the integration status/settings surfaces now.
- API secrets remain server-side. Never expose keys in `NEXT_PUBLIC_*`, plain JSON settings, audit logs or client responses.
- Store address, map link, opening hours, delivery coverage/fees, shipping/returns and QR/account payment instructions are ordinary owner-managed data, initially blank/unpublished. They are entered only from the protected admin dashboard.
- Hero media and announcement content are also controlled through Admin > Store Settings.

## 8. Updated delivery order and release gates

1. **4.2A:** Super Admin bootstrap, customer auth/profile/address foundations, protected admin shell and roles.
2. **4.2B:** Admin Store Settings, animated four-platform social footer, homepage/content controls, product and inventory CRUD.
3. **4.2C:** Existing/manual order entry, customer records and fulfilment dashboard.
4. **4.2D:** Signed-in customer checkout, COD/QR payment, receipt uploads, admin review.
5. **4.2E:** Invoices, dispatch tracking, notifications, earned vouchers, referral campaigns and customer notification preferences.

Prioritize a usable owner dashboard and manual orders early, so the owner can enter and dispatch existing orders while customer checkout is being finished. Every sub-phase gets its own PR, CI and Render Staging review. Do not merge/deploy Production before the owner accepts its staging preview.

The MVP is not complete until admin capabilities, customer account rules, transactional/marketing notifications, order/dispatch workflows and voucher/referral rules are backed by tested server operations and RLS/authorization checks.


## Phase 4.2C completion record — 2026-12-01

The Phase 4.2C delivery-order item (manual/existing orders, customer records and fulfilment) is implemented, validated on CI run #417 and deployed to Render Staging commit `9e600e119975e3ab6ddb1f4d13f32431fa51ac14`. See `PHASE_4_2C_OPERATIONAL_ORDER_MANAGEMENT.md` for database, stock-availability and rollback-only acceptance evidence.

The next delivery item is **4.2D — Customer Checkout, Payments and Proof Review**. The signed-in checkout requirement in the final owner decisions supersedes the earlier guest-checkout assumption above. Do not activate checkout until delivery/payment settings are approved and the stock reservation point, expiry and release behavior are explicitly decided.
