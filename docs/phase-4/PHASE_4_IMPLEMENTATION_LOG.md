# Naffeez — Phase 4 Implementation Log

**Document ID:** NAF-P4-LOG-001  
**Version:** 0.1.0  
**Status:** In progress — application scaffold and first storefront slice committed to `phase-4/mvp-implementation`.

## Phase 3 closure

- Phase 3 PR #3 was squash-merged into `main` on 2026-11-28.
- Merge commit: `a003124acda2645af9341983d7ca27370bf037b7`.
- Owner accepted the Light/Dark visual directions and both selected motion styles.
- Homepage spacing and width refinements are carried into Phase 4/5 through [Responsive Layout Refinement Checklist](../phase-3/RESPONSIVE_LAYOUT_REFINEMENT_CHECKLIST.md).
- Additional Figma SVG boards remain repository assets; the connected Figma team seat had View access, so no native import is claimed.

## Phase 4 branch and stack

- Branch: `phase-4/mvp-implementation`.
- Next.js App Router 16.4.6, React 19.3.1, TypeScript 5.9.3, Node.js >=22.
- Supabase adapters use `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.119.2.
- Package versions are pinned in `package.json`. A lockfile has not been generated because dependencies were not installed in the repository-editing environment.
- Dedicated Naffeez Supabase project `tglnolhzjapcbkzdwybe` was created in Mumbai (`ap-south-1`) on 2026-11-28. It reports `ACTIVE_HEALTHY`; quoted project creation cost was `$0/month` on the Free organization. Existing inactive projects remain untouched.

## Implemented in the first slice

- Next.js app scaffold, strict TypeScript, ESLint, typecheck, unit-test and production-build scripts, plus GitHub Actions CI workflow.
- Safe `.env.example` and server-only Supabase client boundaries.
- Light/Dark/System preference bootstrap; System follows OS preference.
- Shared responsive page container, header/footer, mobile navigation and theme toggle.
- Homepage sections and approved launch category taxonomy.
- Supabase published-catalog read adapter; empty/setup/error states instead of sample products or prices.
- Shop, category, title search and Product Studio routes.
- Product cards with same-product alternate-image hover, wishlist, compare and Quick View actions.
- Product Studio gallery, per-image zoom-source contract, desktop cursor lens when a high-resolution source exists, and detail viewer.
- Catalog adapter requests 1-hour signed URLs for product/zoom images and reads only a derived boolean stock-availability field, not raw inventory quantities.
- Generated public-schema TypeScript database types are committed at `src/lib/supabase/database.types.ts`; the server Supabase client uses the generated `Database` type.
- Variant selection and stock-state presentation use the derived boolean availability value exposed to public catalog clients.
- Guest local-browser wishlist, compare and cart-review foundations.
- Account/admin/checkout and policy placeholders that do not bypass unresolved owner decisions.
- Inventory availability helper and Node unit tests.

## Not yet implemented

- Customer authentication/recovery and verified guest order capabilities.
- Admin login, role membership, protected operational dashboard and product/inventory/media CMS.
- Actual database-backed homepage campaign editor and hero video playback.
- Server-side quote and atomic order transaction/idempotency/reservations.
- COD collection, Easypaisa/bank QR configuration, proof upload and manual payment verification.
- Immutable invoice snapshots, number allocation, PDF generation and private download.
- Notification outbox, consent, transactional email, in-app inbox, admin alerts and campaign manager.
- Actual product images, alternate views and matching high-resolution fabric/stitch zoom assets.
- 360° Spin Builder (P1/post-MVP by approved decision).

## Owner/environment blockers

1. Choose authentication method and account/guest behavior.
2. Supply size charts and measurement units.
3. Confirm delivery coverage, charges and COD regions.
4. Confirm returns/exchange rules.
5. Supply approved Easypaisa/bank account QR assets and transaction proof/reference rules.
6. Decide stock reservation timing and expiry.
7. Supply invoice seller/legal/tax/numbering requirements.
8. Confirm staff roles/permissions and operational alert recipients.
9. Supply real product photography, variants, prices and policy copy before production content is published.

## Supabase provisioning status — 2026-11-28

- Dedicated project `tglnolhzjapcbkzdwybe` provisioned in Mumbai (`ap-south-1`); latest project status check returned `ACTIVE_HEALTHY`.
- Quoted project creation cost: `$0/month` on the organization's Free plan at creation time.
- Project URL: `https://tglnolhzjapcbkzdwybe.supabase.co`.
- Applied remote migrations: `20261128142143_catalog_foundation`, `20261128142218_catalog_foundation_hardening`, `20261128142311_catalog_availability_not_null`, `20261128143026_secure_public_default_privileges` and `20261128143102_revoke_public_function_defaults`.
- Created catalog tables in `public`: categories, collections, products, product_variants, product_media, inventory_levels, inventory_movements and collection_products; created private tables: admin_memberships, audit_events and store_settings. All have RLS enabled. The five approved launch categories are seeded in `public.categories`; no products, media, variants, prices or stock records are seeded.
- The private `product-media` bucket is created with `public=false`, plus an object SELECT policy requiring a matching published product/media record and an active variant where relevant.
- The publishable key was retrieved for local configuration but is intentionally not committed to the repository. No service-role/secret key was retrieved or stored.
- The storefront adapter requests 1-hour signed URLs for product media and zoom images. The private bucket policy restricts object reads to media referenced by published products and active variants.
- Supabase Security Advisors return no current security lints. Public-schema default privileges for tables, sequences and functions created by postgres are now restricted; new functions do not inherit PUBLIC EXECUTE. Performance Advisors show informational unused-index notices because the new tables are empty and have not received query traffic.
- A transaction-based anon-role test verified active categories, published products, active variants and the stock flag are visible; draft products are hidden. The transaction rolled back cleanly. A separate anon-role check confirmed all five approved launch categories are publicly readable.
- Privilege checks verified anon cannot insert products, authenticated cannot update products, and anon can read `is_in_stock` but cannot read raw on-hand/reserved quantities.
- A transaction-based default-privilege probe created a temporary table, identity sequence and SQL function, then rolled back. It confirmed anon/authenticated received no automatic table or sequence privileges and no default function EXECUTE privilege.
- The repository-editing environment does not have the Supabase CLI or Docker. The migration source files were reconstructed from SQL applied successfully via the Supabase management tool and committed using the matching remote migration versions. Local `supabase db reset` and browser checks remain pending.

