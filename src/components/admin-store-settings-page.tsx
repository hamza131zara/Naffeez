import "server-only";

import { requireAdminPermission } from "@/lib/supabase/permissions";
import { AdminHeroCampaignManager, type HeroCampaignDraft } from "@/components/admin-hero-campaign-manager";
import { AdminHomepageExperienceManager } from "@/components/admin-homepage-experience-manager";
import { AdminSizeChartTable } from "@/components/admin-size-chart-table";
import { AdminSizeChartLibrary } from "@/components/admin-size-chart-library";
import { AdminStoreNavigationManager } from "@/components/admin-store-navigation-manager";
import { normalizeStoreNavigation } from "@/lib/storefront/navigation";
import { getPublishedProducts } from "@/lib/catalog/queries";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  saveAnnouncement,
  saveHomepageCampaign,
  savePrivateDeliveryPolicies,
  savePrivatePaymentInstructions,
  savePrivateStoreProfile,
  saveCategorySizeGuides,
  saveHomepageExperience
} from "@/app/admin/(protected)/store-settings/actions";

type StorefrontRow = { key: string; value_json: Record<string, unknown>; is_published: boolean };
type PrivateSetting = { setting_key: string; value_json: Record<string, unknown>; updated_at: string };

export type StoreSettingsSearchParams = {
  updated?: string;
  error?: string;
  mediaReason?: string;
  campaign?: string;
  "products-cleaned"?: string;
  "categories-cleaned"?: string;
};

type StoreSettingsSection =
  | "homepage"
  | "homepage-sections"
  | "navigation"
  | "size-guides"
  | "identity"
  | "delivery"
  | "payments";

const PAGE_META: Record<StoreSettingsSection, { eyebrow: string; title: string; description: string }> = {
  homepage: {
    eyebrow: "WEBSITE CONTROL CENTER",
    title: "Homepage Settings",
    description: "Manage the announcement bar and hero campaigns. All homepage section switches and content settings are managed in the Homepage Section Editor."
  },
  "homepage-sections": {
    eyebrow: "HOMEPAGE CONTROL CENTER",
    title: "Homepage section editor",
    description: "Manage every homepage section, including New Arrivals, the voucher banner, About Naffeez video and narration, content, images, product placements, visibility and styling."
  },
  navigation: {
    eyebrow: "STOREFRONT NAVBAR",
    title: "Store Navigation",
    description: "Control the customer-facing menu labels, page destinations, visibility and order for desktop and mobile."
  },
  "size-guides": {
    eyebrow: "PRODUCT CATALOGUE",
    title: "Category Size Guides",
    description: "Manage category-wide measurement charts and the reusable chart library."
  },
  identity: {
    eyebrow: "PRIVATE BUSINESS DETAILS",
    title: "Store Identity & Contact",
    description: "Manage private store contact information and verified business details."
  },
  delivery: {
    eyebrow: "PRIVATE OPERATIONS",
    title: "Delivery & Policies",
    description: "Manage delivery coverage, charges, estimates, cancellation, shipping, returns and COD rules."
  },
  payments: {
    eyebrow: "PRIVATE PAYMENT INSTRUCTIONS",
    title: "COD, Bank & Easypaisa",
    description: "Manage private payment instructions and available payment methods."
  }
};

