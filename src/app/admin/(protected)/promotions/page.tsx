import Link from "next/link";
import { formatPKR } from "@/lib/format";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { createVoucher, deleteVoucher, toggleGiftCardStatus, toggleVoucherStatus } from "./actions";
import { AdminGiftCardCreator } from "@/components/admin-gift-card-creator";
import { AdminDeleteVoucherButton } from "@/components/admin-delete-voucher-button";

export const metadata = { title: "Promotions & Gift Cards" };

export default async function AdminPromotionsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string; deleted?: string }>;
}) {
  await requireAdminPermission("promotions.manage");
  const environment = await getDeploymentEnvironment();
  const params = await searchParams;
  const admin = createSupabaseAdminClient();

  const [{ data: vouchers }, { data: giftCards }, { data: products }, { data: categories }] = await Promise.all([
    admin.from("promotion_vouchers")
      .select("id,code,title,description,voucher_category,event_name,reward_type,percent_off,fixed_amount_minor,min_subtotal_minor,max_discount_minor,total_redemption_limit,per_customer_redemption_limit,first_order_only,starts_at,ends_at,is_active,created_at")
      .eq("deployment_environment", environment).order("created_at", { ascending: false }).limit(200),
    admin.from("gift_cards")
      .select("id,code_suffix,initial_balance_minor,balance_minor,recipient_email,expires_at,status,created_at")
      .eq("deployment_environment", environment).order("created_at", { ascending: false }).limit(200),
    admin.from("products").select("id,title,slug")
      .eq("deployment_environment", environment).neq("status", "archived").order("title").limit(300),
    admin.from("categories").select("id,name")
      .eq("deployment_environment", environment).eq("is_active", true).order("sort_order").limit(100)
  ]);

  const voucherIds = (vouchers || []).map((voucher) => voucher.id);
  const { data: redemptions } = voucherIds.length
    ? await admin.from("voucher_redemptions").select("voucher_id").in("voucher_id", voucherIds)
    : { data: [] };
  const counts = new Map<string, number>();
  for (const redemption of redemptions || []) {
    counts.set(redemption.voucher_id, (counts.get(redemption.voucher_id) || 0) + 1);
  }

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div>
        <p className="eyebrow">PHASE 4.2D · PROMOTIONS</p>
        <h1>Promotions & gift cards</h1>
        <p>Create voucher campaigns, next-purchase rewards, event offers and stored-value gift cards for {environment}.</p>
      </div>
      <Link className="button button--secondary" href="/admin/checkout-settings">Checkout settings ↗</Link>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">
      {params.error === "voucher-category-overlap"
        ? "A category is selected in both the allow and exclude lists. Remove it from one list. To include every category, leave both category lists unchecked."
        : params.error === "voucher-product-overlap"
          ? "A product is selected in both the allow and exclude lists. Remove it from one list."
          : params.error === "voucher-code-taken"
            ? "That voucher code already exists. Use Edit on the existing campaign instead of creating a duplicate."
            : params.error === "voucher-used-delete"
              ? "This voucher has already been redeemed and cannot be deleted because order history must be preserved. Pause it to prevent future use."
              : params.error === "voucher-delete"
                ? "The voucher could not be deleted. It may have an order redemption record; refresh and check its usage."
                : params.error === "voucher-check"
                  ? "The voucher code could not be checked for duplicates. Please try again."
                  : params.error === "scope"
                    ? "One or more selected products/categories are not available in this environment. Refresh the page and try again."
                    : params.error === "voucher-validation"
                      ? "Check the campaign title, code, reward, minimum spend, limits, dates and eligibility selections."
                      : "The promotion change could not be saved (" + params.error + "). Review the fields and try again."}
    </p>}
    {(params.created || params.updated || params.deleted) && <p className="auth-message auth-message--success" role="status">
      {params.deleted ? "The unused voucher was permanently deleted." : "The promotion change has been saved."}
    </p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">VOUCHER CAMPAIGN</p>
          <h2>Create a coupon or offer</h2>
          <p>Percentage offers: 5%, 10%, 15%, 25% and 30%. One voucher may be combined with one gift-card balance.</p>
        </div>
      </div>
      <form action={createVoucher} className="admin-form-grid">
        <label className="admin-field"><span>Voucher code</span><input name="code" required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,31}" placeholder="NAFFEEZ15" /></label>
        <label className="admin-field"><span>Campaign title</span><input name="title" required minLength={2} maxLength={120} placeholder="Next-purchase reward" /></label>
        <label className="admin-field"><span>Voucher category</span><select name="voucher_category" defaultValue="next_purchase">
          <option value="next_purchase">Next purchase</option>
          <option value="event">Event / seasonal</option>
          <option value="gift">Gift / customer reward</option>
          <option value="other">Other</option>
        </select></label>
        <label className="admin-field"><span>Event name (required for event vouchers)</span><input name="event_name" maxLength={120} placeholder="Eid, Independence Day, winter launch…" /></label>
        <label className="admin-field"><span>Reward type</span><select name="reward_type" defaultValue="percentage">
          <option value="percentage">Percentage off</option>
          <option value="fixed_amount">Fixed PKR amount off</option>
          <option value="free_delivery">Free delivery</option>
        </select></label>
        <label className="admin-field"><span>Percentage discount</span><select name="percent_off" defaultValue="15">
          <option value="5">5% off</option><option value="10">10% off</option><option value="15">15% off</option>
          <option value="25">25% off</option><option value="30">30% off</option>
        </select></label>
        <label className="admin-field"><span>Fixed discount (PKR · fixed amount only)</span><input name="fixed_amount" type="number" min="0" step="0.01" placeholder="e.g. 500" /></label>
        <label className="admin-field">
          <span>Minimum merchandise spend (PKR)</span>
          <input name="min_subtotal" type="number" min="0" step="0.01" defaultValue="4500.00" required />
          <small>Enter the minimum merchandise subtotal required to redeem the voucher. Delivery charges are excluded.</small>
        </label>
        <label className="admin-field"><span>Maximum discount cap (optional PKR)</span><input name="max_discount" type="number" min="0" step="0.01" placeholder="No cap" /></label>
        <label className="admin-field"><span>Total redemptions (optional)</span><input name="total_redemption_limit" type="number" min="1" step="1" placeholder="Unlimited" /></label>
        <label className="admin-field"><span>Uses per customer</span><input name="per_customer_redemption_limit" type="number" min="1" max="100" step="1" defaultValue="1" required /></label>
        <label className="admin-checkbox"><input type="checkbox" name="first_order_only" /> First purchase only</label>
        <label className="admin-field"><span>Starts at (Pakistan time)</span><input name="starts_at" type="datetime-local" /></label>
        <label className="admin-field"><span>Ends at (optional, Pakistan time)</span><input name="ends_at" type="datetime-local" /></label>
        <label className="admin-field admin-field--wide"><span>Short description</span><textarea name="description" rows={2} maxLength={1000} placeholder="Terms or campaign details visible to the admin team." /></label>

        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Only allow selected products (optional)</legend>
          {(products || []).map((product) => <label key={product.id}>
            <input type="checkbox" name="allowed_product_ids" value={product.id} />{product.title}
          </label>)}
          <small>Leave all products unchecked to allow all eligible products. A product cannot be both allowed and excluded.</small>
        </fieldset>
        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Exclude products (optional)</legend>
          {(products || []).map((product) => <label key={product.id}>
            <input type="checkbox" name="excluded_product_ids" value={product.id} />{product.title}
          </label>)}
          <small>Do not select a product that is already selected in the allow list.</small>
        </fieldset>
        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Only allow selected categories (optional)</legend>
          {(categories || []).map((category) => <label key={category.id}>
            <input type="checkbox" name="allowed_category_ids" value={category.id} />{category.name}
          </label>)}
          <small>Leave all categories unchecked to allow all active categories. A category cannot be both allowed and excluded.</small>
        </fieldset>
        <fieldset className="admin-field admin-field--wide admin-option-checks">
          <legend>Exclude categories (optional)</legend>
          {(categories || []).map((category) => <label key={category.id}>
            <input type="checkbox" name="excluded_category_ids" value={category.id} />{category.name}
          </label>)}
          <small>Do not select a category that is already selected in the allow list.</small>
        </fieldset>
        <label className="admin-checkbox"><input type="checkbox" name="is_active" /> Activate immediately</label>
        <p className="form-note admin-field--wide">
          Eligibility, dates, minimum spend, usage limits and product/category scope are verified by the database on quote and order creation.
          You can edit campaign rules at any time. Used vouchers cannot be permanently deleted; pause them to preserve order and redemption history.
        </p>
        <button className="button button--primary" type="submit">Create voucher campaign</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">CAMPAIGNS</p><h2>Voucher campaigns</h2></div>
        <span className="admin-status-pill">{(vouchers || []).length} campaigns</span>
      </div>
      {(vouchers || []).length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Code / campaign</th><th>Reward</th><th>Minimum spend</th><th>Usage</th><th>Validity</th><th>Status</th><th></th></tr></thead>
          <tbody>{(vouchers || []).map((voucher) => {
            const reward = voucher.reward_type === "percentage"
              ? String(voucher.percent_off) + "% off"
              : voucher.reward_type === "fixed_amount"
                ? formatPKR(voucher.fixed_amount_minor || 0) + " off"
                : "Free delivery";
            const used = counts.get(voucher.id) || 0;
            return <tr key={voucher.id}>
              <td><strong>{voucher.code}</strong><small>{voucher.title} · {voucher.voucher_category.replaceAll("_", " ")}{voucher.event_name ? " · " + voucher.event_name : ""}</small></td>
              <td>{reward}</td>
              <td>{formatPKR(voucher.min_subtotal_minor)}</td>
              <td>{used}{voucher.total_redemption_limit ? " / " + voucher.total_redemption_limit : " / unlimited"}</td>
              <td>{new Date(voucher.starts_at).toLocaleDateString("en-PK")}{voucher.ends_at ? " – " + new Date(voucher.ends_at).toLocaleDateString("en-PK") : ""}</td>
              <td><span className={"admin-status-pill " + (voucher.is_active ? "is-published" : "")}>{voucher.is_active ? "Active" : "Paused"}</span></td>
              <td>
                <div className="admin-table-actions">
                  <Link className="text-action" href={"/admin/promotions/" + voucher.id}>Edit</Link>
                  <form action={toggleVoucherStatus}>
                    <input type="hidden" name="voucher_id" value={voucher.id} />
                    <input type="hidden" name="next_status" value={voucher.is_active ? "paused" : "active"} />
                    <button className="text-action" type="submit">{voucher.is_active ? "Pause" : "Activate"}</button>
                  </form>
                  {used === 0
                    ? <form action={deleteVoucher}>
                        <input type="hidden" name="voucher_id" value={voucher.id} />
                        <input type="hidden" name="confirm_delete" value="yes" />
                        <AdminDeleteVoucherButton />
                      </form>
                    : <small title="Keep this voucher because it has order redemption history.">Used · keep history</small>}
                </div>
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="empty-state"><p>No voucher campaigns have been created in this environment.</p></div>}
    </section>

    <AdminGiftCardCreator />

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">STORED VALUE LEDGER</p>
          <h2>Issued gift cards</h2>
          <p>Only the final four characters are displayed. The full gift-card code is shown once at issue time.</p>
        </div>
        <span className="admin-status-pill">{(giftCards || []).length} cards</span>
      </div>
      {(giftCards || []).length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Gift card</th><th>Initial value</th><th>Balance</th><th>Recipient</th><th>Expiry</th><th>Status</th><th></th></tr></thead>
          <tbody>{(giftCards || []).map((card) => <tr key={card.id}>
            <td>•••• {card.code_suffix}</td>
            <td>{formatPKR(card.initial_balance_minor)}</td>
            <td><strong>{formatPKR(card.balance_minor)}</strong></td>
            <td>{card.recipient_email || "Unassigned"}</td>
            <td>{card.expires_at ? new Date(card.expires_at).toLocaleDateString("en-PK") : "No expiry"}</td>
            <td><span className="admin-status-pill">{card.status}</span></td>
            <td>{card.status === "active" || card.status === "paused" ? <form action={toggleGiftCardStatus}>
              <input type="hidden" name="gift_card_id" value={card.id} />
              <input type="hidden" name="next_status" value={card.status === "active" ? "paused" : "active"} />
              <button className="text-action" type="submit">{card.status === "active" ? "Pause" : "Activate"}</button>
            </form> : null}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-state"><p>No gift cards have been issued in this environment.</p></div>}
    </section>
  </div>;
}
