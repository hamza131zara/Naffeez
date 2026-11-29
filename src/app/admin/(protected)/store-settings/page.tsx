import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  saveAnnouncement,
  saveHomepageCampaign,
  saveHomepageSections,
  savePrivateDeliveryPolicies,
  savePrivatePaymentInstructions,
  savePrivateStoreProfile,
  saveSocialLinks
} from "./actions";

export const metadata = { title: "Store Settings" };

type StorefrontRow = { key: string; value_json: Record<string, unknown>; is_published: boolean };
type PrivateSetting = { setting_key: string; value_json: Record<string, unknown>; updated_at: string };

function value<T>(source: Record<string, unknown> | undefined, key: string, fallback: T): T {
  const item = source?.[key];
  return (item === undefined || item === null ? fallback : item) as T;
}

function TextField({ label, name, defaultValue = "", type = "text", help }: {
  label: string; name: string; defaultValue?: string; type?: string; help?: string;
}) {
  return <label className="admin-field">
    <span>{label}</span>
    <input name={name} type={type} defaultValue={defaultValue} maxLength={type === "url" ? 2048 : 5000} />
    {help && <small>{help}</small>}
  </label>;
}

function TextArea({ label, name, defaultValue = "", rows = 3, help }: {
  label: string; name: string; defaultValue?: string; rows?: number; help?: string;
}) {
  return <label className="admin-field admin-field--wide">
    <span>{label}</span>
    <textarea name={name} defaultValue={defaultValue} rows={rows} maxLength={5000} />
    {help && <small>{help}</small>}
  </label>;
}

