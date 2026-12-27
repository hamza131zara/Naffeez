import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { setInventoryLevel } from "./actions";

export const metadata = { title: "Inventory" };

export default async function AdminInventoryPage({ searchParams }: {
  searchParams: Promise<{ error?: string; updated?: string; filter?: string; season?: string; audience?: string; q?: string }>;
}) {
  await requireAdminPermission("inventory.view");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: variants, error } = await admin.from("product_variants")
    .select("id,sku,size_label,color_name,is_active,products!inner(id,title,slug,status,season,audience),inventory_levels(variant_id,quantity_on_hand,quantity_reserved,low_stock_threshold,is_in_stock,updated_at)")
    .eq("deployment_environment", environment)
    .order("created_at", { ascending: false })
    .limit(250);

  const rows = (variants || []).map((variant) => {
    const product = Array.isArray(variant.products) ? variant.products[0] : variant.products;
    const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
    const onHand = stock?.quantity_on_hand ?? 0;
    const reserved = stock?.quantity_reserved ?? 0;
    const threshold = stock?.low_stock_threshold ?? 0;
    const available = onHand - reserved;
    return { variant, product, stock, onHand, reserved, threshold, available };
  }).filter((row) => row.product && !String(row.product.slug || "").toLowerCase().startsWith("sample-"));
  const lowStock = rows.filter((row) => row.available <= row.threshold && row.variant.is_active);
  const noStock = rows.filter((row) => row.available <= 0 && row.variant.is_active);
  const searchTerm = (params.q || "").trim().toLowerCase();
  const visibleRows = rows.filter((row) => {
    if (params.filter === "low" && row.available > row.threshold) return false;
    if (params.filter === "out" && row.available > 0) return false;
    if (params.season && (row.product.season || "").toLowerCase() !== params.season.toLowerCase()) return false;
    if (params.audience && (row.product.audience || "men") !== params.audience) return false;
    if (searchTerm) {
      const haystack = [row.product.title, row.variant.sku, row.variant.size_label, row.variant.color_name].join(" ").toLowerCase();
      if (!haystack.includes(searchTerm)) return false;
    }
    return true;
  });
  const seasonOptions = Array.from(new Set(rows.map((row) => row.product.season).filter((value): value is string => Boolean(value)))).sort();

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">WEBSITE CONTROL CENTER</p><h1>Inventory</h1>
        <p>Adjust SKU-level stock and thresholds. Every adjustment is locked, recorded and audited.</p></div>
      <div className="admin-heading-actions">
        <span className="admin-role-pill">{rows.length} variants</span>
        <Link className="button button--secondary" href="/admin/inventory/volumes">Receive stock</Link>
        <Link className="button button--secondary" href="/admin/inventory/reports">Sales &amp; profit</Link>
      </div>
    </header>

    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "invalid" ? "Check the selected SKU, whole-number on-hand quantity, low-stock threshold and adjustment reason. The reason must be 3–300 characters."
        : params.error === "reserved" ? "On-hand quantity cannot be lower than units already reserved for customer orders."
        : params.error === "ledger" ? "The available stock does not reconcile with the purchase-volume ledger. No adjustment was saved. Review the SKU's purchase volumes before retrying."
        : params.error === "permission" ? "Your admin role does not have permission to adjust inventory."
        : params.error === "environment" ? "This variant belongs to a different deployment environment. Refresh the Production/Staging admin page and select the matching SKU."
        : params.error === "reason" ? "Enter a reason for the adjustment (at least 3 characters)."
        : params.error === "quantity" ? "Enter a whole-number stock quantity and a non-negative low-stock threshold. The new quantity cannot exceed 1,000,000."
        : params.error === "variant" ? "The selected product size/colour variant could not be found in this environment. Refresh the inventory page and try again."
        : params.error === "service" ? "The inventory adjustment service is unavailable. No stock was changed; contact the administrator."
        : "The inventory database rejected this adjustment. No stock was changed. The technical reason has been recorded in the server logs; contact the administrator if it repeats."}
    </p>}
    {params.updated && <p className="auth-message auth-message--success" role="status">Inventory updated and movement recorded.</p>}
    {error && <p className="auth-message auth-message--error" role="alert">Inventory could not be loaded. Check the database connection and try again.</p>}

    <section className="admin-settings-panel admin-inventory-guide">
      <div className="admin-panel-heading"><div><p className="eyebrow">RESTOCKING GUIDE</p><h2>How to add or correct stock</h2>
        <p>Use this screen for physical stock-count corrections. The shop updates automatically after a successful save.</p></div></div>
      <ol>
        <li>Find the exact product, colour and size below. Each size has its own stock record.</li>
        <li>Enter the <strong>new total quantity physically on hand</strong>, not the number of additional pieces.</li>
        <li>Enter a reason such as “Stock count correction” or “Damaged stock write-off”, then save the adjustment.</li>
      </ol>
      <p className="admin-field-help"><strong>Receiving a new purchase?</strong> Use <Link href="/admin/inventory/volumes">Receive stock</Link> instead. That workflow adds the received quantities and records the actual purchase cost per unit for FIFO stock and profit reporting. Do not use this adjustment form as a purchase receipt.</p>
      <p className="admin-field-help">A product with no size/colour rows must first be opened in Products → Edit → Sizes &amp; stock. Add a colour, tick the sizes you actually sell, enter each size&apos;s opening quantity and save that colour. Repeat for every colour.</p>
      <p className="admin-field-help"><strong>Important:</strong> if one row shows a combined label such as “S, M, L, XL”, open that product and use “Reassign existing combined-size stock”. Split it into one row per size. The new size quantities must add up exactly to the existing available quantity; do not guess the distribution.</p>
      <div className="admin-heading-actions">
        <Link className="button button--secondary" href="/admin/products">Open Products</Link>
        <Link className="text-action" href="/admin/inventory/volumes">Receive stock ↗</Link>
      </div>
    </section>

    <div className="admin-metric-grid">
      <div><span>Active variants</span><strong>{rows.filter((row) => row.variant.is_active).length}</strong></div>
      <div><span>Low stock</span><strong>{lowStock.length}</strong></div>
      <div><span>Out of stock</span><strong>{noStock.length}</strong></div>
    </div>

    <nav className="admin-filter-tabs" aria-label="Inventory filters">
      <Link className={!params.filter ? "is-active" : ""} href="/admin/inventory">All variants</Link>
      <Link className={params.filter === "low" ? "is-active" : ""} href="/admin/inventory?filter=low">Low stock</Link>
      <Link className={params.filter === "out" ? "is-active" : ""} href="/admin/inventory?filter=out">Out of stock</Link>
    </nav>
    <form method="get" className="admin-inventory-filters">
      {params.filter && <input type="hidden" name="filter" value={params.filter} />}
      <label className="admin-field"><span>Search product or SKU</span><input name="q" defaultValue={params.q || ""} placeholder="Product, SKU, size or colour" /></label>
      <label className="admin-field"><span>Season</span><select name="season" defaultValue={params.season || ""}><option value="">All seasons</option>{seasonOptions.map((season) => <option value={season} key={season}>{season}</option>)}</select></label>
      <label className="admin-field"><span>Audience</span><select name="audience" defaultValue={params.audience || ""}><option value="">All audiences</option><option value="men">Men</option><option value="unisex">Unisex</option><option value="women">Women</option><option value="kids">Kids</option><option value="all">All audiences</option></select></label>
      <button className="button button--secondary" type="submit">Apply filters</button>
      <Link className="text-action" href="/admin/inventory">Clear</Link>
    </form>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">STOCK LEVELS</p><h2>{visibleRows.length} variant records</h2>
        <p>Set the new total on-hand quantity using the same physical count described above. Reserved units cannot be overwritten.</p></div></div>
      {visibleRows.length ? <div className="admin-inventory-list">
        {visibleRows.map(({ variant, product, stock, onHand, reserved, threshold, available }) => <article className="admin-inventory-card" key={variant.id}>
          <div className="admin-inventory-heading">
            <div><Link href={"/admin/products/" + product.id}><strong>{product.title}</strong></Link>
              <small>{variant.sku || "No SKU"} · {variant.size_label || "No size"} · {variant.color_name || "No colour"}</small><small>{product.season || "Season unspecified"} · {product.audience || "men"}</small>
              {/[,;\r\n]/.test(variant.size_label || "") && <p className="auth-message auth-message--error admin-inventory-size-warning" role="status">Combined-size record. Split into individual sizes in <Link href={"/admin/products/" + product.id}>Edit product</Link>. Enter quantities that total exactly {Math.max(0, available)} available units.</p>}</div>
            <span className={"admin-status-pill " + (available > threshold ? "is-published" : "")}>{available <= 0 ? "Out of stock" : available <= threshold ? "Low stock" : "In stock"}</span>
          </div>
          <div className="admin-stock-metrics">
            <span>On hand <strong>{onHand}</strong></span>
            <span>Reserved <strong>{reserved}</strong></span>
            <span>Available <strong>{available}</strong></span>
            <span>Threshold <strong>{threshold}</strong></span>
          </div>
          <form action={setInventoryLevel} className="admin-form-grid admin-stock-form">
            <input type="hidden" name="variantId" value={variant.id} />
            <label className="admin-field"><span>New on-hand quantity</span><input name="quantityOnHand" type="number" min={reserved} max="1000000" step="1" required defaultValue={onHand} /></label>
            <label className="admin-field"><span>Low-stock threshold</span><input name="lowStockThreshold" type="number" min="0" max="1000000" step="1" required defaultValue={threshold} /></label>
            <label className="admin-field admin-field--wide"><span>Reason for adjustment</span><input name="reason" required minLength={3} maxLength={300} placeholder="e.g. Physical count correction, damaged stock write-off" /><small>At least 3 characters. For new purchases, use Receive stock so the supplier delivery and purchase cost are recorded.</small></label>
            <button className="button button--secondary" type="submit">Save corrected stock total</button>
          </form>
        </article>)}
      </div> : <div className="empty-state"><h2>No product variants found.</h2><p>Create a product and add its size/colour variants before adjusting inventory.</p><Link className="button button--secondary" href="/admin/products">Manage products</Link></div>}
    </section>
  </div>;
}
