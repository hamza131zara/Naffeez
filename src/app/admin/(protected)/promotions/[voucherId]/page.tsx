import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { updateVoucher } from "../actions";

export const metadata = { title: "Edit voucher campaign" };

function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  return date.toLocaleString("sv-SE", { timeZone: "Asia/Karachi", hour12: false }).slice(0, 16).replace(" ", "T");
}

function moneyInput(minor: number | null) {
  return minor === null ? "" : (minor / 100).toFixed(2);
}

const errorMessages: Record<string, string> = {
  "voucher-validation": "Some campaign fields are incomplete or invalid. Check the code, title, reward, minimum spend, usage limits and dates.",
  "voucher-category-overlap": "The same category is selected in both the allow and exclude lists. Remove it from one list. To include all categories, leave both lists unchecked.",
  "voucher-product-overlap": "The same product is selected in both the allow and exclude lists. Remove it from one list.",
  "voucher-code-taken": "Another voucher already uses this code. Choose a different code.",
  scope: "One or more selected products or categories are no longer active in this environment. Refresh the page and review the eligibility lists.",
  "voucher-save": "The campaign could not be saved. The previous campaign settings remain unchanged."
};

export default async function EditVoucherPage({ params, searchParams }: {
  params: Promise<{ voucherId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAdminPermission("promotions.manage");
  const [{ voucherId }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(voucherId)) notFound();

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: voucher }, { data: products }, { data: categories }] = await Promise.all([
    admin.from("promotion_vouchers").select("*")
      .eq("id", voucherId).eq("deployment_environment", environment).maybeSingle(),
    admin.from("products").select("id,title,slug")
      .eq("deployment_environment", environment).neq("status", "archived").order("title").limit(300),
    admin.from("categories").select("id,name")
      .eq("deployment_environment", environment).eq("is_active", true).order("sort_order").limit(100)
  ]);
  if (!voucher) notFound();

  const allowedProducts = voucher.allowed_product_ids || [];
  const excludedProducts = voucher.excluded_product_ids || [];
  const allowedCategories = voucher.allowed_category_ids || [];
  const excludedCategories = voucher.excluded_category_ids || [];

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div>
        <p className="eyebrow">VOUCHER CAMPAIGN · {environment.toUpperCase()}</p>
        <h1>Edit {voucher.code}</h1>
        <p>Update campaign rules, product/category eligibility and its active or paused status.</p>
      </div>
      <Link className="button button--secondary" href="/admin/promotions">Back to promotions ↗</Link>
    </header>

    {query.error && <p className="auth-message auth-message--error" role="alert">
      {errorMessages[query.error] || "The voucher change could not be saved. Review the details and try again."}
    </p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">EDIT CAMPAIGN</p>
          <h2>Voucher settings</h2>
          <p>Past order totals and redemption records remain unchanged. These settings control future voucher use.</p>
        </div>
        <span className={"admin-status-pill " + (voucher.is_active ? "is-published" : "")}>
          {voucher.is_active ? "Active" : "Paused"}
        </span>
      </div>

      <form action={updateVoucher} className="admin-form-grid">
        <input type="hidden" name="voucher_id" value={voucher.id} />
        <label className="admin-field"><span>Voucher code</span><input name="code" required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,31}" defaultValue={voucher.code} /></label>
        <label className="admin-field"><span>Campaign title</span><input name="title" required minLength={2} maxLength={120} defaultValue={voucher.title} /></label>
        <label className="admin-field"><span>Voucher category</span><select name="voucher_category" defaultValue={voucher.voucher_category}>
          <option value="next_purchase">Next purchase</option>
          <option value="event">Event / seasonal</option>
          <option value="gift">Gift / customer reward</option>
          <option value="other">Other</option>
        </select></label>
        <label className="admin-field"><span>Event name (required for event vouchers)</span><input name="event_name" maxLength={120} defaultValue={voucher.event_name || ""} placeholder="Eid, Independence Day, winter launch…" /></label>
        <label className="admin-field"><span>Reward type</span><select name="reward_type" defaultValue={voucher.reward_type}>
          <option value="percentage">Percentage off</option>
          <option value="fixed_amount">Fixed PKR amount off</option>
          <option value="free_delivery">Free delivery</option>
        </select></label>
        <label className="admin-field"><span>Percentage discount</span><select name="percent_off" defaultValue={String(voucher.percent_off ?? 15)}>
          <option value="5">5% off</option><option value="10">10% off</option><option value="15">15% off</option>
          <option value="25">25% off</option><option value="30">30% off</option>
        </select></label>
        <label className="admin-field"><span>Fixed discount (PKR · fixed amount only)</span><input name="fixed_amount" type="number" min="0" step="0.01" defaultValue={moneyInput(voucher.fixed_amount_minor)} /></label>
        <label className="admin-field"><span>Minimum merchandise spend (PKR)</span><input name="min_subtotal" type="number" min="0" step="0.01" required defaultValue={moneyInput(voucher.min_subtotal_minor)} /><small>Delivery charges are excluded.</small></label>
        <label className="admin-field"><span>Maximum discount cap (optional PKR)</span><input name="max_discount" type="number" min="0" step="0.01" defaultValue={moneyInput(voucher.max_discount_minor)} placeholder="No cap" /></label>
        <label className="admin-field"><span>Total redemptions (optional)</span><input name="total_redemption_limit" type="number" min="1" step="1" defaultValue={voucher.total_redemption_limit ?? ""} placeholder="Unlimited" /></label>
        <label className="admin-field"><span>Uses per customer</span><input name="per_customer_redemption_limit" type="number" min="1" max="100" step="1" required defaultValue={voucher.per_customer_redemption_limit} /></label>
        <label className="admin-checkbox"><input type="checkbox" name="first_order_only" defaultChecked={voucher.first_order_only} /> First purchase only</label>
        <label className="admin-field"><span>Starts at (Pakistan time)</span><input name="starts_at" type="datetime-local" defaultValue={localDateTime(voucher.starts_at)} /></label>
        <label className="admin-field"><span>Ends at (optional, Pakistan time)</span><input name="ends_at" type="datetime-local" defaultValue={localDateTime(voucher.ends_at)} /></label>
        <label className="admin-field admin-field--wide"><span>Short description</span><textarea name="description" rows={2} maxLength={1000} defaultValue={voucher.description || ""} /></label>

        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Only allow selected products (optional)</legend>
          {(products || []).map((product) => <label key={product.id}>
            <input type="checkbox" name="allowed_product_ids" value={product.id} defaultChecked={allowedProducts.includes(product.id)} />{product.title}
          </label>)}
          <small>Leave all products unchecked to allow all eligible products.</small>
        </fieldset>
        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Exclude products (optional)</legend>
          {(products || []).map((product) => <label key={product.id}>
            <input type="checkbox" name="excluded_product_ids" value={product.id} defaultChecked={excludedProducts.includes(product.id)} />{product.title}
          </label>)}
        </fieldset>
        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Only allow selected categories (optional)</legend>
          {(categories || []).map((category) => <label key={category.id}>
            <input type="checkbox" name="allowed_category_ids" value={category.id} defaultChecked={allowedCategories.includes(category.id)} />{category.name}
          </label>)}
          <small>Leave all categories unchecked to allow all active categories.</small>
        </fieldset>
        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Exclude categories (optional)</legend>
          {(categories || []).map((category) => <label key={category.id}>
            <input type="checkbox" name="excluded_category_ids" value={category.id} defaultChecked={excludedCategories.includes(category.id)} />{category.name}
          </label>)}
          <small>The same category cannot appear in both allow and exclude lists.</small>
        </fieldset>
        <label className="admin-checkbox"><input type="checkbox" name="is_active" defaultChecked={voucher.is_active} /> Campaign active (uncheck to pause)</label>
        <p className="form-note admin-field--wide">
          Changes apply to future redemptions. Existing orders and voucher redemption history are preserved.
        </p>
        <button className="button button--primary" type="submit">Save voucher changes</button>
      </form>
    </section>
  </div>;
}
