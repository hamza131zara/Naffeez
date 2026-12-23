import Link from "next/link";
import { formatDate, formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { InventoryVolumeReceiptForm } from "./volume-receipt-form";

export const metadata = { title: "Purchase Volumes" };

type VariantRecord = {
  id: string;
  sku: string | null;
  size_label: string | null;
  color_name: string | null;
  products: { title: string } | { title: string }[] | null;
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
  searchParams: Promise<{ error?: string; received?: string }>;
}) {
  await requireAdminPermission("inventory.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: variants }, { data: volumes }] = await Promise.all([
    admin.from("product_variants")
      .select("id,sku,size_label,color_name,products!inner(title)")
      .eq("deployment_environment", environment)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    admin.from("inventory_volumes")
      .select("id,volume_code,volume_label,volume_type,supplier_name,received_on,notes,inventory_volume_items(quantity_received,quantity_available,quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor)")
      .eq("deployment_environment", environment)
      .order("received_on", { ascending: false })
      .limit(100)
  ]);

  const options = ((variants || []) as unknown as VariantRecord[]).map((variant) => {
    const product = Array.isArray(variant.products) ? variant.products[0] : variant.products;
    return {
      id: variant.id,
      label: [product?.title || "Product", variant.sku || "No SKU", variant.size_label || "No size", variant.color_name || "No colour"].join(" · ")
    };
  });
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
      <div><p className="eyebrow">INVENTORY / PROCUREMENT</p><h1>Purchase volumes</h1>
        <p>Record incoming stock in batches. Each volume keeps its own acquisition cost and FIFO sales history.</p></div>
      <div className="admin-heading-actions">
        <Link className="button button--secondary" href="/admin/inventory">Stock overview</Link>
        <Link className="button button--secondary" href="/admin/inventory/reports">Sales &amp; profit</Link>
      </div>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "invalid" ? "Complete the volume code, name, date and other required details. The code must use letters, numbers, hyphens or underscores."
        : params.error === "volume-code" ? "That volume code already exists in this environment. Use a different code for this receipt."
        : params.error === "duplicate-variant" ? "A product size/colour variant can appear only once in a purchase volume. Combine its quantities in one line."
        : params.error === "lines" ? "Each line needs an active SKU, a whole-number quantity of at least 1 and an actual unit purchase cost in PKR."
        : params.error === "permission" ? "Your admin role does not have permission to receive stock."
        : params.error === "environment" ? "One of the selected variants belongs to a different deployment environment. Refresh the page and try again."
        : "The purchase receipt could not be saved. No stock should be considered received until the success confirmation appears; the technical reason has been recorded in server logs."}
    </p>}
    {params.received && <p className="auth-message auth-message--success" role="status">Purchase volume received. Stock and cost records have been updated.</p>}
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">NEW RECEIPT</p><h2>Receive a purchase volume</h2>
        <p>One volume may contain multiple products, colours and sizes.</p></div></div>
      <InventoryVolumeReceiptForm variants={options} />
    </section>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">BATCH HISTORY</p><h2>Recent volumes</h2>
        <p>Legacy stock is marked as uncosted until a purchase cost is recorded.</p></div>
        <span className="admin-role-pill">{volumeRows.length} volumes</span>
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
      </div> : <div className="empty-state"><h3>No purchase volumes yet</h3><p>Record a purchase volume above. Current Staging stock will be carried forward as an uncosted opening volume after the database migration is applied.</p></div>}
    </section>
  </div>;
}
