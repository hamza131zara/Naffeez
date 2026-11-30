import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ManualOrderForm } from "@/components/manual-order-form";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export const metadata = { title: "Create manual order" };

export default async function NewManualOrderPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdminPermission("orders.create");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: products }, { data: variants }] = await Promise.all([
    admin.from("products")
      .select("id,title,slug,base_price_minor,status")
      .eq("deployment_environment", environment)
      .neq("status", "archived")
      .order("title", { ascending: true })
      .limit(300),
    admin.from("product_variants")
      .select("id,product_id,sku,size_label,color_name,price_override_minor")
      .eq("deployment_environment", environment)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1000)
  ]);
  const productOptions = (products || []).map((product) => ({
    id: product.id,
    title: product.title,
    slug: product.slug,
    basePriceMinor: product.base_price_minor,
    variants: (variants || []).filter((variant) => variant.product_id === product.id).map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      sizeLabel: variant.size_label,
      colorName: variant.color_name,
      priceOverrideMinor: variant.price_override_minor
    }))
  }));

  const errorMessage: Record<string, string> = {
    validation: "Check the required customer, delivery, source and shipping fields.",
    items: "Add at least one valid order item.",
    catalog: "The product catalogue could not be checked. Please retry.",
    product: "A selected product is no longer available in this environment.",
    variant: "A selected variant is not active or does not belong to the selected product.",
    "variant-required": "Select a size/colour variant for this product.",
    "custom-item": "A custom item needs a title and a valid PKR unit price.",
    save: "The order could not be saved. No order was confirmed."
  };

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">ORDERS / NEW</p><h1>Create manual order</h1>
        <p>Record an existing order received through WhatsApp, phone, social media or in person.</p></div>
      <Link className="button button--secondary" href="/admin/orders">Back to orders</Link>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">{errorMessage[params.error] || "The order could not be created."}</p>}
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">MANUAL ORDER ENTRY</p><h2>Customer and items</h2>
        <p>Catalogue product prices are verified on the server. Custom lines are entered and stored as explicit price snapshots.</p></div>
        <span className="admin-status-pill">Staging / Production isolated</span></div>
      <ManualOrderForm products={productOptions} idempotencyKey={randomUUID()} />
    </section>
  </div>;
}
