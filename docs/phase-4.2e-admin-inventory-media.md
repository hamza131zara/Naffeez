# Phase 4.2E — Admin inventory, purchase volumes and product media

## Scope

This phase extends the Admin workspace on top of Phase 4.2D. It is a separate, review-only change set and must not be deployed or applied to either database environment until the Draft PR has passed review and the operator explicitly approves the migration.

## Product media

- Product gallery uploads support up to 10 images per batch.
- JPEG, PNG, WebP and AVIF are accepted.
- Each image is limited to 8 MiB and each batch to 40 MiB.
- File signatures are checked server-side; client-provided MIME types are not trusted.
- Google Drive imports accept up to 10 public file-sharing links (one per line).
- Drive files must be shared as "Anyone with the link"; imports reject non-Drive hosts and unsupported redirects.
- Every imported file is copied into Naffeez's private \`product-media\` bucket. The storefront continues to use the existing signed-media path; it does not hotlink Drive.

The first implementation covers product galleries. Other CMS image surfaces (campaigns, page sections, journal covers, etc.) should be wired to the same import service separately after their media schemas are reviewed.

## Product classification

- \`season\`: a text category such as Winter, Summer, Seasonal, All season, Spring or Autumn.
- \`audience\`: men, unisex, women, kids or all.
- Season and audience are independent filters. Existing products default to \`men\` audience; existing season values are preserved.

## Inventory volumes

A volume represents one incoming stock batch. It can contain up to 100 variant lines (different products, colours and sizes). Each line records:
- quantity received;
- actual purchase cost per unit in PKR;
- available, reserved, dispatched/sold and written-off quantities.

The total investment is calculated from quantity × unit cost. Duplicate variants in one volume are rejected; combine the quantities into one line.

Volume cost is stored in paisa. New online checkout reservations and catalog-backed manual orders use FIFO batch allocation. Cancellation/rejection/expiry releases reserved quantities back to the original batch. Dispatch consumes the reservation and records cost of goods sold. Existing Staging inventory is carried forward as an opening batch with unknown acquisition cost; it is not assigned an invented value. Production is not proactively backfilled: an uncosted opening lot is created only for previously untracked Production stock when that stock is first reserved after this migration.

Manual custom order lines without a catalog variant do not affect tracked inventory.

## Stock adjustments and legacy balances

The existing absolute-quantity stock adjustment screen remains compatible with historical stock that has not yet been assigned to a purchase volume. Before a reduction, untracked available quantity is adopted into an explicitly uncosted opening lot, then the reduction is applied FIFO as a write-off. If the existing volume ledger is already greater than the inventory control total, the adjustment fails safely instead of creating a negative or inconsistent balance.

## Reporting definitions and limitations

- Gross merchandise sales: dispatched/delivered catalog sales before product voucher discounts.
- Voucher discount: product-level discount allocated to each eligible order item. Free-delivery vouchers are not counted as product discounts. Gift-card payments are a tender, not a discount.
- Net merchandise sales: gross merchandise sales less product voucher discounts.
- Cost of goods sold (COGS): FIFO quantity × recorded batch unit cost.
- Gross product profit: net merchandise sales less COGS. It is not net business profit; delivery expense, packaging, tax, advertising, salaries and other operating costs are not included.
- Sales are grouped by purchase volume and voucher code/rate, including "No voucher".
- If any sold allocation has unknown acquisition cost, its profit remains unknown; the system does not guess.
- A returned order is excluded from sales and displayed separately. This phase does not implement physical returned-stock inspection/restocking or refund accounting. Those need a dedicated returns workflow.

The report includes only inventory-tracked catalog variants allocated to purchase volumes and orders in dispatched/delivered states. Custom non-stock lines do not appear in the volume profitability report.

## Admin navigation

The sidebar groups Orders, Products, Inventory and Store items into role-filtered expandable sections. Inventory includes Stock overview, Purchase volumes and Sales & profit. Existing role permissions remain authoritative; hiding a link is not the security boundary.

## Deployment and migration gates

Review and apply the SQL migrations in version order:
1. \`20261201170000_inventory_volumes_costing_and_product_media.sql\`
2. \`20261201171000_inventory_volume_lazy_opening_balances.sql\`
3. \`20261201172000_manual_sales_inventory_allocation.sql\`
4. \`20261201173000_inventory_adjustment_legacy_balance.sql\`

Reconcile the existing local/remote Supabase migration ledger before any push. Apply first in Staging only after approval; validate stock conservation, FIFO dispatch, cancellation release, stock adjustments against legacy balances, voucher attribution, batch cost and media imports. Do not apply to Production or deploy the new branch to Render until Staging acceptance is complete.

The GitHub Actions workflow covers this stacked pull-request base and the Phase 4.2E branch push pattern. CI must pass before the PR can move beyond Draft.

Phase 4.2D checkout PR #9 remains independent, Draft and unmerged.