const DEFAULT_HERO_CAMPAIGNS: Omit<HeroCampaignDraft, "id">[] = [
  {
    name: "01 · The Seasonal Edit", enabled: true,
    show_eyebrow: true, show_headline: true, show_subheading: true,
    show_primary_cta: true, show_secondary_cta: true, show_media_note: true,
    letter_spacing_eyebrow: 0, letter_spacing_headline: 0, letter_spacing_subheading: 0,
    letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0,
    font_size_eyebrow: 10, font_size_headline: 64, font_size_subheading: 16, font_size_cta: 12,
    text_highlights: "",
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
    letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0,
    font_size_eyebrow: 10, font_size_headline: 64, font_size_subheading: 16, font_size_cta: 12,
    text_highlights: "",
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
    letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0,
    font_size_eyebrow: 10, font_size_headline: 64, font_size_subheading: 16, font_size_cta: 12,
    text_highlights: "",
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
      letter_spacing_primary_cta: 0, letter_spacing_secondary_cta: 0, letter_spacing_media_note: 0,
    font_size_eyebrow: 10, font_size_headline: 64, font_size_subheading: 16, font_size_cta: 12,
    text_highlights: "",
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
    const hasMedia = Boolean(read("hero_video_url", defaults.hero_video_url) || read("hero_image_url", defaults.hero_image_url));
    const id = typeof source?.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(source.id)
      ? source.id
      : "campaign-" + (index + 1);

    return {
      id,
      name: read("name", defaults.name),
      // Do not present empty saved slides as enabled; they cannot be published until media is supplied.
      enabled: hasMedia && readFlag("enabled", index === 0 && hasMedia),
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
      font_size_eyebrow: readNumber("font_size_eyebrow", defaults.font_size_eyebrow),
      font_size_headline: readNumber("font_size_headline", defaults.font_size_headline),
      font_size_subheading: readNumber("font_size_subheading", defaults.font_size_subheading),
      font_size_cta: readNumber("font_size_cta", defaults.font_size_cta),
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

function sizeGuideGroupName(categoryName: string): string {
  const name = categoryName.toLowerCase();
  if (/(trouser|pant|short|bottom|jean|legging)/.test(name)) return "BOTTOMS";
  if (/(shirt|hoodie|sweat|tee|top|jacket|coat|polo)/.test(name)) return "TOPS";
  return "CUSTOM CATEGORY";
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

export async function AdminStoreSettingsPage({
  section = "homepage",
  searchParams
}: {
  section?: StoreSettingsSection;
  searchParams?: Promise<StoreSettingsSearchParams>;
}) {
  const { user, role } = await requireAdminPermission("storefront.manage");
  const params = (await searchParams) ?? {};
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: rows } = await admin.from("storefront_content")
    .select("key,value_json,is_published")
    .in("key", ["announcement", "homepage_campaign", "social_links", "homepage_sections", "category_size_guides", "homepage_experience", "store_navigation"])
    .eq("deployment_environment", environment);
  const content = Object.fromEntries(((rows || []) as StorefrontRow[]).map((row) => [row.key, row]));
  const announcement = content.announcement?.value_json;
  const campaign = content.homepage_campaign?.value_json;
  const heroCampaigns = getCampaignDrafts(campaign);
  const sections = content.homepage_sections?.value_json;
  const sizeGuideSetting = content.category_size_guides?.value_json;
  const sizeGuides = value(sizeGuideSetting, "guides", {}) as Record<string, Record<string, unknown>>;
  const experience = content.homepage_experience?.value_json;
  const navigationItems = normalizeStoreNavigation(content.store_navigation?.value_json);
  const [{ products: homepageProducts }, { data: allSizeGuideCategories }] = await Promise.all([
    getPublishedProducts({ limit: 100 }),
    admin.from("categories").select("id,name,slug,parent_id,is_active,sort_order").eq("deployment_environment", environment).order("sort_order", { ascending: true })
  ]);
  const sizeGuideCategories = (allSizeGuideCategories || []).filter((item) => item.parent_id && item.is_active);
  const categoryGuideSlugs = new Set(sizeGuideCategories.map((item) => item.slug));
  const customSizeGuides = Object.entries(sizeGuides).flatMap(([slug, rawGuide]) => {
    if (!rawGuide || rawGuide.custom !== true) return [];
    const guide = rawGuide as Record<string, unknown>;
    if (categoryGuideSlugs.has(slug)) return [];
    const categorySlug = typeof guide.category_slug === "string" ? guide.category_slug : "";
    const category = sizeGuideCategories.find((item) => item.slug === categorySlug);
    const parent = category ? (allSizeGuideCategories || []).find((item) => item.id === category.parent_id) : null;
    const parentSlug = parent?.slug === "bottoms" ? "bottoms" : "tops";
    return [{
      slug,
      title: String(guide.title || slug),
      group: String(guide.group || parentSlug),
      categorySlug,
      categoryName: String(guide.category_name || category?.name || ""),
      enabled: guide.enabled === true,
      chart: String(guide.chart || ""),
      note: String(guide.note || ""),
      diagramUrl: String(guide.diagram_url || ""),
      measurementGuide: String(guide.measurement_guide || ""),
      isSample: guide.is_sample === true
    }];
  });
  const isSuperAdmin = role === "super_admin";
  const pageMeta = PAGE_META[section];
  const settingsErrorMessage = () => {
    switch (params.error) {
      case "announcement": return "Enter at least three characters for the announcement text.";
      case "announcement-save": return "The announcement could not be saved. Check the fields and retry.";
      case "campaign": return "Check the campaign names and settings. Keep at least one slide configured.";
      case "campaign-upload-size": return "Device uploads for all hero campaigns must total 45 MiB or less per save. Save a smaller batch or use public HTTPS media links for additional assets.";
      case "campaign-save": return "The campaign changes could not be saved. Please retry.";
      case "campaign-none-enabled": return "Enable at least one campaign before publishing the homepage carousel.";
      case "campaign-media": return "Campaign " + (params.campaign || "") + " is enabled but has no hero image or video. Add media or disable that campaign.";
      case "campaign-poster": return "Campaign " + (params.campaign || "") + " has a video but no poster image. Add a poster or a hero image fallback.";
      case "campaign-video-url": return "Use an HTTPS MP4/WebM file URL, an individual Google Drive file shared as Anyone with the link, or a Pexels/Pixabay video page that exposes a downloadable video file.";
      case "campaign-media-import": return "Campaign media could not be imported. " + (params.mediaReason || "Check Drive sharing, file format and size.");
      case "homepage-experience": return "The homepage layout data is invalid. Check the section settings and try again.";
      case "homepage-save": return "The homepage content and layout could not be saved. Please retry.";
      case "homepage-media-import": return "Homepage media could not be imported. " + (params.mediaReason || "Check the direct-download URL, sharing permissions, media format and size.");
      case "homepage-products-query": return "The product catalogue could not be checked, so the homepage was not changed. Refresh the editor and try again.";
      case "homepage-categories-query": return "The active categories could not be checked, so the homepage was not changed. Refresh the editor and try again.";
      case "size-guide": return "Each enabled category size guide needs a title and a chart with headings and at least one size row.";
      case "size-guide-save": return "Category size guides could not be saved. Please retry.";
      case "size-guide-media": return "A category measurement diagram could not be imported. " + (params.mediaReason || "Use a directly downloadable image URL or upload the image from your device.");
      case "navigation": return "Check that at least one navigation link is visible and that every label and internal page path is valid.";
      case "custom-size-guide": return "A reusable chart needs a unique slug, a title, and a complete measurement table with at least one size row.";
      case "custom-size-guide-slug": return "The generated chart ID conflicts with a category. Rename the chart and try again.";
      case "custom-size-guide-category": return "Choose an active subcategory under TOPS or BOTTOMS.";
      case "custom-size-guide-in-use": return "This chart is assigned to one or more products. Assign those products to another chart before removing it.";
      case "custom-size-guide-missing": return "That saved chart could not be found. Refresh the library and try again.";
      case "profile": return "Check the store contact and invoice fields.";
      case "policies": return "Check the delivery and policy fields.";
      case "payments": return "Check the COD, bank and Easypaisa fields.";
      case "private": return "The private business settings could not be saved. Please retry.";
      default: return params.error ? "Some settings could not be saved. Check the fields and try again (" + params.error + ")." : "";
    }
  };
  const settingsError = settingsErrorMessage();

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
      <div><p className="eyebrow">{pageMeta.eyebrow}</p><h1>{pageMeta.title}</h1>
        <p>{pageMeta.description}</p><p className="admin-settings-environment">Editing {environment === "staging" ? "Staging" : "Production"} content. Staging changes are stored separately from Production.</p></div>
      <span className="admin-role-pill">{isSuperAdmin ? "Owner controls" : "Content controls"}</span>
    </header>

    {section === "navigation" && (
    <section className="admin-settings-panel" id="store-navigation">
      <div className="admin-panel-heading"><div><p className="eyebrow">STOREFRONT NAVBAR</p><h2>Customise the customer navigation</h2>
        <p>Control the visible link names, page destinations, order and visibility for desktop and mobile.</p></div></div>
      <AdminStoreNavigationManager initialItems={navigationItems} />
      {params.error === "navigation" && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
    </section>
    )}

    {section === "homepage" && (
      <>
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
        {params.updated === "announcement" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Announcement settings saved.</p>}
        {["announcement","announcement-save"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
      </form>
    </section>


    <section className="admin-settings-panel admin-campaign-manager">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">HOMEPAGE CAMPAIGNS</p><h2>Expandable hero campaign manager</h2>
          <p>Manage up to twelve campaigns. Add slides, enable or disable them, and control every text element and button independently.</p></div>
        <span className={"admin-status-pill " + (content.homepage_campaign?.is_published ? "is-published" : "")}>{content.homepage_campaign?.is_published ? "Published" : "Draft"}</span>
      </div>
      <form action={saveHomepageCampaign} className="admin-campaign-form" encType="multipart/form-data">
        <AdminHeroCampaignManager initialSlides={heroCampaigns} draftKey={"naffeez:hero-campaign-draft:" + environment} clearDraft={params.updated === "campaign"} />
        <div className="admin-settings-panel admin-campaign-publish">
          <label className="admin-checkbox"><input type="checkbox" name="published" defaultChecked={content.homepage_campaign?.is_published ?? true} /> Publish the enabled campaign slides</label>
          <p className="form-note">Each campaign is retained when you save. Only slides with “Include this campaign in the homepage carousel” checked and valid media appear live. You may disable one, several or all campaigns; when all are disabled, the homepage uses the default hero fallback. Uncheck “Publish the enabled campaign slides” to save the entire campaign collection as an unpublished draft. Empty slides remain disabled until you add media. Videos advance when they finish; image-only slides display for 9 seconds.</p>
          <button className="button button--primary" type="submit">Save homepage campaigns</button>
          {params.updated === "campaign" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Homepage campaigns saved. Enabled slides with valid media are now applied to this environment.</p>}
          {["campaign","campaign-save","campaign-none-enabled","campaign-media","campaign-poster","campaign-video-url","campaign-media-import"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
        </div>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">HOMEPAGE LAYOUT</p>
          <h2>Section visibility and content</h2>
          <p>All homepage section switches, text, media, product placements, colors and spacing are managed in one place to avoid conflicting settings.</p>
        </div>
      </div>
      <a className="button button--secondary" href="/admin/store-settings/homepage-sections">
        Open Homepage Section Editor ↗
      </a>
    </section>
      </>
    )}

    {section === "homepage-sections" && (
    <section className="admin-settings-panel admin-homepage-experience">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">HOMEPAGE CONTROL CENTER</p><h2>Homepage section editor</h2>
          <p>Manage every homepage section from here, including New Arrivals, the voucher banner, About Naffeez video and narration, hero-adjacent content, images, product placements, visibility, typography, colours and spacing.</p></div>
        <span className={"admin-status-pill " + (content.homepage_experience?.is_published ? "is-published" : "")}>{content.homepage_experience?.is_published ? "Published" : "Draft"}</span>
      </div>
      <form action={saveHomepageExperience} className="admin-campaign-form" encType="multipart/form-data">
        <AdminHomepageExperienceManager
          initialExperience={experience}
          initialSections={sections}
          products={homepageProducts.map((product) => ({ slug: product.slug, title: product.title }))}
          categories={(allSizeGuideCategories || []).filter((category) => category.is_active).map((category) => ({
            id: category.id,
            name: category.name,
            slug: category.slug,
            parentId: category.parent_id,
            parentName: (allSizeGuideCategories || []).find((item) => item.id === category.parent_id)?.name ?? null
          }))}
          draftKey={"naffeez:homepage-experience-draft:" + environment}
          clearDraft={params.updated === "homepage-experience"}
        />
        <section className="admin-settings-panel admin-campaign-publish">
          <label className="admin-checkbox"><input type="checkbox" name="published" defaultChecked={content.homepage_experience?.is_published ?? true} /> Publish homepage content</label>
          <p className="form-note">The saved section settings apply only to the Staging or Production environment shown at the top of this page. Uncheck the background option on any block to remove its custom color.</p>
          <button className="button button--primary" type="submit">Save homepage content and layout</button>
          {params.updated === "homepage-experience" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Homepage content and section layout saved.</p>}
          {params["products-cleaned"] && <p className="auth-message auth-message--success admin-action-feedback" role="status">Old product selections that are no longer publishable were cleared. Valid product selections were kept.</p>}
          {params["categories-cleaned"] && <p className="auth-message auth-message--success admin-action-feedback" role="status">Inactive category selections were removed. All other selected categories and their order were kept.</p>}
          {["homepage-experience","homepage-save","homepage-media-import","homepage-products-query","homepage-categories-query"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
        </section>
      </form>
    </section>
    )}

    {section === "size-guides" && (
    <>
    <details className="admin-settings-panel admin-size-guide-manager" id="category-size-guides">
      <summary className="admin-size-guide-manager__summary">
        <span><strong>Subcategory default charts</strong><small>Optional fallback charts used when a product does not have a specific chart assigned.</small></span>
        <span className="admin-status-pill">Advanced settings</span>
      </summary>
      <div className="admin-size-guide-manager__body">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">PRODUCT CATALOGUE</p><h2>Category size guides</h2>
          <p>Save one chart per category. Every product assigned to that category will use the same guide, regardless of the selected colour.</p></div>
        <span className="admin-status-pill">Category-wide</span>
      </div>
      <form action={saveCategorySizeGuides} className="admin-campaign-form" encType="multipart/form-data">
        {(sizeGuideCategories || []).map((category) => {
          const guide = sizeGuides[category.slug] || {};
          const groupLabel = sizeGuideGroupName(category.name);
          return <section className="admin-settings-panel admin-size-guide-card" key={category.slug}>
            <div className="admin-panel-heading">
              <div><p className="eyebrow">{groupLabel}</p><h3>{category.name}</h3>
                <p>One custom chart is shared by every product assigned to this category.</p></div>
              <label className="admin-checkbox"><input type="checkbox" name={"guide_" + category.slug + "_enabled"} defaultChecked={guide.enabled === true} /> Enable size guide</label>
            </div>
            <div className="admin-form-grid">
              <TextField label="Customer-facing chart title" name={"guide_" + category.slug + "_title"} defaultValue={String(guide.title ?? (category.name + " Size Guide"))} />
              {environment === "staging" && <label className="admin-checkbox"><input type="checkbox" name={"guide_" + category.slug + "_sample"} defaultChecked={guide.is_sample === true} /> Mark measurements as Staging sample data</label>}
              <div className="admin-field admin-field--wide">
                <AdminSizeChartTable
                  name={"guide_" + category.slug + "_chart"}
                  defaultValue={String(guide.chart ?? "")}
                  categoryName={category.name}
                  groupLabel={groupLabel}
                />
              </div>
              <TextArea label="Customer note" name={"guide_" + category.slug + "_note"} rows={2} maxLength={500} defaultValue={String(guide.note ?? "")} />
              <TextField label="Measurement diagram image URL (optional)" name={"guide_" + category.slug + "_diagram_url"} type="url" defaultValue={String(guide.diagram_url ?? "")} help="Use a direct, publicly downloadable image URL or an individual Google Drive file shared as Anyone with the link · Viewer." />
              <label className="admin-field"><span>Or upload measurement diagram from your device</span><input name={"guide_" + category.slug + "_diagram_file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG/PNG/WebP/AVIF · up to 8 MiB. Use the URL field or upload a file, not both.</small></label>
              <TextArea label="Measurement instructions (one line per point)" name={"guide_" + category.slug + "_measurement_guide"} rows={3} maxLength={2000} defaultValue={String(guide.measurement_guide ?? "")} help="Enter one customer-friendly measurement instruction per line." />
            </div>
          </section>;
        })}
        <p className="form-note">Size charts are saved separately for the current environment. Staging values do not affect Production.</p>
        <button className="button button--primary" type="submit">Save category size guides</button>
        {params.updated === "size-guides" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Category size guides saved for this environment.</p>}
        {["size-guide","size-guide-save","size-guide-media","custom-size-guide","custom-size-guide-slug","custom-size-guide-category","custom-size-guide-in-use","custom-size-guide-missing"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
      </form>
      </div>
    </details>

      <AdminSizeChartLibrary
        charts={customSizeGuides}
        categories={sizeGuideCategories.flatMap((category) => {
          const parent = (allSizeGuideCategories || []).find((item) => item.id === category.parent_id);
          if (parent?.slug !== "tops" && parent?.slug !== "bottoms") return [];
          return [{
            slug: category.slug,
            name: category.name,
            parentSlug: parent.slug,
            groupLabel: parent.slug === "bottoms" ? "BOTTOMS" as const : "TOPS" as const
          }];
        })}
        allowSampleMeasurements={environment === "staging"}
      />
    </>
    )}

    {section === "identity" && (isSuperAdmin ? <section className="admin-settings-panel" id="store-identity-contact">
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
          <div className="admin-field admin-field--wide"><p className="eyebrow">INVOICE SELLER DETAILS</p><small>Enter only owner-confirmed legal information. These values are copied into new invoice snapshots and do not rewrite invoices that already exist.</small></div>
          <TextField label="Legal business name" name="legal_business_name" defaultValue={String(value(profile, "legal_business_name", ""))} help="Leave blank until confirmed by the owner." />
          <TextField label="Business registration number (optional)" name="business_registration_number" defaultValue={String(value(profile, "business_registration_number", ""))} />
          <TextField label="Tax registration number (optional)" name="tax_registration_number" defaultValue={String(value(profile, "tax_registration_number", ""))} />
          <TextField label="Invoice number prefix" name="invoice_prefix" defaultValue={String(value(profile, "invoice_prefix", environment === "staging" ? "NAF-STG" : "NAF"))} help="Affects future invoices only. Staging sequence is separately prefixed NAF-STG by default." />
          <button className="button button--primary" type="submit">Save store identity</button>
          {params.updated === "private-profile" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Store identity and contact details saved.</p>}
          {["profile","private"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
        </form>
      </section> : <section className="admin-settings-panel"><p className="eyebrow">OWNER-ONLY SETTINGS</p><h2>Store Identity & Contact</h2><p>Your current role does not have permission to view this private store setting. Contact the Super Admin if access is required.</p></section>)}

    {section === "delivery" && (isSuperAdmin ? <section className="admin-settings-panel" id="delivery-policies">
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
          {params.updated === "policies" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Delivery and policy settings saved.</p>}
          {["policies","private"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
        </form>
      </section> : <section className="admin-settings-panel"><p className="eyebrow">OWNER-ONLY SETTINGS</p><h2>Delivery & Policies</h2><p>Your current role does not have permission to view this private store setting. Contact the Super Admin if access is required.</p></section>)}

    {section === "payments" && (isSuperAdmin ? <section className="admin-settings-panel" id="payment-instructions">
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
          {params.updated === "payments" && <p className="auth-message auth-message--success admin-action-feedback" role="status">Payment instructions saved.</p>}
          {["payments","private"].includes(params.error || "") && <p className="auth-message auth-message--error admin-action-feedback" role="alert">{settingsError}</p>}
        </form>
      </section> : <section className="admin-settings-panel"><p className="eyebrow">OWNER-ONLY SETTINGS</p><h2>COD, Bank & Easypaisa</h2><p>Your current role does not have permission to view this private store setting. Contact the Super Admin if access is required.</p></section>)}

  </div>;
}
