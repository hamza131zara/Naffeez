import { requireAdminPermission } from "@/lib/supabase/permissions";
import { AdminHeroCampaignManager, type HeroCampaignDraft } from "@/components/admin-hero-campaign-manager";
import { LAUNCH_CATEGORIES } from "@/lib/catalog/categories";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  saveAnnouncement,
  saveHomepageCampaign,
  saveHomepageSections,
  savePrivateDeliveryPolicies,
  savePrivatePaymentInstructions,
  savePrivateStoreProfile,
  saveSocialLinks,
  saveCategorySizeGuides,
  saveHomepageExperience
} from "./actions";

export const metadata = { title: "Store Settings" };

type StorefrontRow = { key: string; value_json: Record<string, unknown>; is_published: boolean };
type PrivateSetting = { setting_key: string; value_json: Record<string, unknown>; updated_at: string };

const DEFAULT_HERO_CAMPAIGNS: Omit<HeroCampaignDraft, "id">[] = [
  {
    name: "01 · The Seasonal Edit", enabled: true,
    show_eyebrow: true, show_headline: true, show_subheading: true,
    show_primary_cta: true, show_secondary_cta: true, show_media_note: true,
    letter_spacing_eyebrow: 0, letter_spacing_headline: 0, letter_spacing_subheading: 0,
    letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0, text_highlights: "",
    hero_overlay_color: "#000000", hero_overlay_opacity: 16,
    eyebrow: "THE NAFFEEZ EDIT · MODERN MENSWEAR",
    headline: "Modern layers.\nTimeless style.",
    subheading: "A considered edit of everyday menswear — from casual layers to tailored essentials.",
    primary_cta_label: "Explore the collection", primary_cta_href: "/shop",
    secondary_cta_label: "Discover Naffeez", secondary_cta_href: "/about",
    hero_video_url: "", hero_image_url: process.env.NEXT_PUBLIC_HERO_IMAGE_URL || "",
    hero_poster_url: process.env.NEXT_PUBLIC_HERO_POSTER_URL || "",
    hero_media_alt: "Naffeez seasonal menswear campaign",
    hero_media_note: "01 / THE SEASONAL EDIT"
  },
  {
    name: "02 · The Shirt Edit", enabled: false,
    show_eyebrow: true, show_headline: true, show_subheading: true,
    show_primary_cta: true, show_secondary_cta: true, show_media_note: true,
    letter_spacing_eyebrow: 0, letter_spacing_headline: 0, letter_spacing_subheading: 0,
    letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0, text_highlights: "",
    hero_overlay_color: "#000000", hero_overlay_opacity: 16,
    eyebrow: "THE EVERYDAY EDIT",
    headline: "The shirt edit.\nMade effortless.",
    subheading: "Easy layers, thoughtful details and versatile pieces for every day.",
    primary_cta_label: "Explore shirts", primary_cta_href: "/shop",
    secondary_cta_label: "Discover Naffeez", secondary_cta_href: "/about",
    hero_video_url: "", hero_image_url: "", hero_poster_url: "",
    hero_media_alt: "Naffeez shirt collection campaign", hero_media_note: "02 / THE SHIRT EDIT"
  },
  {
    name: "03 · Seasonal Layers", enabled: false,
    show_eyebrow: true, show_headline: true, show_subheading: true,
    show_primary_cta: true, show_secondary_cta: true, show_media_note: true,
    letter_spacing_eyebrow: 0, letter_spacing_headline: 0, letter_spacing_subheading: 0,
    letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0, text_highlights: "",
    hero_overlay_color: "#000000", hero_overlay_opacity: 16,
    eyebrow: "THE NEW SEASON",
    headline: "Layers with purpose.\nStyle without effort.",
    subheading: "Modern silhouettes and considered layers for cooler days and changing plans.",
    primary_cta_label: "Explore the edit", primary_cta_href: "/shop",
    secondary_cta_label: "Our approach", secondary_cta_href: "/about",
    hero_video_url: "", hero_image_url: "", hero_poster_url: "",
    hero_media_alt: "Naffeez seasonal layers campaign", hero_media_note: "03 / SEASONAL LAYERS"
  }
];

