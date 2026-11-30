# Phase 4.2C — Operational Order Management

**Status:** Implementation complete — Staging deployed, CI and database acceptance checks passed (2026-12-01). Owner visual review remains recommended before Production use.  
**Branch:** `phase-4-2c-operational-order-management`  
**Base commit:** `69271f6dbc657dc9451d3fea907e1c9beb641450` (Phase 4.2B merge)  
**Scope authority:** `docs/phase-4/PHASE_4_2_ADMIN_OPERATIONS_MVP.md`, final owner decisions approved 2026-11-29, delivery order item 3.  
**Goal:** Let authorized Naffeez staff record existing orders received by WhatsApp, phone, social or in person; maintain customer records; and operate a practical order/fulfilment queue without editing the database manually.

This sub-phase is separate from checkout, payment-proof review, invoice generation, courier API integration and transactional notifications. Those remain in 4.2D/4.2E.

## 1. Accepted 4.2C scope

### 4.2C-01 — Manual order capture
- Add an admin Orders workspace with order list, status/source/date filters, customer search and order-reference search.
- Create a manual order for `whatsapp`, `phone`, `social`, `in_person` or `other`.
- Capture customer name, mobile/WhatsApp, optional email, delivery address, city/area, optional province/postal code, delivery instructions, customer note and internal staff note.
- Add one or more line items with quantity and a PKR unit-price snapshot. The UI can select a current Naffeez product/variant or record a clearly labelled custom/manual line for an order that was agreed outside the storefront.
- Recalculate line subtotals, shipping and order total on the server. Do not accept client-submitted totals.
- Preserve product title, SKU, size, colour, unit price, quantity and line total as immutable order-time snapshots. Later product edits must not change historical orders.

### 4.2C-02 — Customer records
- Maintain deployment-environment-scoped customer records with name, phone/WhatsApp, optional email, optional staff note and optional link to an authenticated customer account.
- Reuse a matching customer record when the normalized phone matches within the same environment; allow an authorized admin to correct contact details.
- Show customer order history and last-order date in the admin workspace.
- Do not create customer Auth accounts or change customer-facing registration requirements in 4.2C.
- Order recipient/contact/address fields remain immutable snapshots, so later customer-record edits do not rewrite older orders.

### 4.2C-03 — Order lifecycle and fulfilment queue
- Implement the approved status vocabulary: `new`, `confirmed`, `processing`, `packed`, `ready_for_dispatch`, `dispatched`, `delivered`, `cancelled`, `returned`.
- Use explicit, validated status transitions; reject skipped/invalid transitions server-side.
- Show an order detail view with customer/order snapshots, line items, calculated totals, staff notes, status timeline and audit context.
- Provide actionable dashboard queues for new orders, orders in progress, packing/dispatch preparation and recently completed/cancelled orders.
- Record the actor, timestamp, old/new status and optional reason for each status change.
- 4.2C records manual status updates only. Courier booking, tracking integrations, customer dispatch messages and full invoice work are 4.2E.

### 4.2C-04 — Permissions and data isolation
- Every admin page/action calls `requireAdminPermission` on the server.
- `super_admin` and `admin` can create and manage manual orders and customer records.
- `fulfillment` can view order/customer details needed to pack and progress allowed fulfilment statuses; it cannot create orders, edit customer identity data, change store settings or manage payments/staff.
- `content_manager` cannot access orders or customer records.
- Data and reads/writes are scoped by `deployment_environment` (`staging` or `production`), determined server-side through `getDeploymentEnvironment()`.
- Order/customer tables have RLS enabled and no direct `anon`/authenticated table access. A server-only Supabase admin client is used only after the session and permission checks.
- Every privileged mutation is audited. An audit failure must not be reported as success.

## 2. Order state contract

Initial status is `new`. The default allowed forward path is:

```text
new -> confirmed -> processing -> packed -> ready_for_dispatch -> dispatched -> delivered
  \-> cancelled       \-> cancelled                                \-> returned
```