## Verification status

Latest GitHub Actions validation run #106, on commit `6531996e57c125935e5f66fceb549609cc06910e`, completed successfully: dependency installation, TypeScript check, ESLint, unit tests and production build all passed. The previous run exposed lint issues; they were corrected before this passing run. Local Docker-backed migration replay and browser QA remain unverified. A `package-lock.json` is still not committed, so deterministic dependency installation remains an outstanding task.


## Phase 4.2B closure and Phase 4.2C start — 2026-12-01

- Phase 4.2B Website Control Center is complete and merged into `main` by PR #7, squash merge `69271f6dbc657dc9451d3fea907e1c9beb641450`.
- Final validated 4.2B head: `d3031723e96c19c3ac731d726ae82ef787e01b9f`; both push #412 and PR #413 passed dependencies, TypeScript, ESLint, unit tests and production build.
- Render Naffeez Staging deployment `dep-dc6spnavcj2c73f7qij0` is Live. No Naffeez Production Render service was found or deployed.
- Supabase migrations recorded through `20261130025210`; all 13 public tables returned by the current table inspection report RLS enabled.
- Supabase warning follow-ups: leaked-password protection is disabled; the private admin-membership SELECT policies trigger one duplicate permissive-policy performance warning.
- Phase 4.2C work begins on `phase-4-2c-operational-order-management`. See `PHASE_4_2C_OPERATIONAL_ORDER_MANAGEMENT.md`.
- The reservation timing/expiry/release rule remains owner-open. No automatic stock reservation is to be applied to manual orders until approved.


## Phase 4.2C implementation completion — 2026-12-01

- Operational Order Management and customer records implemented on `phase-4-2c-operational-order-management`.
- PR #8 validation head `9e600e119975e3ab6ddb1f4d13f32431fa51ac14`; CI #417 passed dependency installation, TypeScript, ESLint, unit tests and production build.
- Render Staging deployment `dep-dc6uabt9el5s73ehm150` is Live on that exact commit.
- Applied Supabase migrations: `20261130200854_operational_order_management`, `20261130201322_operational_order_atomic_admin_updates`, and `20261130210313_public_variant_available_quantity`.
- Database rollback-only tests verified order idempotency, customer reuse by normalized phone, server total calculation, order-state rules, audit/timeline entries, immutable order snapshots and stock-neutral fulfilment. All test rows were rolled back; Staging operational tables remained empty.
- Product details display sellable stock by size, clearly mark zero quantity as out of stock, and expose no raw on-hand/reserved fields to public roles.
- Open owner decision: reservation timing, hold expiry and release/adjustment policy. No automatic reservation/deduction is applied by 4.2C.
- Production remains untouched. Screen-by-screen owner review on Staging is still recommended before Production release.
- Next: Phase 4.2D — signed-in customer checkout, server quote, COD/QR, payment-proof submission and admin review.


## Phase 4.2D started — Customer Checkout, Payments and Promotions

The feature branch `phase-4-2d-checkout-payments-promotions` adds signed-in checkout, server-side quote/final-order validation, delivery-zone fees, COD and manual QR/bank payments, private receipt uploads, admin payment review, atomic stock holds, voucher campaigns and stored-value gift cards. PR #9 is open as a draft; CI and Staging acceptance remain pending.