export default async function StoreSettingsPage({ searchParams }: {
  searchParams: Promise<{ updated?: string; error?: string }>;
}) {
  const { user, role } = await requireAdminPermission("storefront.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: rows } = await admin.from("storefront_content")
    .select("key,value_json,is_published")
    .in("key", ["announcement", "homepage_campaign", "social_links", "homepage_sections"])
    .eq("deployment_environment", environment);
  const content = Object.fromEntries(((rows || []) as StorefrontRow[]).map((row) => [row.key, row]));
  const announcement = content.announcement?.value_json;
  const campaign = content.homepage_campaign?.value_json;
  const sections = content.homepage_sections?.value_json;
  const socialSetting = content.social_links?.value_json;
  const socialLinks = Array.isArray(socialSetting?.links) ? socialSetting.links as Array<Record<string, unknown>> : [];
  const socialFor = (platform: string) => socialLinks.find((link) => link.platform === platform);
  const isSuperAdmin = role === "super_admin";

  let privateSettings: Record<string, Record<string, unknown>> = {};
  if (isSuperAdmin) {
    const { data } = await admin.rpc("admin_get_private_store_settings_for_environment", { p_actor_id: user.id, p_environment: environment });
    privateSettings = Object.fromEntries(((data || []) as PrivateSetting[]).map((row) => [row.setting_key, row.value_json]));
  }
  const profile = privateSettings.store_profile;
  const policies = privateSettings.delivery_policies;
  const payments = privateSettings.payment_instructions;

  return <div className="admin-content admin-settings-page">
    <header className="admin-page-heading">
      <div><p className="eyebrow">WEBSITE CONTROL CENTER</p><h1>Store Settings</h1>
        <p>Manage public storefront content and owner-only business settings.</p><p className="admin-settings-environment">Editing {environment === "staging" ? "Staging" : "Production"} content. Staging changes are stored separately from Production.</p></div>
      <span className="admin-role-pill">{isSuperAdmin ? "Owner controls" : "Content controls"}</span>
    </header>

    {params.updated && <p className="auth-message auth-message--success" role="status">Settings saved successfully ({params.updated}).</p>}
    {params.error && <p className="auth-message auth-message--error" role="alert">Some settings could not be saved. Check the highlighted form fields and try again ({params.error}).</p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">PUBLIC CONTENT</p><h2>Announcement bar</h2>
          <p>Shown across the storefront when enabled and published.</p></div>
          <span className={"admin-status-pill " + (content.announcement?.is_published ? "is-published" : "")}>{content.announcement?.is_published ? "Published" : "Draft / default"}</span>
      </div>
      <form action={saveAnnouncement} className="admin-form-grid">
        <TextField label="Announcement text" name="text" defaultValue={String(value(announcement, "text", "THE NAFFEEZ EDIT · MODERN MENSWEAR"))} />
        <label className="admin-checkbox"><input type="checkbox" name="enabled" defaultChecked={value(announcement, "enabled", true) as boolean} /> Show announcement</label>
        <button className="button button--primary" type="submit">Save announcement</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">HOMEPAGE CAMPAIGN</p><h2>Hero content and media</h2>
          <p>Update the campaign copy, links and image/video URLs. Media URLs must use HTTPS.</p></div>
        <span className={"admin-status-pill " + (content.homepage_campaign?.is_published ? "is-published" : "")}>{content.homepage_campaign?.is_published ? "Published" : "Draft"}</span>
      </div>
      <form action={saveHomepageCampaign} className="admin-form-grid">
        <TextField label="Eyebrow" name="eyebrow" defaultValue={String(value(campaign, "eyebrow", "THE NAFFEEZ EDIT · MODERN MENSWEAR"))} />
        <TextField label="Hero headline (use a new line for line break)" name="headline" defaultValue={String(value(campaign, "headline", "Modern layers.\nTimeless style."))} />
        <TextArea label="Subheading" name="subheading" rows={2} defaultValue={String(value(campaign, "subheading", "A considered edit of everyday menswear — from casual layers to tailored essentials."))} />
        <TextField label="Primary button label" name="primary_cta_label" defaultValue={String(value(campaign, "primary_cta_label", "Explore the collection"))} />
        <TextField label="Primary internal link" name="primary_cta_href" defaultValue={String(value(campaign, "primary_cta_href", "/shop"))} help="Use an internal path such as /shop or /collections." />
        <TextField label="Secondary button label" name="secondary_cta_label" defaultValue={String(value(campaign, "secondary_cta_label", "Discover Naffeez"))} />
        <TextField label="Secondary internal link" name="secondary_cta_href" defaultValue={String(value(campaign, "secondary_cta_href", "/shop"))} />
        <TextField label="Hero video URL" name="hero_video_url" type="url" defaultValue={String(value(campaign, "hero_video_url", ""))} />
        <TextField label="Hero image URL" name="hero_image_url" type="url" defaultValue={String(value(campaign, "hero_image_url", ""))} />
        <TextField label="Video poster URL" name="hero_poster_url" type="url" defaultValue={String(value(campaign, "hero_poster_url", ""))} />
        <TextField label="Media alt text" name="hero_media_alt" defaultValue={String(value(campaign, "hero_media_alt", "Naffeez seasonal menswear campaign"))} />
        <TextField label="Media note" name="hero_media_note" defaultValue={String(value(campaign, "hero_media_note", "01 / THE SEASONAL EDIT"))} />
        <label className="admin-checkbox"><input type="checkbox" name="published" defaultChecked={content.homepage_campaign?.is_published ?? true} /> Publish campaign changes</label>
        <button className="button button--primary" type="submit">Save homepage campaign</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">SOCIAL PROFILES</p><h2>Footer social links</h2>
          <p>Enable, update and publish the official social destinations.</p></div>
        <span className={"admin-status-pill " + (content.social_links?.is_published ? "is-published" : "")}>{content.social_links?.is_published ? "Published" : "Default links"}</span>
      </div>
      <form action={saveSocialLinks} className="admin-form-grid">
        {(["instagram", "facebook", "tiktok", "threads"] as const).map((platform) => {
          const link = socialFor(platform);
          const fallback = {
            instagram: "https://www.instagram.com/naffeezofficial",
            facebook: "https://www.facebook.com/share/1JUA8MGvGM/",
            tiktok: "https://www.tiktok.com/@naffeezofficial",
            threads: "https://www.threads.com/@naffeezofficial"
          }[platform];
          return <div className="admin-social-field" key={platform}>
            <TextField label={platform[0].toUpperCase() + platform.slice(1) + " URL"} name={platform + "_url"} type="url" defaultValue={String(value(link, "url", fallback))} />
            <label className="admin-checkbox"><input type="checkbox" name={platform + "_enabled"} defaultChecked={value(link, "enabled", true) as boolean} /> Enabled</label>
          </div>;
        })}
        <label className="admin-checkbox"><input type="checkbox" name="published" defaultChecked={content.social_links?.is_published ?? true} /> Publish social link changes</label>
        <button className="button button--primary" type="submit">Save social links</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">HOMEPAGE LAYOUT</p><h2>Section visibility</h2>
        <p>Hide a section without deleting its products or content.</p></div></div>
      <form action={saveHomepageSections} className="admin-form-grid">
        {[
          ["show_categories", "Shop by category", true],
          ["show_featured_products", "Selected products", true],
          ["show_product_studio", "Product Studio feature", true],
          ["show_journal", "Journal teaser", true]
        ].map(([key, label, fallback]) => <label className="admin-checkbox" key={String(key)}>
          <input type="checkbox" name={String(key)} defaultChecked={value(sections, String(key), fallback) as boolean} /> {String(label)}
        </label>)}
        <button className="button button--primary" type="submit">Save homepage sections</button>
      </form>
    </section>

    {isSuperAdmin ? <>
      <section className="admin-settings-panel">
        <div className="admin-panel-heading"><div><p className="eyebrow">PRIVATE BUSINESS DETAILS</p><h2>Store identity and contact</h2>
          <p>Owner-only details. These fields are not returned by public storefront queries.</p></div></div>
        <form action={savePrivateStoreProfile} className="admin-form-grid">
          <TextField label="Store display name" name="store_name" defaultValue={String(value(profile, "store_name", "Naffeez"))} />
          <TextField label="Support email" name="support_email" type="email" defaultValue={String(value(profile, "support_email", "naffeezofficial@gmail.com"))} />
          <TextField label="Support phone" name="support_phone" defaultValue={String(value(profile, "support_phone", ""))} />
          <TextField label="WhatsApp number" name="whatsapp_number" defaultValue={String(value(profile, "whatsapp_number", "03716499220"))} />
          <TextArea label="Verified store address" name="address" rows={3} defaultValue={String(value(profile, "address", ""))} help="Leave blank until the final customer-facing address is verified." />
          <TextField label="Google Maps / directions URL" name="maps_url" type="url" defaultValue={String(value(profile, "maps_url", ""))} />
          <TextArea label="Opening hours" name="opening_hours" defaultValue={String(value(profile, "opening_hours", ""))} />
          <button className="button button--primary" type="submit">Save store identity</button>
        </form>
      </section>

      <section className="admin-settings-panel">
        <div className="admin-panel-heading"><div><p className="eyebrow">PRIVATE OPERATIONS</p><h2>Delivery and policies</h2>
          <p>Not published to customers until the owner enters and approves the actual business rules.</p></div></div>
        <form action={savePrivateDeliveryPolicies} className="admin-form-grid">
          <TextArea label="Delivery coverage" name="delivery_coverage" defaultValue={String(value(policies, "delivery_coverage", ""))} />
          <TextArea label="Delivery charges" name="delivery_charges" defaultValue={String(value(policies, "delivery_charges", ""))} />
          <TextArea label="Delivery estimate" name="delivery_estimate" defaultValue={String(value(policies, "delivery_estimate", ""))} />
          <TextArea label="Shipping policy" name="shipping_policy" rows={4} defaultValue={String(value(policies, "shipping_policy", ""))} />
          <TextArea label="Cancellation policy" name="cancellation_policy" rows={4} defaultValue={String(value(policies, "cancellation_policy", ""))} />
          <TextArea label="Exchange and returns policy" name="exchange_return_policy" rows={4} defaultValue={String(value(policies, "exchange_return_policy", ""))} />
          <TextArea label="Cash on Delivery rules" name="cod_rules" defaultValue={String(value(policies, "cod_rules", ""))} />
          <button className="button button--primary" type="submit">Save delivery and policies</button>
        </form>
      </section>

      <section className="admin-settings-panel">
        <div className="admin-panel-heading"><div><p className="eyebrow">PRIVATE PAYMENT INSTRUCTIONS</p><h2>COD, bank and Easypaisa</h2>
          <p>Account references stay private. Payment integrations are not activated by saving these instructions.</p></div></div>
        <form action={savePrivatePaymentInstructions} className="admin-form-grid">
          <label className="admin-checkbox"><input type="checkbox" name="cod_enabled" defaultChecked={value(payments, "cod_enabled", false) as boolean} /> Enable Cash on Delivery</label>
          <TextField label="Bank account title" name="bank_account_title" defaultValue={String(value(payments, "bank_account_title", ""))} />
          <TextField label="Bank name" name="bank_name" defaultValue={String(value(payments, "bank_name", ""))} />
          <TextField label="Bank account reference" name="bank_account_reference" defaultValue={String(value(payments, "bank_account_reference", ""))} />
          <TextField label="Easypaisa account title" name="easypaisa_account_title" defaultValue={String(value(payments, "easypaisa_account_title", ""))} />
          <TextField label="Easypaisa number" name="easypaisa_number" defaultValue={String(value(payments, "easypaisa_number", ""))} />
          <TextArea label="Customer payment instructions" name="payment_instructions" defaultValue={String(value(payments, "payment_instructions", ""))} />
          <button className="button button--primary" type="submit">Save private payment instructions</button>
        </form>
      </section>
    </> : <section className="admin-settings-panel">
      <p className="eyebrow">OWNER-ONLY SETTINGS</p><h2>Private store operations</h2>
      <p>Your current role can update public storefront content. Physical address, delivery rules and payment instructions are restricted to the Super Admin.</p>
    </section>}
  </div>;
}
