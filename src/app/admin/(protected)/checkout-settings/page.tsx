import { hasAdminPermission, requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCheckoutReadiness } from "@/lib/checkout/readiness";
import { saveCheckoutPaymentMethod, saveCheckoutSettings, saveDeliveryZone } from "./actions";

export const metadata = { title: "Checkout Settings" };

export default async function AdminCheckoutSettingsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  const access = await requireAdminPermission("delivery.settings");
  const canManagePayments = hasAdminPermission(access.role, "payments.settings");
  const environment = await getDeploymentEnvironment();
  const params = await searchParams;
  const admin = createSupabaseAdminClient();

  const settingsQuery = canManagePayments
    ? admin.from("checkout_settings").select("*")
        .eq("deployment_environment", environment).maybeSingle()
    : Promise.resolve({ data: null });
  const zonesQuery = admin.from("delivery_zones").select("*")
    .eq("deployment_environment", environment).order("city_name");
  const methodsQuery = canManagePayments
    ? admin.from("checkout_payment_methods").select("*")
        .eq("deployment_environment", environment).order("sort_order")
    : Promise.resolve({ data: [] });

  const [settingsResult, zonesResult, methodsResult] = await Promise.all([
    settingsQuery, zonesQuery, methodsQuery
  ]);
  const settings = settingsResult.data;
  const zones = zonesResult.data || [];
  const methods = methodsResult.data || [];
  const readiness = getCheckoutReadiness(zones, methods);

  const methodRows = canManagePayments ? await Promise.all(methods.map(async (method) => {
    let qrUrl: string | null = null;
    if (method.qr_storage_path) {
      const { data } = await admin.storage.from("payment-qr").createSignedUrl(method.qr_storage_path, 60 * 10);
      qrUrl = data?.signedUrl || null;
    }
    return { ...method, qrUrl };
  })) : [];

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div>
        <p className="eyebrow">PHASE 4.2D · PRIVATE OPERATIONS</p>
        <h1>Checkout settings</h1>
        <p>Configure delivery coverage, actual delivery charges and payment instructions for {environment}.</p>
      </div>
      {canManagePayments
        ? <span className={"admin-status-pill " + (settings?.checkout_enabled && readiness.ready ? "is-published" : "")}>
            {settings?.checkout_enabled && readiness.ready
              ? "Checkout enabled"
              : settings?.checkout_enabled
                ? "Enabled · some areas need setup"
                : "Checkout disabled"}
          </span>
        : <span className="admin-status-pill">Delivery manager</span>}
    </header>

    {params.error && <p className="auth-message auth-message--error" role="alert">
      The settings could not be saved ({params.error}). Check required fields and ensure at least one active delivery zone supports an enabled payment method.
    </p>}
    {params.updated && <p className="auth-message auth-message--success" role="status">Checkout settings updated.</p>}

    {canManagePayments && <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">CHECKOUT CONTROL</p>
          <h2>Enable customer checkout</h2>
          <p>Checkout is available to guests and account customers. Customers can order from any active delivery area that has a configured fee and a supported payment method. Other areas remain unavailable until configured.</p>
        </div>
      </div>
      {!readiness.ready && <div className="auth-message auth-message--error admin-field--wide" role="alert">
        <strong>Checkout readiness blockers</strong>
        <ul>{readiness.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      </div>}
      {readiness.ready && <p className="auth-message auth-message--success" role="status">
        Delivery zones and active payment methods pass configuration checks. Complete a customer test order before enabling Production checkout.
      </p>}
      <form action={saveCheckoutSettings} className="admin-form-grid">
        <label className="admin-checkbox admin-field--wide">
          <input type="checkbox" name="checkout_enabled" defaultChecked={settings?.checkout_enabled === true} />
          Enable guest and account customer checkout in this environment
        </label>
        <label className="admin-field">
          <span>QR / bank receipt hold (minutes)</span>
          <input name="qr_reservation_minutes" type="number" min="5" max="1440" defaultValue={settings?.qr_reservation_minutes ?? 30} required />
        </label>
        <label className="admin-field">
          <span>COD confirmation hold (hours)</span>
          <input name="cod_reservation_hours" type="number" min="1" max="168" defaultValue={settings?.cod_reservation_hours ?? 24} required />
        </label>
        <label className="admin-field">
          <span>Receipt review window (hours)</span>
          <input name="proof_review_hours" type="number" min="1" max="168" defaultValue={settings?.proof_review_hours ?? 48} required />
        </label>
        <p className="form-note admin-field--wide">
          Stock is reserved when an order is created. An unsubmitted QR payment holds stock for the configured QR window.
          Submitting a receipt extends the reservation for the receipt-review window. COD holds expire until the order is confirmed.
          Dispatch deducts stock from on-hand inventory; cancellation, rejection and expiry release unconsumed stock.
          Expired holds are swept during catalogue/checkout activity.
        </p>
        <button className="button button--primary" type="submit">Save checkout controls</button>
      </form>
    </section>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">DELIVERY COVERAGE</p>
          <h2>Delivery zones and charges</h2>
          <p>Specific city zones take priority over the All Pakistan fallback. A blank fee is allowed only when a free-delivery threshold is configured; orders below that threshold stay blocked until an admin enters the fee.</p>
        </div>
        <span className="admin-status-pill">{(zones || []).filter((zone) => zone.is_active).length} active</span>
      </div>

      {(zones || []).map((zone) => <form action={saveDeliveryZone} className="admin-form-grid admin-delivery-zone" key={zone.id}>
        <input type="hidden" name="zone_id" value={zone.id} />
        <div className="admin-panel-heading admin-field--wide">
          <div>
            <h3>{zone.zone_name}</h3>
            <p>{zone.is_countrywide ? "All Pakistan · fallback coverage" : zone.city_name}{zone.province_name ? ", " + zone.province_name : ""}{zone.postal_prefix ? " · postal prefix " + zone.postal_prefix : ""}</p>
          </div>
          <label className="admin-checkbox"><input type="checkbox" name="is_active" defaultChecked={zone.is_active} /> Active</label>
        </div>
        <label className="admin-field"><span>Zone name</span><input name="zone_name" maxLength={100} defaultValue={zone.zone_name} required /></label>
        <label className="admin-field"><span>City / area</span><input name="city_name" maxLength={100} defaultValue={zone.city_name} required /></label>
        <label className="admin-field"><span>Province (optional)</span><input name="province_name" maxLength={100} defaultValue={zone.province_name || ""} /></label>
        <label className="admin-field"><span>Postal-code prefix (optional)</span><input name="postal_prefix" maxLength={12} defaultValue={zone.postal_prefix || ""} /></label>
        <label className="admin-checkbox admin-field--wide"><input type="checkbox" name="is_countrywide" defaultChecked={zone.is_countrywide} /> All Pakistan fallback coverage (used when no city zone matches)</label>
        <label className="admin-field"><span>Fee below free-delivery threshold (PKR)</span><input name="shipping_fee" type="number" min="0" step="0.01" defaultValue={zone.shipping_fee_minor === null ? "" : (zone.shipping_fee_minor / 100).toFixed(2)} placeholder="Leave blank until admin sets the fee" /></label>
        <label className="admin-field"><span>Free delivery at/above (PKR)</span><input name="free_shipping_min" type="number" min="0.01" step="0.01" defaultValue={zone.free_shipping_min_minor === null ? "" : (zone.free_shipping_min_minor / 100).toFixed(2)} /></label>
        <label className="admin-field"><span>Match priority</span><input name="priority" type="number" min="-1000" max="1000" defaultValue={zone.priority} /></label>
        <label className="admin-checkbox"><input type="checkbox" name="cod_enabled" defaultChecked={zone.cod_enabled} /> COD available</label>
        <label className="admin-checkbox"><input type="checkbox" name="prepaid_enabled" defaultChecked={zone.prepaid_enabled} /> QR / bank transfer available</label>
        <button className="button button--secondary" type="submit">Save delivery zone</button>
      </form>)}

      <form action={saveDeliveryZone} className="admin-form-grid admin-delivery-zone">
        <p className="eyebrow admin-field--wide">ADD DELIVERY ZONE</p>
        <label className="admin-field"><span>Zone name</span><input name="zone_name" required maxLength={100} placeholder="Lahore city" /></label>
        <label className="admin-field"><span>City / area</span><input name="city_name" required maxLength={100} placeholder="Lahore" /></label>
        <label className="admin-field"><span>Province</span><input name="province_name" maxLength={100} placeholder="Punjab" /></label>
        <label className="admin-field"><span>Postal-code prefix (optional)</span><input name="postal_prefix" maxLength={12} /></label>
        <label className="admin-field"><span>Fee below free-delivery threshold (PKR)</span><input name="shipping_fee" type="number" min="0" step="0.01" placeholder="Enter fee, or leave blank with a free threshold" /></label>
        <label className="admin-field"><span>Free delivery at/above (PKR)</span><input name="free_shipping_min" type="number" min="0.01" step="0.01" /></label>
        <label className="admin-field"><span>Match priority</span><input name="priority" type="number" min="-1000" max="1000" defaultValue="0" /></label>
        <label className="admin-checkbox admin-field--wide"><input type="checkbox" name="is_countrywide" /> All Pakistan fallback coverage (used when no city zone matches)</label>
        <label className="admin-checkbox"><input type="checkbox" name="cod_enabled" /> COD available</label>
        <label className="admin-checkbox"><input type="checkbox" name="prepaid_enabled" /> QR / bank transfer available</label>
        <label className="admin-checkbox"><input type="checkbox" name="is_active" /> Activate this zone</label>
        <button className="button button--primary" type="submit">Add delivery zone</button>
      </form>
    </section>

    {canManagePayments && <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">PAYMENT METHODS</p>
          <h2>Cash on Delivery, Easypaisa and bank transfer</h2>
          <p>Actual account details and QR images must be supplied by the store owner. QR assets remain in a private bucket.</p>
        </div>
      </div>
      {methodRows.map((method) => <form
        action={saveCheckoutPaymentMethod}
        className="admin-form-grid admin-payment-method"
        encType="multipart/form-data"
        key={method.method_code}
      >
        <input type="hidden" name="method_code" value={method.method_code} />
        <div className="admin-panel-heading admin-field--wide">
          <div><h3>{method.display_name}</h3><p>{method.method_code.replaceAll("_", " ")}</p></div>
          <label className="admin-checkbox"><input type="checkbox" name="is_active" defaultChecked={method.is_active} /> Active</label>
        </div>
        <label className="admin-field"><span>Display name</span><input name="display_name" defaultValue={method.display_name} maxLength={80} required /></label>
        <label className="admin-field"><span>Provider / bank (optional)</span><input name="provider_name" defaultValue={method.provider_name || ""} maxLength={80} /></label>
        <label className="admin-field"><span>Account title</span><input name="account_title" defaultValue={method.account_title || ""} maxLength={120} /></label>
        <label className="admin-field"><span>Account / mobile reference</span><input name="account_reference" defaultValue={method.account_reference || ""} maxLength={120} /></label>
        <label className="admin-field"><span>Bank name</span><input name="bank_name" defaultValue={method.bank_name || ""} maxLength={100} /></label>
        <label className="admin-field"><span>Sort order</span><input name="sort_order" type="number" min="-1000" max="1000" defaultValue={method.sort_order} /></label>
        <label className="admin-field admin-field--wide"><span>Customer payment instructions</span><textarea name="instructions" rows={3} defaultValue={method.instructions || ""} maxLength={2000} /></label>
        {method.method_code !== "cod" && <label className="admin-field admin-field--wide">
          <span>QR image (JPG, PNG or WebP · up to 2 MB)</span>
          <input type="file" name="qr_file" accept="image/jpeg,image/png,image/webp" />
          {method.qrUrl && <a className="text-action" href={method.qrUrl} target="_blank" rel="noreferrer">View current private QR ↗</a>}
        </label>}
        <button className="button button--secondary" type="submit">Save {method.display_name}</button>
      </form>)}
    </section>}
    {canManagePayments && <p className="form-note">
      Easypaisa and bank transfer are manual payments: customers transfer funds and submit a receipt; authorized staff verify or reject it.
      This phase does not connect a paid gateway or automate bank verification.
    </p>}
  </div>;
}