function getCampaignDrafts(saved: Record<string, unknown> | undefined): HeroCampaignDraft[] {
  const storedSlides = Array.isArray(saved?.slides) ? saved.slides : saved ? [saved] : [];
  const count = Math.min(12, Math.max(3, storedSlides.length));

  return Array.from({ length: count }, (_, index) => {
    const candidate = storedSlides[index];
    const source = candidate && typeof candidate === "object" && !Array.isArray(candidate)
      ? candidate as Record<string, unknown>
      : undefined;
    const defaults = DEFAULT_HERO_CAMPAIGNS[index] ?? {
      name: String(index + 1).padStart(2, "0") + " · New Campaign",
      enabled: false,
      show_eyebrow: true, show_headline: true, show_subheading: true,
      show_primary_cta: true, show_secondary_cta: true, show_media_note: false,
      letter_spacing_eyebrow: 0, letter_spacing_headline: 0, letter_spacing_subheading: 0,
      letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0, text_highlights: "",
      hero_overlay_color: "#000000", hero_overlay_opacity: 16,
      eyebrow: "THE NAFFEEZ EDIT",
      headline: "A new edit.\nYour own direction.",
      subheading: "Add a short campaign description for this collection.",
      primary_cta_label: "Explore the collection", primary_cta_href: "/shop",
      secondary_cta_label: "Discover Naffeez", secondary_cta_href: "/about",
      hero_video_url: "", hero_image_url: "", hero_poster_url: "",
      hero_media_alt: "Naffeez campaign image",
      hero_media_note: String(index + 1).padStart(2, "0") + " / NEW CAMPAIGN"
    };
    const read = (key: keyof HeroCampaignDraft, fallback: string) =>
      typeof source?.[key] === "string" ? source[key] as string : fallback;
    const readFlag = (key: keyof HeroCampaignDraft, fallback: boolean) =>
      typeof source?.[key] === "boolean" ? source[key] as boolean : fallback;
    const readNumber = (key: keyof HeroCampaignDraft, fallback: number) =>
      typeof source?.[key] === "number" && Number.isFinite(source[key]) ? source[key] as number : fallback;

    let headline = read("headline", defaults.headline).replace(/\\n/g, "\n");
    if (index === 0 && headline === "Modern layers.Timeless style.") headline = "Modern layers.\nTimeless style.";
    const hasMedia = Boolean(read("hero_video_url", defaults.hero_video_url) || read("hero_image_url", defaults.hero_image_url) || read("hero_poster_url", defaults.hero_poster_url));
    const id = typeof source?.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(source.id)
      ? source.id
      : "campaign-" + (index + 1);

    return {
      id,
      name: read("name", defaults.name),
      enabled: readFlag("enabled", index === 0 && hasMedia),
      show_eyebrow: readFlag("show_eyebrow", defaults.show_eyebrow),
      show_headline: readFlag("show_headline", defaults.show_headline),
      show_subheading: readFlag("show_subheading", defaults.show_subheading),
      show_primary_cta: readFlag("show_primary_cta", defaults.show_primary_cta),
      show_secondary_cta: readFlag("show_secondary_cta", defaults.show_secondary_cta),
      show_media_note: readFlag("show_media_note", defaults.show_media_note),
      letter_spacing_eyebrow: readNumber("letter_spacing_eyebrow", defaults.letter_spacing_eyebrow),
      letter_spacing_headline: readNumber("letter_spacing_headline", defaults.letter_spacing_headline),
      letter_spacing_subheading: readNumber("letter_spacing_subheading", defaults.letter_spacing_subheading),
      letter_spacing_primary_cta: readNumber("letter_spacing_primary_cta", defaults.letter_spacing_primary_cta),
      letter_spacing_secondary_cta: readNumber("letter_spacing_secondary_cta", defaults.letter_spacing_secondary_cta),
      letter_spacing_media_note: readNumber("letter_spacing_media_note", defaults.letter_spacing_media_note),
      text_highlights: read("text_highlights", defaults.text_highlights),
      hero_overlay_color: read("hero_overlay_color", defaults.hero_overlay_color),
      hero_overlay_opacity: readNumber("hero_overlay_opacity", defaults.hero_overlay_opacity),
      eyebrow: read("eyebrow", defaults.eyebrow),
      headline,
      subheading: read("subheading", defaults.subheading),
      primary_cta_label: read("primary_cta_label", defaults.primary_cta_label),
      primary_cta_href: read("primary_cta_href", defaults.primary_cta_href),
      secondary_cta_label: read("secondary_cta_label", defaults.secondary_cta_label),
      secondary_cta_href: read("secondary_cta_href", defaults.secondary_cta_href),
      hero_video_url: read("hero_video_url", defaults.hero_video_url),
      hero_image_url: read("hero_image_url", defaults.hero_image_url),
      hero_poster_url: read("hero_poster_url", defaults.hero_poster_url),
      hero_media_alt: read("hero_media_alt", defaults.hero_media_alt),
      hero_media_note: read("hero_media_note", defaults.hero_media_note)
    };
  });
}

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

