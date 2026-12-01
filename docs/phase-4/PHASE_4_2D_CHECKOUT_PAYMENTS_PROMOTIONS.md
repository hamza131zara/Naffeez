# Phase 4.2D — Customer Checkout, Payments and Promotions

**Status:** Deployed to Render Staging; CI and database hardening are verified. Browser acceptance, owner configuration and migration-ledger timestamp reconciliation remain pending.  
**Branch:** `phase-4-2d-checkout-payments-promotions`  
**Base:** Phase 4.2C merge commit `1fc02cb9476360872a7053d0b5bf64a3867c6585`.

## 1. Customer checkout

- Guests can browse, but checkout requires a verified signed-in Supabase customer.
- Checkout loads the customer’s own saved delivery addresses and active environment payment methods.
- The browser submits only variant IDs, quantities, address ID, payment method, voucher code and gift-card code. It does not submit trusted unit prices, shipping fees, discounts or totals.
- The database quote calculates current catalogue prices, active variant stock, address/delivery-zone match, shipping, voucher eligibility and gift-card balance.
- Final order creation recalculates and validates those values again inside the order transaction. Idempotency keys prevent duplicate order creation.
- Demo/sample products with a `sample-` slug are blocked from customer checkout.

## 2. Delivery and payment

Admin > Checkout Settings manages:
- Delivery zones matched by city, optional province and optional postal-code prefix.
- Shipping fee and free-shipping threshold in integer PKR minor units.
- COD and prepaid eligibility per zone.
- Checkout enable/disable per environment.
- QR/COD reservation hold windows.
- COD, Easypaisa and bank transfer display name, account title/reference, bank name, customer instructions and QR asset.

Payment methods remain inactive by default. QR assets and customer payment receipts use separate private Storage buckets. A signed-in customer can upload a JPG, PNG or PDF receipt up to 5 MB to their own order folder. Staff review a receipt and either verify or reject it with a reason. COD collection is separately recorded by staff; it is not represented as an automated bank integration.

## 3. Atomic inventory reservation

Checkout order creation reserves all variant quantities transactionally. If any line fails current stock validation, the entire order transaction fails without partial reservations. Inventory is held while payment/order is pending.

- Proposed QR hold default: 30 minutes.
- Proposed COD hold default: 24 hours.
- Submitting a payment receipt or confirming a COD order pauses expiry.
- Rejection, cancellation and expiry release reserved stock.
- Dispatch converts a reservation to an inventory deduction and movement.
- A returned dispatched garment is not automatically put back into available stock; it must be inspected and handled through Inventory.
- Expiry cleanup runs when storefront catalogue, checkout quote or order-creation requests invoke the cleanup function. A background scheduler is not configured yet; if the store is idle, expired holds are released on the next relevant request.

**Owner decision gate:** the 30-minute QR and 24-hour COD defaults are proposed operational defaults. The owner must confirm or change them before checkout is enabled. Manual 4.2C orders remain `not_applied` until the stock policy for manually entered sales is approved.

## 4. Voucher and gift-card decision

Voucher campaigns and stored-value gift cards are separate instruments.

Admin > Promotions & Gift Cards supports:
- Categories: next-purchase, event/seasonal, gift/customer reward and other.
- Percentage discounts: 5%, 10%, 15%, 25% and 30%.
- Fixed PKR discounts and free-delivery rewards.
- Minimum merchandise subtotal, maximum discount cap, campaign start/end, global redemption limit, per-customer limit and first-order-only rule.
- Include/exclude product and category selection.
- Pause/activate campaign controls.

The initial next-purchase form defaults to a minimum merchandise spend of PKR 5,000.01, which means **strictly more than PKR 5,000**; shipping is excluded. Admin can change this value per campaign. One voucher can be applied to an order together with one valid stored-value gift card.

Gift cards hold a PKR balance. The full random code is shown once when an admin issues it; only its SHA-256 hash and final four characters are stored. Balance issuance, redemption and refund are recorded in a ledger. Cancelled/returned orders restore redeemed gift-card value and release voucher redemption. A redeemed card cannot be used twice concurrently because balance changes are transactionally locked.

## 5. Safety defaults

- Staging and Production checkout settings are created with checkout disabled.
- COD, Easypaisa and bank-transfer methods are inactive in both environments.
- No delivery zone, delivery charge, bank details, mobile/account reference or QR image has been fabricated or seeded.
- Production data has not been used for checkout tests.
- Supabase business tables are RLS-protected; service-role data operations are called only from server actions after customer/admin authorization.
- No paid payment gateway or automatic bank verification is included.

## 6. Operational scheduler limitation

The Supabase `pg_cron` extension could not be enabled because the managed project reported dependent grants in its existing `cron` schema. No Cron job was created. The current implementation invokes expiry cleanup during catalogue browsing and checkout quote/order requests; it is not a guaranteed minute-by-minute background sweep while the store is idle. A scheduled worker remains a follow-up before treating expiry as fully autonomous.