A delivered order may be marked `returned` after an authorized review. Cancelled and returned are terminal in 4.2C. Admins cannot silently rewrite status history; corrections are appended as new, audited events.

Role limits:
- `super_admin` / `admin`: all allowed order transitions, including cancellation/return.
- `fulfillment`: only the packing and fulfilment transitions (`processing -> packed -> ready_for_dispatch -> dispatched -> delivered`); no create/cancel/return.
- Other roles: no order access.

The precise transition graph will be encoded in one server-side/database transition command and tested for each allowed and rejected edge.

## 3. Stock handling — owner decision gate

The existing inventory tables enforce non-negative quantities, but the project plan explicitly leaves stock-reservation timing and expiry open. Therefore 4.2C must not silently decrement or reserve inventory when an order is created, confirmed or packed.

Until the owner approves the reservation point and expiry/release behavior:
- manual orders record product/variant references and immutable item snapshots;
- the order indicates that stock allocation has not been applied automatically;
- the UI clearly warns staff that stock is unchanged and must be managed through the existing audited Inventory screen;
- order creation/status changes do not modify `inventory_levels` or `inventory_movements`.

This avoids overselling assumptions and keeps the stock policy out of hidden application behavior. A later approved policy can add atomic reservation/release logic with concurrency tests.

## 4. Data model proposal

All business tables use `deployment_environment` and have indexes for their operational query patterns.

- `customers`: environment, optional auth-user link, name, phone, normalized phone, email, notes, created/updated actors and timestamps.
- `orders`: environment, generated human-readable reference, customer link, source, status, customer/address snapshots, subtotal/shipping/total in integer minor units, currency, customer/internal notes, stock-allocation marker, created/updated actors and timestamps.
- `order_items`: order link, optional product/variant links, immutable title/SKU/size/colour snapshots, quantity, unit-price snapshot and line-total snapshot.
- `order_events`: append-only order timeline with event type, old/new status, note, actor and timestamp.

Order numbers are unique per environment and non-guessable enough for internal reference display; they are not authorization tokens. Customer/order pages must never authorize by order number alone.

Money is stored as integer minor units (PKR × 100). Shipping amount is explicitly entered for a manual order; do not invent delivery fees or reuse unpublished Store Settings values.

No payment-proof, payment-review or invoice tables/workflows are part of this phase.

## 5. Acceptance tests

### Manual order and customer
- Owner/admin can create a WhatsApp, phone, social, in-person or other manual order.
- Required customer phone/name/address and at least one valid line item are enforced.
- Repeated orders for a matching normalized phone in the same environment reuse the customer record without changing old order snapshots.
- Staging and Production customers/orders cannot be read or mutated across environments.
- Invalid product/variant combinations, inactive variants, negative quantities, excessive quantities, invalid prices and negative shipping are rejected.
- Server totals equal the sum of server-validated line totals plus shipping; client-supplied totals are ignored.
- Duplicate form submissions cannot create duplicate orders (idempotency token/command key required).

### Fulfilment and history
- Every allowed status transition succeeds and appends exactly one timeline event.
- Every forbidden transition and forbidden role attempt is rejected without changing the order.
- Customer/order notes and old line snapshots remain unchanged after a customer/product edit.
- Search, source/status/date filters and pagination do not leak other deployment environments.
- Audit events include safe actor/action/entity/before/after information and omit unnecessary sensitive fields.

### Security and quality
- Anonymous, customer-only and content-manager requests cannot read orders/customers or invoke mutations.
- Fulfillment staff cannot create orders, edit customer data, cancel or return orders.
- No client component imports the Supabase admin client or service-role secret.
- No order status change modifies stock until the owner approves that rule.
- TypeScript, ESLint, unit tests, database tests and production build pass.
- Staging browser review confirms manual order entry, list, customer history and fulfilment queue.

## 6. Out of scope / later phases

