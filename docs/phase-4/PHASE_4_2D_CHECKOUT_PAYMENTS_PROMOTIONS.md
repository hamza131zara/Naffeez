# Phase 4.2D — Customer Checkout, Payments and Promotions

**Status:** Render Staging is live; CI and database hardening are verified. Staging Easypaisa QR is active and checkout is enabled for controlled testing. End-to-end order/receipt acceptance awaits a genuine non-sample product and a saved customer delivery address. Migration-ledger timestamp reconciliation remains before merge/db push.  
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

**Staging test defaults:** QR hold 30 minutes, COD hold 24 hours and receipt-review timeout 48 hours are currently configured. COD remains inactive for this test. Review/change these timings before Production launch. Manual 4.2C orders remain `not_applied` until the stock policy for manually entered sales is approved.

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

- Production checkout remains disabled. Staging checkout is enabled for controlled customer testing.
- Staging Easypaisa is active after owner confirmation of the account details and private QR upload. COD and bank transfer remain inactive. All Production payment methods remain inactive.
- Staging Lahore delivery is free. The All Pakistan fallback is free only when merchandise subtotal is above PKR 5,000. The actual nationwide fee for orders at/below PKR 5,000 remains unset and those quotes are blocked until an Admin/Super Admin enters it.
- No delivery charge was invented. Production data has not been used for checkout tests.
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
- Current runtime state (verified 2026-12-01): Staging `checkout_enabled=true`; Easypaisa is the only active payment method; COD and bank transfer are inactive. Production checkout remains disabled and all Production payment methods remain inactive. Staging COD's accidentally copied Easypaisa details were cleared and audited.
- The Easypaisa QR is stored as a 95,537-byte JPEG in the private `payment-qr` bucket and the active Staging method references the private object. The saved account title is Usama Sabir and the wallet reference ends in 9064.
- Render deployment `dep-dc70sjvrohcs73dk1s10` for commit `bde3ed83bf847a91830fc2e64f2a3ca6130f387e` is Live. GitHub Actions CI run #446 passed TypeScript, ESLint, unit tests and production build.
- Browser-level order/receipt acceptance remains open. The Staging catalogue currently contains five published products, but all five have `sample-` slugs and the checkout database intentionally rejects sample products. There is currently one customer profile and zero saved customer addresses, so an eligible cart/address is not yet available. Do not bypass the sample-product safeguard.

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

Staging checkout is enabled for the Easypaisa test. Before creating an order, add at least one genuine non-sample Staging product with an active variant and available stock, then sign up/use a customer account and save a Lahore delivery address. Orders outside Lahore with merchandise subtotal at/below PKR 5,000 remain blocked until an authorized Admin sets the delivery fee. Production remains disabled and untouched.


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


## 11. Staging QR activation and test readiness — 2026-12-01

- Confirmed the uploaded receiver QR object exists in the private `payment-qr` bucket; the object is a 95,537-byte JPEG, below the 2 MB bucket limit. The Staging Easypaisa row points to this private object and contains the confirmed account-holder/wallet data.
- Corrected an accidental save on the Staging COD form: disabled COD and cleared the Easypaisa account data copied onto that COD row. The correction is recorded in `private.audit_events`.
- Activated only Staging Easypaisa and set Staging `checkout_enabled=true`. COD and bank transfer remain inactive. Production checkout and all Production payment methods remain disabled/inactive.
- Verified Lahore and nationwide delivery-zone coverage. Lahore remains free for all subtotals; nationwide free delivery starts above PKR 5,000. The national fee for orders at/below PKR 5,000 remains unset and such checkout quotes are blocked until an authorized Admin/Super Admin sets it.
- Render Staging deployment `dep-dc70sjvrohcs73dk1s10` is Live on commit `bde3ed83bf847a91830fc2e64f2a3ca6130f387e`; CI run #446 passed TypeScript, ESLint, tests and production build.
- End-to-end test is not yet possible: the five Staging products are all sample products (blocked from checkout), and zero saved customer addresses currently exist. Add a genuine product and a customer address before payment/receipt acceptance.
