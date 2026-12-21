# Naffeez — Release Hardening and Remaining Acceptance Gate

**Date:** 21 December 2026  
**Target branch:** `phase-4-2m-release-hardening` → Staging integration branch only  
**Live Staging commit before this hardening PR:** `eb007c4e0d3b3f4fd1cc33d8f3ee36b6351acf21`  
**Hardening branch head when this report was first written:** `f701f1dd8f5cda82b5ea13495feceffd2ef4a1a3`
**Lockfile reproducibility follow-up branch:** `phase-4-2m-lockfile-reproducibility`  
**Initial-install lockfile follow-up branch:** `phase-4-2m-lockfile-preinstall`  
**Production:** Not released

## Completed code and database work

### Dependency security
- Audited the full dependency graph and production-only graph.
- Fixed the only high-severity npm finding: `zod` upgraded from `4.1.12` to `4.6.7`.
- The advisory was GHSA-mrhx-c7xc-m3w5 (memory exhaustion in constrained-collection validation, affected versions below 4.6.6).
- GitHub Actions run `50738903931` reported 0 info, low, moderate, high or critical vulnerabilities in both the complete and production-only dependency graphs.
- The exact audited lockfile (v3, 410 package entries, Zod 4.6.7) is stored as 14 compressed-text repository payload parts. `scripts/prepare-lockfile.mjs` reconstructs it, verifies its SHA-256 checksum and direct dependency pins, and writes `package-lock.json`. The `preinstall` lifecycle runs this helper in `--prepare-only` mode before `npm install` resolves packages, so Render's initial install reads the audited lockfile rather than a stale cached dependency graph. The `prebuild` lifecycle runs the helper normally and performs `npm ci` before Next.js builds. GitHub CI and the dependency audit restore the same checked lockfile and install through `npm ci`; both set `NAFFEEZ_SKIP_LOCK_INSTALL=1` to avoid a redundant install during the build lifecycle. This avoids relying on repository Actions write permissions and makes Render and CI resolve the same locked dependency graph.

### Supabase security and performance
- The invoice/notification tables have RLS enabled and no `anon` or `authenticated` table grants; intended data access is through server-side `service_role`.
- `order_invoices` is SELECT-only for `service_role` and protected by an immutable-row trigger.
- The notification outbox is server-managed; in-app notification reads and updates are performed after the app verifies the signed-in user ID.
- The invoice/notification event trigger is Staging-only; non-Staging order events return before invoice/outbox processing.
- Added four indexes supporting the new foreign keys: customer notification user/order IDs, outbox order ID and invoice order ID. Supabase recorded migration `20261221060021_index_invoice_notification_foreign_keys`.
- The Supabase performance linter still reports 35 unindexed foreign keys across older tables and 30 unused indexes. These are INFO-level workload advisories, not launch-blocking security findings. The new four indexes currently show as unused because Staging has no orders or notification rows; do not delete them merely because a fresh empty environment has not exercised them.
- The security linter's RLS-enabled/no-policy findings correspond to service-only tables. The direct grants audit found no `anon` or `authenticated` table grants for the reviewed service-only tables.
- A live Staging log review found catalog-read 500s caused by PostgreSQL statement timeouts. The hot path was calling `release_expired_checkout_reservations` from each public product/collection query; this created repeated cleanup RPC traffic during browser sweeps. That call has been removed from storefront reads. Expiry cleanup now runs only through the authenticated internal maintenance endpoint and the 15-minute GitHub workflow after its owner-managed Staging secret is configured. Browser QA workflow runs are serialized because they share one Staging database.

### Accessibility and responsive automation
- Added `scripts/staging-browser-qa.mjs` and `.github/workflows/staging-browser-qa.yml`.
- The job tests public Staging pages at mobile/tablet/desktop widths, records horizontal overflow and page errors, and runs axe WCAG 2.0/2.1/2.2 A/AA plus best-practice scans on key pages.
- The browser workflow is deliberately manual-dispatch only. It scans the **currently deployed** Staging website, not the unmerged PR checkout; run it only after Render reports the hardening integration commit as live. It is not triggered by feature-branch pushes or pull requests.
- The post-deployment responsive/accessibility scan has not yet been run because the hardening branch is not deployed. Public Staging scan results must be reviewed after deployment; owner-only Admin pages and real customer flows remain manual acceptance.