## 7. Deployment verification and migration-ledger reconciliation

- Existing Render service `naffeez-staging` now tracks `phase-4-2d-checkout-payments-promotions`.
- Successful Staging deployment: `dep-dc6vvok9v7es73f20tl0`, commit `23e7b7f6547d94b59347423d4385340a75642208`. Render build and service startup succeeded; Next.js reported Ready and includes the `/checkout` route.
- GitHub Actions passed on that commit: TypeScript, ESLint, 99/99 unit tests and Next.js production build.
- The three follow-on hardening SQL files were applied successfully to Supabase project `tglnolhzjapcbkzdwybe`. The migration tool recorded generated ledger versions `20261130231552`, `20261130231555` and `20261130231557`, using the same migration names as the source files.
- The repository's corresponding source-file versions are `20261201000500`, `20261201001000` and `20261201002000`. Supabase compares migration timestamps, so the generated ledger entries and source filenames must be reconciled before a future `db push`. After linking the local repository to this project, run:

```bash
supabase migration repair 20261130231552 20261130231555 20261130231557 20261130235631 --status reverted
supabase migration repair 20261201000500 20261201001000 20261201002000 20261201050000 --status applied
supabase migration list
```

- Confirm all four source versions appear as applied and all four generated versions no longer appear before running `supabase db push`. This repair changes migration history only; it does not alter the SQL already applied.
- Current runtime safety state: Staging and Production checkout remain disabled; COD, Easypaisa and bank transfer remain inactive in both environments. Staging now has an active Lahore free-delivery zone and an active countrywide fallback; the Easypaisa wallet details are saved but its private QR image is still missing. Production delivery/payment configuration has not been changed. No production checkout test was run.
- Browser-level Staging acceptance remains open. The public `/checkout` page intentionally displays “Checkout is being prepared” until owner configuration is completed. Render build logs prove startup, but do not substitute for a signed-in browser test.

## 8. Required acceptance tests

- Sign-in required; customer cannot use another customer's address/order.
- Product and variant IDs, current price, active status and quantity validated server-side.
- Missing/out-of-zone address and inactive payment method rejected.
- Voucher date, spend threshold, cap, product/category rules and redemption limits rechecked at final order.
- Gift card code hash, expiry, balance and one-use behavior rechecked under row lock.
- Concurrent checkout cannot reserve the same last unit twice.
- Idempotency produces one order/one set of reservations.
- QR proof upload ownership, type and size verified; review/decline path audited.
- Expired reservation cleanup releases stock and benefit redemptions.
- COD collection records a staff audit event.
- CI: dependencies, TypeScript, ESLint, unit tests and production build.
- Staging browser review of checkout, account order details, payment upload, admin review, promotion setup and checkout settings.

Do not enable Staging checkout until the national below-threshold delivery fee is set by an authorized admin, the owner supplies the Easypaisa QR image, and the reservation windows are approved. Production remains disabled and untouched.


## 9. Owner-configured Staging delivery coverage — 2026-12-01

- Added `is_countrywide` delivery-zone matching. Exact city rules take precedence over the countrywide fallback; the Staging matcher was checked using Lahore, Karachi and Islamabad sample addresses.
- Seeded **Staging only**: Lahore delivery fee PKR 0; All Pakistan fallback free delivery for merchandise subtotal strictly above PKR 5,000 (PKR 5,000.01 threshold in minor units).
- The nationwide fee for orders at or below PKR 5,000 remains NULL/unset. Checkout quote rejects such a non-qualifying order until an authorized admin enters the actual fee in Checkout Settings. No shipping fee was invented.
- Both delivery zones allow COD/prepaid coverage, but the payment methods themselves remain inactive. Easypaisa account details are saved in Staging; no QR asset has been uploaded yet.
- Staging and Production checkout remain disabled. Production zone/payment rows were not changed.
- The new migration source is `20261201050000_countrywide_delivery_rules.sql`; Supabase recorded it as remote version `20261130235631`. Include these in the migration-ledger repair commands above before any future `db push`.
- CI run #438 passed TypeScript, ESLint, unit tests and production build. Staging deployment of the updated branch is in progress; signed-in browser acceptance and receipt upload/review are still pending the owner QR asset and a test customer checkout.


## 10. Delivery administration permissions — 2026-12-01

- Added a dedicated `delivery.settings` permission to Super Admin and Admin roles. Both roles can now add/edit delivery zones and non-free delivery fees from Checkout Settings.
- Payment account references, receiver QR uploads, payment-method activation and the master checkout enable switch remain gated by `payments.settings` (Super Admin only). The Admin view hides these payment/checkout controls.
- The `saveDeliveryZone` server action enforces the new delivery permission. Payment settings server actions continue enforcing the stricter payment permission.
