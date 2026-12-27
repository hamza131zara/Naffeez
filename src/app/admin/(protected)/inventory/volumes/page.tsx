import Link from "next/link";
import { formatDate, formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { InventoryVolumeReceiptForm } from "./volume-receipt-form";

export const metadata = { title: "Receive Stock" };

type InventoryLevelRecord = {
  quantity_on_hand: number;
  quantity_reserved: number;
  low_stock_threshold: number;
};
type VariantRecord = {
  id: string;
  sku: string | null;
  size_label: string | null;
  color_name: string | null;
  is_active: boolean;
  products: { id: string; title: string; slug: string; status: string } | { id: string; title: string; slug: string; status: string }[] | null;
  inventory_levels: InventoryLevelRecord | InventoryLevelRecord[] | null;
};
type ProductOption = {
  id: string;
  title: string;
  slug: string;
  variants: Array<{
    id: string;
    sku: string | null;
    sizeLabel: string;
    colorName: string;
    quantityOnHand: number;
    quantityReserved: number;
    availableQuantity: number;
  }>;
};
type VolumeItemRecord = {
  quantity_received: number;
  quantity_available: number;
  quantity_reserved: number;
  quantity_sold: number;
  quantity_written_off: number;
  unit_cost_minor: number | null;
};
type VolumeRecord = {
  id: string;
  volume_code: string;
  volume_label: string;
  volume_type: string;
  supplier_name: string | null;
  received_on: string;
  notes: string | null;
  inventory_volume_items: VolumeItemRecord[] | null;
};

export default async function AdminInventoryVolumesPage({ searchParams }: {
  searchParams: Promise<{ error?: string; received?: string; productId?: string }>;
}) {
  await requireAdminPermission("inventory.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: variants }, { data: volumes }] = await Promise.all([
    admin.from("product_variants")
      .select("id,sku,size_label,color_name,is_active,products!inner(id,title,slug,status),inventory_levels(quantity_on_hand,quantity_reserved,low_stock_threshold)")
      .eq("deployment_environment", environment)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1000),
    admin.from("inventory_volumes")
      .select("id,volume_code,volume_label,volume_type,supplier_name,received_on,notes,inventory_volume_items(quantity_received,quantity_available,quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor)")
      .eq("deployment_environment", environment)
      .order("received_on", { ascending: false })
      .limit(100)
  ]);

  const productsById = new Map<string, ProductOption>();
  for (const variant of (variants || []) as unknown as VariantRecord[]) {
    const product = Array.isArray(variant.products) ? variant.products[0] : variant.products;
    if (!product || product.status === "archived" || product.slug.toLowerCase().startsWith("sample-")) continue;
    const stock = Array.isArray(variant.inventory_levels) ? variant.inventory_levels[0] : variant.inventory_levels;
    const option = productsById.get(product.id) || {
      id: product.id,
      title: product.title,
      slug: product.slug,
      variants: []
    };
    option.variants.push({
      id: variant.id,
      sku: variant.sku,
      sizeLabel: variant.size_label || "One Size",
      colorName: variant.color_name || "Unspecified colour",
      quantityOnHand: stock?.quantity_on_hand ?? 0,
      quantityReserved: stock?.quantity_reserved ?? 0,
      availableQuantity: Math.max(0, (stock?.quantity_on_hand ?? 0) - (stock?.quantity_reserved ?? 0))
    });
    productsById.set(product.id, option);
  }
  const productOptions = Array.from(productsById.values())
    .filter((product) => product.variants.length > 0)
    .sort((a, b) => a.title.localeCompare(b.title));

  const volumeRows = ((volumes || []) as unknown as VolumeRecord[]).map((volume) => {
    const items = volume.inventory_volume_items || [];
    const totalUnits = items.reduce((sum, item) => sum + item.quantity_received, 0);
    const available = items.reduce((sum, item) => sum + item.quantity_available, 0);
    const reserved = items.reduce((sum, item) => sum + item.quantity_reserved, 0);
    const sold = items.reduce((sum, item) => sum + item.quantity_sold, 0);
    const costsKnown = items.every((item) => item.unit_cost_minor !== null);
    const investment = costsKnown
      ? items.reduce((sum, item) => sum + item.quantity_received * (item.unit_cost_minor || 0), 0)
      : null;
    return { ...volume, totalUnits, available, reserved, sold, investment, itemCount: items.length };
  });

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">INVENTORY / PROCUREMENT</p><h1>Receive stock</h1>
        <p>Add incoming pieces by product, size and colour. Existing stock is increased; it is never replaced.</p></div>
      <div className="admin-heading-actions">
        <Link className="button button--secondary" href="/admin/inventory">Stock overview</Link>
        <Link className="button button--secondary" href="/admin/inventory/reports">Sales &amp; profit</Link>
      </div>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "invalid" ? "Complete the receipt code, name and received date. The code must use letters, numbers, hyphens or underscores."
        : params.error === "volume-code" ? "That receipt code already exists. Use a different batch code."
        : params.error === "duplicate-variant" ? "A size/colour SKU can appear only once in a receipt. Check the quantity matrix."
        : params.error === "lines" ? "Each received line needs an active size/colour SKU, a whole-number quantity above zero and a valid unit purchase cost."
        : params.error === "permission" ? "Your admin role does not have permission to receive stock."
        : params.error === "environment" ? "One of the selected variants belongs to a different deployment environment. Refresh and select the matching Production or Staging product."
        : "The purchase receipt could not be saved. No stock should be considered received until the success confirmation appears. The technical reason is in server logs."}
    </p>}
    {params.received && <p className="auth-message auth-message--success" role="status">Purchase receipt saved. Stock, purchase-cost batches and FIFO records have been updated.</p>}
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">NEW RECEIPT</p><h2>Record incoming stock</h2>
        <p>Choose one or more products. Enter quantities at the size × colour intersection. Use a default purchase cost per product and override only when a specific SKU differs. Each receipt keeps its actual acquisition costs and FIFO sales history for accurate cost-of-goods reporting.</p></div></div>
      <InventoryVolumeReceiptForm products={productOptions} initialProductId={params.productId || ""} />
    </section>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">BATCH HISTORY</p><h2>Recent receipts</h2>
        <p>Every receipt retains its own supplier, date, quantities and actual acquisition costs.</p></div>
        <span className="admin-role-pill">{volumeRows.length} receipts</span>
      </div>
      {volumeRows.length ? <div className="admin-volume-list">
        {volumeRows.map((volume) => <article className="admin-volume-card" key={volume.id}>
          <div className="admin-inventory-heading">
            <div><strong>{volume.volume_label}</strong><small>{volume.volume_code} · {volume.volume_type} · {formatDate(volume.received_on)}</small></div>
            <span className="admin-status-pill">{volume.itemCount} SKUs</span>
          </div>
          <div className="admin-stock-metrics">
            <span>Received <strong>{volume.totalUnits}</strong></span>
            <span>Available <strong>{volume.available}</strong></span>
            <span>Reserved <strong>{volume.reserved}</strong></span>
            <span>Dispatched <strong>{volume.sold}</strong></span>
            <span>Purchase investment <strong>{volume.investment === null ? "Cost not recorded" : formatPKR(volume.investment)}</strong></span>
          </div>
          {volume.supplier_name && <p className="admin-volume-note">Supplier: {volume.supplier_name}</p>}
          {volume.notes && <p className="admin-volume-note">{volume.notes}</p>}
        </article>)}
      </div> : <div className="empty-state"><h3>No purchase receipts yet</h3><p>Record the next supplier delivery above. Older stock without a recorded acquisition cost remains marked as uncosted and is never estimated.</p></div>}
    </section>
  </div>;
}