- Customer-facing checkout and payment selection: 4.2D.
- COD reconciliation, QR instructions, receipt upload/proof review and payment verification: 4.2D.
- Immutable invoice generation/PDF/printing and customer invoice delivery: 4.2E.
- Courier booking, tracking integration, dispatch notifications and email/in-app notifications: 4.2E.
- Voucher earning/redemption, referrals and marketing notifications: 4.2E.
- Paid gateways, WhatsApp Business API and courier provider integrations: later approval.

## 7. Implementation sequence

1. Add additive, environment-scoped tables, RLS, indexes and service-role-only transactional RPCs.
2. Generate and commit matching Supabase TypeScript types; verify schema and RLS in the Naffeez Supabase project.
3. Implement customer/order query helpers and admin server actions.
4. Implement Orders list, manual order form, order detail and status timeline.
5. Implement Customers search/history and fulfilment dashboard queues.
6. Add role, environment, money snapshot, idempotency and state-transition tests.
7. Deploy the feature branch to Naffeez Staging and perform browser QA.
8. Obtain owner review before merging; do not deploy Production without separate owner acceptance.

## 8. Open owner decision

**Stock reservation point and expiry/release policy** remains unresolved. This phase deliberately leaves automatic inventory reservation disabled until the owner approves when stock should be reserved (e.g., order creation vs confirmation), how long it is held, and how cancelled/returned orders release or adjust it.


## 9. Completion and verification record — 2026-12-01

**Validated commit:** `9e600e119975e3ab6ddb1f4d13f32431fa51ac14`  
**Pull request:** [#8 — Phase 4.2C: Operational Order Management](https://github.com/hamza131zara/Naffeez/pull/8)  
**CI:** [Run #417](https://github.com/hamza131zara/Naffeez/actions/runs/46513073049) passed dependency installation, TypeScript, ESLint, unit tests and production build.  
**Render Staging:** deployment `dep-dc6uabt9el5s73ehm150` is Live on the validated commit at [naffeez-staging.onrender.com](https://naffeez-staging.onrender.com). No Production service was deployed.

### Order workflow acceptance
- The applied database migrations `20261130200854_operational_order_management` and `20261130201322_operational_order_atomic_admin_updates` are present in Supabase migration history.
- Environment isolation, RLS, service-role-only table grants and role-checked RPCs were inspected against the remote database.
- A fresh rollback-only transaction verified duplicate idempotency, normalized-phone customer reuse, server-computed PKR subtotal/total, six allowed forward transitions, rejection of delivered-to-confirmed, order note/customer correction audit paths, immutable order-time snapshots, and unchanged inventory.
- The smoke test transaction was rolled back. Follow-up counts remained zero for Staging customers, orders, order items and order events. The tested Hoodie M inventory remained 4 on-hand / 0 reserved.
- The Orders screen includes reference/customer/phone search, status/source/date filters and pagination. Customer detail includes order history. All operational reads/actions scope to the server-selected deployment environment.

### Public stock visibility acceptance
- Migration `20261130210313_public_variant_available_quantity` adds a generated `quantity_available = quantity_on_hand - quantity_reserved` field.
- Public roles can read only that sellable quantity for active variants of published products. Raw `quantity_on_hand` and `quantity_reserved` remain inaccessible to `anon` and `authenticated`.
- Product Studio displays a remaining count beside each size and disables sizes at zero. Products with no remaining units display `Out of stock`.
- All five Staging sample products and 15 active variants were inspected; current sample quantities are positive (3–6 units).
- A rollback-only `anon`-role test set one variant to zero on-hand and another to fully reserved. Both were returned as zero available / out of stock, while a positive-stock size remained available. The transaction rolled back and the original sample quantities were verified unchanged.

### Remaining boundary
The owner-approved stock reservation point, hold expiry and release/adjustment behavior remain intentionally unresolved. Manual orders are marked `not_applied`; neither order creation nor fulfilment transitions reserve or deduct inventory. This is a prerequisite decision for checkout/stock reservation in Phase 4.2D, not an unfinished 4.2C function.

A connected interactive browser session was not available for a screen-by-screen human UI walkthrough during this run. The Staging deployment and server startup were verified; the owner should still inspect the deployed Orders, Customers and Product Studio screens before any Production release.