function TextArea({ label, name, defaultValue = "", rows = 3, maxLength = 5000, help }: {
  label: string; name: string; defaultValue?: string; rows?: number; maxLength?: number; help?: string;
}) {
  return <label className="admin-field admin-field--wide">
    <span>{label}</span>
    <textarea name={name} defaultValue={defaultValue} rows={rows} maxLength={maxLength} />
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
    .in("key", ["announcement", "homepage_campaign", "social_links", "homepage_sections", "category_size_guides", "homepage_experience"])
    .eq("deployment_environment", environment);
  const content = Object.fromEntries(((rows || []) as StorefrontRow[]).map((row) => [row.key, row]));
  const announcement = content.announcement?.value_json;
  const campaign = content.homepage_campaign?.value_json;
  const heroCampaigns = getCampaignDrafts(campaign);
  const sections = content.homepage_sections?.value_json;
  const sizeGuideSetting = content.category_size_guides?.value_json;
  const sizeGuides = value(sizeGuideSetting, "guides", {}) as Record<string, Record<string, unknown>>;
  const experience = content.homepage_experience?.value_json;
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
    {params.error && <p className="auth-message auth-message--error" role="alert">{params.error === "campaign-media" ? "Every enabled campaign needs a hero image or video URL." : params.error === "size-guide" ? "Each enabled category size guide needs a title and a chart with headings and at least one size row." : params.error === "campaign-poster" ? "Every video campaign needs a poster image or a hero image fallback." : params.error === "campaign-video-url" ? "Hero video URL must be a direct MP4 or WebM file URL. Pexels/Pixabay webpage links will not play; download the video file and host the MP4 first." : "Some settings could not be saved. Check the fields and try again (" + params.error + ")."}</p>}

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


    <section className="admin-settings-panel admin-campaign-manager">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">HOMEPAGE CAMPAIGNS</p><h2>Expandable hero campaign manager</h2>
          <p>Manage up to twelve campaigns. Add slides, enable or disable them, and control every text element and button independently.</p></div>
        <span className={"admin-status-pill " + (content.homepage_campaign?.is_published ? "is-published" : "")}>{content.homepage_campaign?.is_published ? "Published" : "Draft"}</span>
      </div>
      <form action={saveHomepageCampaign} className="admin-campaign-form">
        <AdminHeroCampaignManager initialSlides={heroCampaigns} />
        <div className="admin-settings-panel admin-campaign-publish">
          <label className="admin-checkbox"><input type="checkbox" name="published" defaultChecked={content.homepage_campaign?.is_published ?? true} /> Publish the enabled campaign slides</label>
          <p className="form-note">Only enabled campaigns with valid media appear. Videos advance when they finish; image-only slides display for 9 seconds.</p>
          <button className="button button--primary" type="submit">Save homepage campaigns</button>
        </div>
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


    <section className="admin-settings-panel admin-homepage-experience">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">HOMEPAGE STORY & EDITORIAL</p><h2>Community, offers and featured edits</h2>
          <p>Manage the homepage sections after Selected Pieces. These fields are isolated between Staging and Production.</p></div>
        <span className={"admin-status-pill " + (content.homepage_experience?.is_published ? "is-published" : "")}>{content.homepage_experience?.is_published ? "Published" : "Draft"}</span>
      </div>
      <form action={saveHomepageExperience} className="admin-campaign-form">
        <section className="admin-settings-panel">
          <label className="admin-checkbox"><input type="checkbox" name="community_enabled" defaultChecked={value(experience, "community_enabled", true) as boolean} /> Show About / Community video section</label>
          <h3>About Naffeez video and narration</h3>
          <TextField label="Eyebrow" name="community_eyebrow" defaultValue={String(value(experience, "community_eyebrow", "MORE THAN FASHION"))} />
          <TextField label="Heading" name="community_title" defaultValue={String(value(experience, "community_title", "A wardrobe. A community. A point of view."))} />
          <TextArea label="Short paragraph" name="community_body" rows={3} maxLength={900} defaultValue={String(value(experience, "community_body", "Naffeez brings together considered everyday menswear, personal style and the people who make every story their own."))} />
          <TextField label="Direct video URL (MP4/WebM with voice narration)" name="community_video_url" type="url" defaultValue={String(value(experience, "community_video_url", ""))} help="Use a direct MP4/WebM file. Add your voice-over to the video file itself. The visitor presses Play so the browser can play audio." />
          <TextField label="Video poster image URL" name="community_poster_url" type="url" defaultValue={String(value(experience, "community_poster_url", ""))} />
          <div className="admin-form-grid">
            <TextField label="Button label" name="community_cta_label" defaultValue={String(value(experience, "community_cta_label", "Discover our story"))} />
            <TextField label="Internal link" name="community_cta_href" defaultValue={String(value(experience, "community_cta_href", "/about"))} />
          </div>
        </section>

        <section className="admin-settings-panel">
          <label className="admin-checkbox"><input type="checkbox" name="offers_enabled" defaultChecked={value(experience, "offers_enabled", true) as boolean} /> Show voucher and gift offer cards</label>
          <h3>Voucher / next-purchase concept</h3>
          <TextField label="Voucher heading" name="voucher_title" defaultValue={String(value(experience, "voucher_title", "A little something for your next edit"))} />
          <TextArea label="Voucher description" name="voucher_description" rows={2} defaultValue={String(value(experience, "voucher_description", "A preview of the kind of thank-you offer Naffeez may share with returning customers."))} />
          <TextField label="Voucher code concept" name="voucher_code" defaultValue={String(value(experience, "voucher_code", "NAFFEEZ10"))} help="Display-only concept until coupon validation and redemption are implemented in checkout." />
          <div className="admin-form-grid">
            <TextField label="Button label" name="voucher_cta_label" defaultValue={String(value(experience, "voucher_cta_label", "Explore the collection"))} />
            <TextField label="Internal link" name="voucher_cta_href" defaultValue={String(value(experience, "voucher_cta_href", "/shop"))} />
          </div>
          <h3>Gift / extra-perk concept</h3>
          <TextField label="Gift heading" name="gift_title" defaultValue={String(value(experience, "gift_title", "A thoughtful extra"))} />
          <TextArea label="Gift description" name="gift_description" rows={2} defaultValue={String(value(experience, "gift_description", "Preview a complimentary-delivery or gift-with-purchase message. Confirm the actual benefit before publishing."))} />
          <div className="admin-form-grid">
            <TextField label="Button label" name="gift_cta_label" defaultValue={String(value(experience, "gift_cta_label", "See what is new"))} />
            <TextField label="Internal link" name="gift_cta_href" defaultValue={String(value(experience, "gift_cta_href", "/shop"))} />
          </div>
          <p className="form-note">Important: these cards are editorial offer previews. They do not apply a discount, add a gift or change delivery charges at checkout.</p>
        </section>

        <section className="admin-settings-panel">
          <label className="admin-checkbox"><input type="checkbox" name="spotlight_enabled" defaultChecked={value(experience, "spotlight_enabled", true) as boolean} /> Show three image-only product spotlights before Product Studio</label>
          <TextField label="Eyebrow" name="spotlight_eyebrow" defaultValue={String(value(experience, "spotlight_eyebrow", "THE NAFFEEZ EDIT"))} />
          <TextField label="Section heading" name="spotlight_title" defaultValue={String(value(experience, "spotlight_title", "A closer look"))} />
          <TextArea label="Up to three product slugs (one per line)" name="featured_product_slugs" rows={3} defaultValue={Array.isArray(value(experience, "featured_product_slugs", [])) ? (value(experience, "featured_product_slugs", []) as string[]).join("\n") : ""} help="Example: sample-essential-cotton-tee. These tiles show image and product name only; no prices." />
        </section>

        <section className="admin-settings-panel">
          <label className="admin-checkbox"><input type="checkbox" name="editorial_enabled" defaultChecked={value(experience, "editorial_enabled", true) as boolean} /> Show the four-column image / text editorial strip after Product Studio</label>
          <h3>Left image and text</h3>
          <TextField label="Product slug used for image" name="editorial_left_product_slug" defaultValue={String(value(experience, "editorial_left_product_slug", "sample-core-pullover-hoodie"))} />
          <TextField label="Heading" name="editorial_left_title" defaultValue={String(value(experience, "editorial_left_title", "Made for the everyday"))} />
          <TextArea label="Short text" name="editorial_left_body" rows={2} defaultValue={String(value(experience, "editorial_left_body", "Versatile pieces, considered details and a comfortable fit for the rhythm of daily life."))} />
          <TextField label="Link label" name="editorial_left_cta_label" defaultValue={String(value(experience, "editorial_left_cta_label", "Explore the edit"))} />
          <h3>Right image and text</h3>
          <TextField label="Product slug used for image" name="editorial_right_product_slug" defaultValue={String(value(experience, "editorial_right_product_slug", "sample-oxford-button-shirt"))} />
          <TextField label="Heading" name="editorial_right_title" defaultValue={String(value(experience, "editorial_right_title", "Details worth noticing"))} />
          <TextArea label="Short text" name="editorial_right_body" rows={2} defaultValue={String(value(experience, "editorial_right_body", "Explore fabric, finish and the small design choices that make a piece your own."))} />
          <TextField label="Link label" name="editorial_right_cta_label" defaultValue={String(value(experience, "editorial_right_cta_label", "View the product"))} />
        </section>
        <label className="admin-checkbox"><input type="checkbox" name="published" defaultChecked={content.homepage_experience?.is_published ?? true} /> Publish homepage story, offer concepts and editorial blocks</label>
        <p className="form-note">Saving this form updates only the environment shown at the top of this page.</p>
        <button className="button button--primary" type="submit">Save homepage experience</button>
      </form>
    </section>

    <section className="admin-settings-panel admin-size-guide-manager">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">PRODUCT CATALOGUE</p><h2>Category size guides</h2>
          <p>Save one chart per category. Every product assigned to that category will use the same guide, regardless of the selected colour.</p></div>
        <span className="admin-status-pill">Category-wide</span>
      </div>
      <form action={saveCategorySizeGuides} className="admin-campaign-form">
        {LAUNCH_CATEGORIES.map((category) => {
          const guide = sizeGuides[category.slug] || {};
          return <section className="admin-settings-panel admin-size-guide-card" key={category.slug}>
            <div className="admin-panel-heading">
              <div><p className="eyebrow">{category.group.toUpperCase()}</p><h3>{category.label}</h3>
                <p>One chart is shared by all products in this category.</p></div>
              <label className="admin-checkbox"><input type="checkbox" name={"guide_" + category.slug + "_enabled"} defaultChecked={guide.enabled === true} /> Enable size guide</label>
            </div>
            <div className="admin-form-grid">
              <TextField label="Customer-facing chart title" name={"guide_" + category.slug + "_title"} defaultValue={String(guide.title ?? (category.label + " Size Guide"))} />
              <label className="admin-checkbox"><input type="checkbox" name={"guide_" + category.slug + "_sample"} defaultChecked={guide.is_sample === true} /> Mark measurements as Staging sample data</label>
              <TextArea label="Size chart (first line = column headings; use | between cells)" name={"guide_" + category.slug + "_chart"} rows={6} maxLength={6000} defaultValue={String(guide.chart ?? "")} help="Example: Size | Chest (in) | Body length (in), followed by one row per size." />
              <TextArea label="Customer note" name={"guide_" + category.slug + "_note"} rows={2} maxLength={500} defaultValue={String(guide.note ?? "")} />
              <TextField label="Measurement diagram image URL (optional)" name={"guide_" + category.slug + "_diagram_url"} type="url" defaultValue={String(guide.diagram_url ?? "")} help="Optional image showing garment measurement points. Leave empty to use the built-in reference illustration." />
              <TextArea label="Measurement instructions (one line per point)" name={"guide_" + category.slug + "_measurement_guide"} rows={3} maxLength={2000} defaultValue={String(guide.measurement_guide ?? "")} help="Example: Chest — measure straight across from underarm to underarm." />
            </div>
          </section>;
        })}
        <p className="form-note">Size charts are saved separately for the current environment. Staging values do not affect Production.</p>
        <button className="button button--primary" type="submit">Save category size guides</button>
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