Supabase migrations are applied through `20261130221809`. The expiry function is invoked during catalogue browsing and checkout quote/order requests; no background Cron scheduler is configured. Checkout is disabled for both environments by default. No delivery charges or payment details are invented. Proposed hold defaults are QR 30 minutes and COD 24 hours; owner approval is still required before enabling checkout. See `PHASE_4_2D_CHECKOUT_PAYMENTS_PROMOTIONS.md`.


## Phase 4.2D Staging deployment and database verification — 2026-12-01

- Existing Render Staging service `naffeez-staging` switched to `phase-4-2d-checkout-payments-promotions`.
- Deployment `dep-dc6vvok9v7es73f20tl0` for commit `23e7b7f6547d94b59347423d4385340a75642208` completed successfully. Build logs show the `/checkout` route and Next.js server reported Ready.
- GitHub Actions CI passed for that commit: TypeScript, ESLint, 99/99 unit tests and production build.
- Applied the three Phase 4.2D follow-on hardening migrations to Supabase. The management migration tool generated remote history versions `20261130231552`, `20261130231555` and `20261130231557`; repository filenames retain versions `20261201000500`, `20261201001000` and `20261201002000`. Run `supabase migration repair` to replace the generated history entries with the matching source-file versions, then verify using `supabase migration list` before any future `db push`. Exact commands are documented in `PHASE_4_2D_CHECKOUT_PAYMENTS_PROMOTIONS.md`.
- Post-apply checks confirmed both environments remain `checkout_enabled=false`; all three payment methods remain inactive in both environments; QR/COD/proof-review windows are 30 minutes / 24 hours / 48 hours; there are no delivery zones, existing orders or active inventory reservations.
- Function permission checks confirmed customer-facing checkout/payment privileged RPCs remain inaccessible to `anon` and `authenticated`, with server `service_role` execution retained.
- Supabase issues currently include two warnings: leaked-password protection is disabled and the private admin-membership SELECT policies generate one duplicate-permissive-policy performance notice. The checks completed; no critical issue was returned.
- Render build/startup and database state are verified. Live signed-in browser acceptance for quote/order/receipt/admin-review/promotion flows remains pending; the connected browser was not available for remote interaction and the store still lacks owner-supplied delivery/payment configuration. Checkout remains disabled and Production has not been used for tests.


## Phase 4.2D Staging delivery coverage rules — 2026-12-01

- Added a countrywide delivery-zone fallback while retaining exact-city zones as higher priority.
- Added Staging Lahore free delivery (PKR 0) and All Pakistan free delivery only when merchandise subtotal is strictly greater than PKR 5,000.
- Nationwide fee below/equal to PKR 5,000 remains unset. Checkout quote blocks until owner/super-admin/admin sets the actual PKR charge in Checkout Settings; no fee was guessed.
- Staging zone rows were audited. COD/prepaid coverage is allowed at the zone level, but payment methods and checkout remain disabled.
- Easypaisa wallet details are saved in Staging; private receiver QR upload is pending. Production checkout, payment methods, delivery zones and account details remain untouched.
- Migration source `20261201050000_countrywide_delivery_rules.sql` was applied; Supabase generated remote version `20261130235631`. Migration repair instructions are updated in the Phase 4.2D document.
- CI run #438 passed TypeScript, ESLint, unit tests and production build. Render is deploying the new branch head; browser-level order/receipt acceptance remains open.

- Delivery pricing permissions now separate from payment controls: Admin and Super Admin can manage delivery zones/fees, while payment account/QR and master checkout settings remain Super Admin-only.


## Staging Easypaisa QR activation — 2026-12-01

- Verified the owner-uploaded JPEG is stored in the private `payment-qr` bucket (95,537 bytes) and the active Staging Easypaisa method points to it.
- Corrected the COD method after Easypaisa details had been entered on the COD form: COD is now inactive and its copied Easypaisa details were cleared. The correction is audited.
- Activated Easypaisa only and enabled Staging checkout. COD/bank transfer remain inactive; Production checkout and all Production payment methods remain disabled.
- Render deployment `dep-dc70sjvrohcs73dk1s10` on `bde3ed83bf847a91830fc2e64f2a3ca6130f387e` reached Live; GitHub Actions run #446 passed all checks.
- Receipt/order acceptance remains blocked by the current catalogue/user setup: all five published products have sample slugs and are intentionally rejected by checkout; there are zero saved customer addresses. A genuine Staging product with stock and a customer account/address are needed for an end-to-end test.
- The national shipping fee for orders at/below PKR 5,000 remains unset; Lahore and qualifying nationwide orders may proceed. Production untouched.