### Backup and rollback preparation
- Added a manual encrypted Staging logical-backup workflow and a separate disposable-restore drill workflow. The archive contains application-schema roles/schema/data plus the Storage bucket manifest and downloaded objects; the Storage object sub-backup has object-count/size limits and path-traversal checks.
- Added SQL instructions to disable/re-enable only the invoice/notification event trigger. The rollback preserves invoice/outbox tables and data.
- The disposable restore workflow revokes default `anon`/`authenticated` table, function and sequence privileges in `public` and `private` before restoring the application schema; explicit grants and RLS policies from the schema dump then establish the intended access model.
- **No backup or restore was run** because the source database URL, source Supabase API/service-key pair, encryption passphrase and separate disposable restore database/API/service-key settings are not configured. These workflows are preparation, not evidence of a successful restore.
- The database dump captures application `public` and `private` schemas. `auth.users` and `auth.identities` rows are exported separately, and the Storage helper captures bucket configuration and file objects plus custom Storage bucket/object policies. It is still not a complete Supabase project recovery image: Auth provider settings, JWT/API keys, other Supabase-managed Auth/Storage schema internals, extension binaries/configuration, DNS, Render settings and email credentials need separate treatment. GitHub artifact retention is 30 days, so a durable off-platform encrypted backup destination is still needed for a true disaster-recovery plan. Storage backup is capped at 10,000 objects, 100 MiB per object and 500 MiB total; exceeding those limits fails the job rather than silently omitting data.
- Do not restore over the live Staging or Production database. The restore workflow requires a separate target host and an explicit disposable-target confirmation.
- Render rollback is an application deployment rollback, not a database rollback. Use the SQL trigger rollback only for an invoice/notification event regression; do not drop the new tables or reverse a shared-schema migration without a reviewed data-preservation plan.

## Findings still requiring owner configuration or manual acceptance

### Authentication protection
Supabase Security Advisor reports leaked-password protection disabled. Supabase's current Auth documentation says the HaveIBeenPwned leaked-password check is available on Pro and above. This project was last configured on Free; no plan upgrade or Auth dashboard setting was changed. App-side login throttling is not a substitute for this Supabase Auth control. Owner must decide whether to upgrade the project and enable the feature in Authentication → Settings.

### Business and inventory data
- 16 Staging inventory-volume items have `unit_cost_minor = NULL`; costs must be reconciled from supplier receipts/invoices. No costs were guessed.
- The nationwide delivery zone for orders at/below PKR 5,000 still has a null shipping fee. The owner must enter the approved amount.
- Invoice legal seller identity, registered address and applicable tax/business identifiers remain blank until owner confirmation.
- Staging still has zero orders and zero saved customer delivery addresses. Payment proof review, customer notification delivery, invoice/label against a real order, cancellation, reservation expiry and dispatch stock deduction therefore have not been accepted manually.
- Render Staging does not currently have `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SUPPORT_INBOX_EMAIL` or `CRON_SECRET`. GitHub Actions does not have the corresponding `NAFFEEZ_STAGING_CRON_SECRET`, backup database URL or encryption passphrase.
- The scheduled job workflows must be present on the repository default branch for GitHub's `schedule` trigger. These Staging workflows are manual-dispatch only while on the feature branch.

## Owner action list (kept out of this code change)

1. Lockfile reproducibility is now implemented in code. On the next Staging deployment, confirm the `prebuild` logs show checksum verification followed by `npm ci`; then confirm Render’s post-install dependency audit no longer reports the earlier high/low advisories.
2. Configure Resend and cron secrets in the correct Staging secret stores; do not paste secret values into chat or source.
3. Configure backup secrets `NAFFEEZ_STAGING_DB_URL`, `NAFFEEZ_STAGING_SUPABASE_URL`, `NAFFEEZ_STAGING_SUPABASE_SERVICE_KEY` and `NAFFEEZ_BACKUP_ENCRYPTION_PASSPHRASE`; run the manual backup workflow and retain the encrypted archive off-platform. Before a restore drill, configure a separate disposable target with `NAFFEEZ_RESTORE_DB_URL`, `NAFFEEZ_RESTORE_SUPABASE_URL` and `NAFFEEZ_RESTORE_SUPABASE_SERVICE_KEY`.
4. Decide whether to upgrade Supabase to Pro and enable leaked-password protection.
5. Enter verified seller details, nationwide shipping fee and supported inventory purchase costs.
6. Complete the controlled customer checkout, payment proof, invoice, notification, cancel, expiry and dispatch acceptance sequence using owner-approved Staging data.

## Production release gate

- The connected Render workspace has only `naffeez-staging` (no Naffeez Production service).
- GitHub `main` remains a separate branch from the Staging integration branch. Do not merge Staging features into `main`, add a Production service, change Hostinger DNS, enable Production checkout or announce launch until the owner has approved the hosting plan, domain target, independent Production secrets, backup/recovery plan, business settings and final acceptance.
- Production release is not part of this hardening branch.

## Rollback quick reference

- App regression: in Render Dashboard → `naffeez-staging` → Deploys, select the last known-good deployment and use Rollback. Re-check auto-deploy after a dashboard rollback and redeploy the corrected Staging commit when ready.
- Invoice/notification event regression: review `supabase/operations/disable-invoice-notification-trigger.sql`; execute only after incident approval. It drops the trigger but leaves invoice/outbox data intact.
- Resume: review `supabase/operations/enable-invoice-notification-trigger.sql` after the code fix is live. The function still filters out non-Staging orders.
- Never assume reverting an application deploy reverts database migrations. Database rollbacks require their own reviewed SQL and recovery plan.
