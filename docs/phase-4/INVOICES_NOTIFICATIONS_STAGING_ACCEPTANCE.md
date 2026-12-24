# Naffeez — Invoice, Notifications and Operational Preview (Phase 4.2K)

**Target:** Staging only  
**Feature branch:** `phase-4-2k-invoices-notifications-release-readiness`  
**PR:** #27  
**Production status:** Not deployed; no Naffeez Production Render service exists in the connected workspace.

## Implemented on this branch

### Invoice snapshots
- New orders create an invoice snapshot from the order and line-item snapshots in the same transaction boundary as the `order_created` event.
- The invoice sequence is allocated per environment and year under a database row lock.
- The invoice snapshot stores seller, buyer/delivery address, line items, payment information and committed totals.
- The snapshot table is read-only to the application service role; an additional database trigger rejects update/delete operations.
- Older orders created before the migration create their first snapshot lazily when an authorised invoice page is opened. No order data is rewritten.
- Owner-configured legal seller data is copied into new invoices. Missing legal address/registration information is not fabricated.

### Print routes
- Customer invoice: `/account/orders/{orderId}/invoice`
- Customer invoice PDF: `/account/orders/{orderId}/invoice/pdf`
- Admin invoice: `/admin/orders/{orderId}/invoice`
- Admin parcel label: `/admin/orders/{orderId}/parcel-label`
- Admin invoice template preview: `/admin/invoices/preview`
- Admin parcel-label template preview: `/admin/invoices/preview/parcel-label`

Customer access checks the authenticated `user_id` against the order. Admin invoice routes require `invoices.manage`; parcel label routes require `dispatch.manage`. PDFs use private no-store headers.

Available print formats: A4, A5, Letter, 80 mm thermal, 58 mm thermal, 4 × 6 inch label and custom dimensions. Orientation, margins and scale are layout choices only; they do not change order amounts or snapshots. Browser/printer settings may still affect physical output.

Synthetic previews are labelled **STAGING PREVIEW / NOT A VALID INVOICE / NOT FOR SHIPPING**. They do not create orders, reserve inventory or send emails.

### Transactional notifications
Database order events create deduplicated outbox records and in-app customer notifications for:
- Order received and invoice ready.
- Payment proof submitted, verified or rejected.
- COD collection recorded.
- Order status changes including packed, dispatched, delivered and cancelled.
- Admin new-order and payment-review alerts.

Resend sends are server-side only and include a provider idempotency key. Failed requests retry with backoff, then enter a blocked state for Admin review. Transactional messages are distinct from marketing emails. No marketing campaign is triggered by this code.

### Maintenance endpoint and schedule
- Endpoint: `POST /api/internal/maintenance`
- Requires `Authorization: Bearer <CRON_SECRET>`.
- Runs the existing idempotent expired-reservation cleanup and then dispatches the email outbox.
- GitHub Actions workflow: `.github/workflows/naffeez-staging-maintenance.yml`, every 15 minutes on the default branch, plus manual `workflow_dispatch`.

The GitHub scheduled trigger only runs when this workflow is present on the repository's default branch. Before Staging mail/expiry automation can run:
1. Set a strong random `CRON_SECRET` on Render Staging.
2. Set the same value as the GitHub Actions repository secret `NAFFEEZ_STAGING_CRON_SECRET`.
3. Confirm the Staging environment is detected as `staging` (hostname is `naffeez-staging.onrender.com`; an explicit `NAFFEEZ_DEPLOYMENT_ENV=staging` is preferred).
4. Manually dispatch the workflow from the feature branch after configuration to validate the endpoint. The scheduled 15-minute trigger becomes active after the workflow is on the default branch.

### Resend configuration
Set in Render Staging only; do not use `NEXT_PUBLIC_*` variables:
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL` (sender on a verified domain)
- `SUPPORT_INBOX_EMAIL` (Admin notification destination; current intended inbox is `naffeezofficial@gmail.com`)

The code does not expose or read back secret values. Verify the sender domain, SPF, DKIM and DMARC in Resend/Hostinger. Test with an owner-controlled mailbox before customer testing.

### Owner invoice identity
Open Admin → Site Settings → Store Identity & Contact. Complete only verified details:
- Legal business name.
- Seller postal/street address.
- Business registration number if applicable.
- Tax registration number if applicable.
- Invoice prefix.

These fields are stored in the private environment-scoped store profile. New invoice snapshots capture the current values; existing snapshots do not change. Until a legal seller name and address are saved, the invoice page warns that the seller profile is incomplete.

## Required Staging acceptance (not yet demonstrated)

The current Staging database has **0 orders and 0 saved customer delivery addresses**. A complete customer-to-order acceptance run has therefore not been executed.

Owner/tester must:
1. Create or use an owner-approved Staging customer account.
2. Save a real test delivery address.
3. Confirm one non-sample published product has real active colour/size variants and stock. The current live inventory includes Blue shirt (8 units) and Plain Straight Regular Trouser (12 units); the owner must confirm that the catalog content/availability is appropriate for a test.
4. Confirm the below-PKR-5,000 nationwide delivery fee before testing an address outside Lahore. It is currently unset.
5. Keep COD and bank transfer inactive unless the owner has completed their setup. Easypaisa is currently the only active Staging payment method.
6. Submit an owner-approved controlled Staging order; verify payment proof manually in Admin. Receipt upload must not mark payment as paid.
7. Check customer order history, in-app notifications, transactional emails, invoice snapshot/PDF and Admin parcel label.
8. Change the order status through the normal Admin workflow and verify customer notification and dispatch label.
9. Confirm a retry from Admin Notifications & Email is idempotent and does not send duplicate email.

Do not fabricate stock, seller/tax details, delivery fees, customer identity or payment evidence.

## Current limitations and Production gate

- This migration has not yet been applied. Apply only after current PR CI passes and migration review is complete.
- Resend credentials and a verified Naffeez sender are not confirmed in Render Staging.
- GitHub Actions secret and Render `CRON_SECRET` are owner-configured; until supplied, the maintenance workflow cannot authenticate.
- The GitHub scheduled trigger is not yet active on the default branch.
- The invoice sender legal profile remains owner data.
- The Production service is not present in the connected Render workspace. Production hosting provider/plan, separate Production secrets, Hostinger DNS targets, production database/backup/restore, migration reconciliation and owner approval remain unresolved.
- This PR does not merge to `main`, create a paid Render resource, change DNS, enable Production checkout or declare a public launch.

## Validation required
- Current-head GitHub Actions: TypeScript, ESLint, unit tests and production build.
- SQL migration application and verification of RLS/grants/trigger existence.
- Render Staging build/live check.
- PDF preview in A4, thermal, custom and 4 × 6 formats.
- End-to-end checkout/payment test, email provider send, outbox retry and timed reservation-expiry check.
