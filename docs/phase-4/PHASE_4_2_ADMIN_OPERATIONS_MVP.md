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
