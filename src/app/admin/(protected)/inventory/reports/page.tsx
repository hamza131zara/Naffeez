import Link from "next/link";
import { formatDate, formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export const metadata = { title: "Inventory Sales & Profit" };

type One<T> = T | T[] | null;
type ProductInfo = { title: string; season: string | null; audience: string };
type VariantInfo = { sku: string | null; size_label: string | null; color_name: string | null; products: One<ProductInfo> };
type VoucherInfo = { code: string; title: string; percent_off: number | null; reward_type: string };
type RedemptionInfo = { discount_minor: number; promotion_vouchers: One<VoucherInfo> };
type OrderInfo = { status: string; voucher_redemptions: RedemptionInfo[] | RedemptionInfo | null };
type VolumeInfo = { volume_code: string; volume_label: string; volume_type: string; received_on: string };
type OrderItemInfo = { quantity: number; line_total_minor: number; voucher_discount_minor: number };
type AllocationInfo = {
  quantity: number;
  unit_cost_minor: number | null;
  allocation_status: string;
  order_items: One<OrderItemInfo>;
  orders: One<OrderInfo>;
};
type VolumeItemInfo = {
  id: string;
  quantity_received: number;
  quantity_available: number;
  quantity_reserved: number;
  quantity_sold: number;
  quantity_written_off: number;
  unit_cost_minor: number | null;
  inventory_volumes: One<VolumeInfo>;
  product_variants: One<VariantInfo>;
  inventory_volume_allocations: AllocationInfo[] | null;
};

function one<T>(value: One<T>): T | null {
  return Array.isArray(value) ? value[0] || null : value;
}
function moneyShare(total: number, part: number, whole: number) {
  if (!whole) return 0;
  return Math.round(total * part / whole);
}
function voucherLabel(voucher: VoucherInfo | null) {
  if (!voucher) return "No voucher";
  if (voucher.reward_type === "percentage" && voucher.percent_off !== null) {
    return voucher.percent_off + "% off · " + voucher.code;
  }
  return voucher.title + " · " + voucher.code;
}

export default async function AdminInventoryReportsPage() {
  await requireAdminPermission("inventory.manage");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("inventory_volume_items")
    .select("id,quantity_received,quantity_available,quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor,inventory_volumes!inner(volume_code,volume_label,volume_type,received_on),product_variants!inner(sku,size_label,color_name,products!inner(title,season,audience)),inventory_volume_allocations(quantity,unit_cost_minor,allocation_status,order_items(quantity,line_total_minor,voucher_discount_minor),orders(status,voucher_redemptions(discount_minor,promotion_vouchers(code,title,percent_off,reward_type))))")
    .eq("deployment_environment", environment)
    .order("created_at", { ascending: false })
    .limit(1000);

  const records = (data || []) as unknown as VolumeItemInfo[];
  const rows = records.map((item) => {
    const volume = one(item.inventory_volumes);
    const variant = one(item.product_variants);
    const product = one(variant?.products || null);
    const allocations = (item.inventory_volume_allocations || []).filter((allocation) => allocation.allocation_status === "deducted");
    const saleAllocations = allocations.filter((allocation) => {
      const status = one(allocation.orders)?.status;
      return status === "dispatched" || status === "delivered";
    });
    const returnedAllocations = allocations.filter((allocation) => one(allocation.orders)?.status === "returned");
    const saleRows = saleAllocations.map((allocation) => {
      const orderItem = one(allocation.order_items);
      const order = one(allocation.orders);
      const redemption = one(order?.voucher_redemptions || null);
      const voucher = one(redemption?.promotion_vouchers || null);
      const discount = orderItem ? moneyShare(orderItem.voucher_discount_minor, allocation.quantity, orderItem.quantity) : 0;
      return {
        quantity: allocation.quantity,
        unitCost: allocation.unit_cost_minor,
        gross: orderItem ? moneyShare(orderItem.line_total_minor, allocation.quantity, orderItem.quantity) : 0,
        discount,
        voucher: discount > 0 ? voucher : null
      };
    });
    const grossSales = saleRows.reduce((sum, sale) => sum + sale.gross, 0);
    const voucherDiscount = saleRows.reduce((sum, sale) => sum + sale.discount, 0);
    const netSales = Math.max(0, grossSales - voucherDiscount);
    const cogsKnown = item.unit_cost_minor !== null && saleRows.every((sale) => sale.unitCost !== null);
    const cogs = saleRows.reduce((sum, sale) => sum + sale.quantity * (sale.unitCost || 0), 0);
    const investment = item.unit_cost_minor === null ? null : item.quantity_received * item.unit_cost_minor;
    const returnedQuantity = returnedAllocations.reduce((sum, allocation) => sum + allocation.quantity, 0);
    return {
      id: item.id, volume, variant, product,
      received: item.quantity_received, available: item.quantity_available, reserved: item.quantity_reserved,
      dispatched: item.quantity_sold, writtenOff: item.quantity_written_off,
      unitCost: item.unit_cost_minor, investment, grossSales, voucherDiscount, netSales,
      cogs: cogsKnown ? cogs : null,
      grossProfit: cogsKnown ? netSales - cogs : null,
      returnedQuantity, saleRows
    };
  });

  const knownInvestment = rows.reduce((sum, row) => sum + (row.investment || 0), 0);
  const unknownCostLines = rows.filter((row) => row.unitCost === null).length;
  const grossSales = rows.reduce((sum, row) => sum + row.grossSales, 0);
  const voucherDiscounts = rows.reduce((sum, row) => sum + row.voucherDiscount, 0);
  const netSales = rows.reduce((sum, row) => sum + row.netSales, 0);
  const allSalesCosted = rows.filter((row) => row.grossSales > 0).every((row) => row.grossProfit !== null);
  const totalCogs = rows.reduce((sum, row) => sum + (row.cogs || 0), 0);
  const totalProfit = allSalesCosted ? netSales - totalCogs : null;

  const voucherGroups = new Map<string, {
    key: string; label: string; volume: string; units: number;
    gross: number; discount: number; net: number; cogs: number; costKnown: boolean;
  }>();
  for (const row of rows) {
    const volumeLabel = row.volume?.volume_code || "Unknown volume";
    for (const sale of row.saleRows) {
      const label = voucherLabel(sale.voucher);
      const key = volumeLabel + "::" + label;
      const current = voucherGroups.get(key) || {
        key, label, volume: volumeLabel, units: 0, gross: 0, discount: 0, net: 0, cogs: 0, costKnown: true
      };
      current.units += sale.quantity;
      current.gross += sale.gross;
      current.discount += sale.discount;
      current.net += sale.gross - sale.discount;
      if (sale.unitCost === null) current.costKnown = false;
      else current.cogs += sale.quantity * sale.unitCost;
      voucherGroups.set(key, current);
    }
  }
  const voucherRows = Array.from(voucherGroups.values()).sort((a, b) => a.volume.localeCompare(b.volume) || a.label.localeCompare(b.label));

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">INVENTORY / PERFORMANCE</p><h1>Sales &amp; profit</h1>
        <p>Compare dispatched sales, voucher reductions, purchase costs and gross profit by incoming stock volume.</p></div>
      <div className="admin-heading-actions">
        <Link className="button button--secondary" href="/admin/inventory">Stock overview</Link>
        <Link className="button button--secondary" href="/admin/inventory/volumes">Purchase volumes</Link>
      </div>
    </header>
    {error && <p className="auth-message auth-message--error" role="alert">Inventory reports could not be loaded. Apply the Phase 4.2E database migration before opening this report.</p>}
    <div className="admin-metric-grid admin-metric-grid--four">
      <div><span>Gross merchandise sales</span><strong>{formatPKR(grossSales)}</strong></div>
      <div><span>Voucher discounts on products</span><strong>{formatPKR(voucherDiscounts)}</strong></div>
      <div><span>Net merchandise sales</span><strong>{formatPKR(netSales)}</strong></div>
      <div><span>Gross profit before operating costs</span><strong>{totalProfit === null ? "Not fully costed" : formatPKR(totalProfit)}</strong></div>
    </div>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">VOLUME PROFITABILITY</p><h2>{rows.length} batch lines</h2>
        <p>Purchase investment with known cost: {formatPKR(knownInvestment)}{unknownCostLines ? " · " + unknownCostLines + " line(s) have no recorded purchase cost" : ""}.</p>
      </div></div>
      <p className="admin-field-help">Sales include tracked variants dispatched or delivered through online checkout and inventory-linked manual orders. Voucher discounts are allocated to eligible product lines; free-delivery discounts and gift-card payments are excluded. Profit is a gross product margin before delivery, packaging, tax and operating expenses. Unknown purchase costs are never estimated. Returns are excluded from sales and listed separately.</p>
      {rows.length ? <div className="admin-table-wrap">
        <table className="admin-table admin-profit-table">
          <thead><tr><th>Volume / product</th><th>Received</th><th>Remaining</th><th>Reserved</th><th>Dispatched</th><th>Gross sales</th><th>Voucher discount</th><th>Net sales</th><th>COGS</th><th>Gross profit</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td><strong>{row.volume?.volume_code || "Unknown volume"}</strong><small>{row.product?.title || "Product"} · {row.variant?.sku || "No SKU"}</small></td>
            <td>{row.received}</td><td>{row.available}</td><td>{row.reserved}</td><td>{row.dispatched}</td>
            <td>{formatPKR(row.grossSales)}</td><td>{formatPKR(row.voucherDiscount)}</td><td>{formatPKR(row.netSales)}</td>
            <td>{row.cogs === null ? "Unknown" : formatPKR(row.cogs)}</td>
            <td>{row.grossProfit === null ? "Unknown" : <strong>{formatPKR(row.grossProfit)}</strong>}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-state"><h3>No inventory volume records</h3><p>Record a purchase volume before reviewing per-volume profitability.</p></div>}
    </section>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">VOUCHER PERFORMANCE</p><h2>Sales split by voucher</h2>
        <p>Compare units sold without a voucher against each voucher code and discount rate, per stock volume.</p></div></div>
      {voucherRows.length ? <div className="admin-table-wrap">
        <table className="admin-table admin-profit-table">
          <thead><tr><th>Volume</th><th>Voucher</th><th>Units sold</th><th>Gross sales</th><th>Discount</th><th>Net sales</th><th>COGS</th><th>Gross profit</th></tr></thead>
          <tbody>{voucherRows.map((row) => <tr key={row.key}>
            <td><strong>{row.volume}</strong></td><td>{row.label}</td><td>{row.units}</td>
            <td>{formatPKR(row.gross)}</td><td>{formatPKR(row.discount)}</td><td>{formatPKR(row.net)}</td>
            <td>{row.costKnown ? formatPKR(row.cogs) : "Unknown"}</td>
            <td>{row.costKnown ? <strong>{formatPKR(row.net - row.cogs)}</strong> : "Unknown"}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-state"><p>No dispatched sales have been assigned to a purchase volume yet.</p></div>}
    </section>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">COST CONTROL</p><h2>Purchase investment by volume line</h2>
        <p>Each batch line shows acquisition cost separately from retail sales price.</p></div></div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Volume</th><th>Product</th><th>Season / audience</th><th>Unit cost</th><th>Qty received</th><th>Purchase investment</th><th>Write-offs</th><th>Returned units</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td><strong>{row.volume?.volume_code || "Unknown"}</strong><small>{row.volume?.received_on ? formatDate(row.volume.received_on) : ""}</small></td>
            <td>{row.product?.title || "Product"}<small>{row.variant?.sku || "No SKU"}</small></td>
            <td>{row.product?.season || "Unspecified"} / {row.product?.audience || "—"}</td>
            <td>{row.unitCost === null ? "Unknown" : formatPKR(row.unitCost)}</td>
            <td>{row.received}</td><td>{row.investment === null ? "Unknown" : formatPKR(row.investment)}</td>
            <td>{row.writtenOff}</td><td>{row.returnedQuantity}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  </div>;
}
