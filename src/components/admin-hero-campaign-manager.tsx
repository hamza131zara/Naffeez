"use client";

import { useState, type ReactNode } from "react";

export type HeroCampaignDraft = {
  id: string;
  name: string;
  enabled: boolean;
  show_eyebrow: boolean;
  show_headline: boolean;
  show_subheading: boolean;
  show_primary_cta: boolean;
  show_secondary_cta: boolean;
  show_media_note: boolean;
  eyebrow: string;
  headline: string;
  subheading: string;
  primary_cta_label: string;
  primary_cta_href: string;
  secondary_cta_label: string;
  secondary_cta_href: string;
  hero_video_url: string;
  hero_image_url: string;
  hero_poster_url: string;
  hero_media_alt: string;
  hero_media_note: string;
};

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

function Toggle({ name, defaultChecked, children }: {
  name: string; defaultChecked: boolean; children: ReactNode;
}) {
  return <label className="admin-checkbox">
    <input type="checkbox" name={name} defaultChecked={defaultChecked} />
    {children}
  </label>;
}

function newCampaign(index: number): HeroCampaignDraft {
  const serial = String(index + 1).padStart(2, "0");
  return {
    id: "slide-" + crypto.randomUUID(),
    name: serial + " · New Campaign",
    enabled: false,
    show_eyebrow: true,
    show_headline: true,
    show_subheading: true,
    show_primary_cta: true,
    show_secondary_cta: true,
    show_media_note: false,
    eyebrow: "THE NAFFEEZ EDIT",
    headline: "A new edit.\nYour own direction.",
    subheading: "Add a short campaign description for this Naffeez collection.",
    primary_cta_label: "Explore the collection",
    primary_cta_href: "/shop",
    secondary_cta_label: "Discover Naffeez",
    secondary_cta_href: "/about",
    hero_video_url: "",
    hero_image_url: "",
    hero_poster_url: "",
    hero_media_alt: "Naffeez campaign image",
    hero_media_note: serial + " / NEW CAMPAIGN"
  };
}

export function AdminHeroCampaignManager({ initialSlides }: { initialSlides: HeroCampaignDraft[] }) {
  const [slides, setSlides] = useState(initialSlides);

  function addCampaign() {
    setSlides((current) => current.length >= 12 ? current : [...current, newCampaign(current.length)]);
  }

  function removeCampaign(id: string) {
    setSlides((current) => current.length <= 1 ? current : current.filter((slide) => slide.id !== id));
  }

  return (
    <div className="admin-campaign-manager__body">
      <input type="hidden" name="slide_ids" value={JSON.stringify(slides.map((slide) => slide.id))} />
      {slides.map((campaign, index) => {
        const prefix = "slide_" + campaign.id + "_";
        return (
          <section className="admin-settings-panel admin-campaign-slide" key={campaign.id}>
            <div className="admin-panel-heading">
              <div>
                <p className="eyebrow">CAMPAIGN {String(index + 1).padStart(2, "0")}</p>
                <h3>{campaign.name}</h3>
                <p>Control the content, buttons and media for this slide. Disabled elements keep their saved text.</p>
              </div>
              <div className="admin-campaign-slide__actions">
                <span className={"admin-status-pill " + (campaign.enabled ? "is-published" : "")}>
                  {campaign.enabled ? "Enabled" : "Disabled"}
                </span>
                <button
                  className="text-action text-action--danger"
                  type="button"
                  disabled={slides.length <= 1}
                  onClick={() => removeCampaign(campaign.id)}
                  aria-label={"Remove campaign " + (index + 1)}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="admin-form-grid">
              <TextField label="Internal campaign name" name={prefix + "name"} defaultValue={campaign.name} />
              <Toggle name={prefix + "enabled"} defaultChecked={campaign.enabled}>Include this campaign in the homepage carousel</Toggle>

              <div className="admin-campaign-visibility admin-field--wide">
                <p className="admin-form-heading">Campaign content visibility</p>
                <p className="form-note">Switch off any text or button you do not want customers to see on this campaign.</p>
                <div className="admin-campaign-visibility__grid">
                  <Toggle name={prefix + "show_eyebrow"} defaultChecked={campaign.show_eyebrow}>Show eyebrow text</Toggle>
                  <Toggle name={prefix + "show_headline"} defaultChecked={campaign.show_headline}>Show headline</Toggle>
                  <Toggle name={prefix + "show_subheading"} defaultChecked={campaign.show_subheading}>Show subheading</Toggle>
                  <Toggle name={prefix + "show_primary_cta"} defaultChecked={campaign.show_primary_cta}>Show primary button</Toggle>
                  <Toggle name={prefix + "show_secondary_cta"} defaultChecked={campaign.show_secondary_cta}>Show secondary button</Toggle>
                  <Toggle name={prefix + "show_media_note"} defaultChecked={campaign.show_media_note}>Show media note</Toggle>
                </div>
              </div>

              <TextField label="Eyebrow" name={prefix + "eyebrow"} defaultValue={campaign.eyebrow} />
              <TextArea label="Hero headline (press Enter to create a new line)" name={prefix + "headline"} rows={2} maxLength={100} defaultValue={campaign.headline} help="Use one or two lines." />
              <TextArea label="Subheading" name={prefix + "subheading"} rows={2} maxLength={260} defaultValue={campaign.subheading} />
              <TextField label="Primary button label" name={prefix + "primary_cta_label"} defaultValue={campaign.primary_cta_label} />
              <TextField label="Primary internal link" name={prefix + "primary_cta_href"} defaultValue={campaign.primary_cta_href} help="Use an internal path such as /shop or /collections." />
              <TextField label="Secondary button label" name={prefix + "secondary_cta_label"} defaultValue={campaign.secondary_cta_label} />
              <TextField label="Secondary internal link" name={prefix + "secondary_cta_href"} defaultValue={campaign.secondary_cta_href} />
              <TextField label="Hero video URL (direct MP4/WebM file)" name={prefix + "hero_video_url"} type="url" defaultValue={campaign.hero_video_url} help="Direct HTTPS file URL ending in .mp4 or .webm. Preview webpages from Pexels/Pixabay cannot play." />
              <TextField label="Hero image URL" name={prefix + "hero_image_url"} type="url" defaultValue={campaign.hero_image_url} help="Used for image campaigns and as a video fallback." />
              <TextField label="Video poster URL" name={prefix + "hero_poster_url"} type="url" defaultValue={campaign.hero_poster_url} help="Optional when a hero image URL is already set." />
              <TextField label="Media alt text" name={prefix + "hero_media_alt"} defaultValue={campaign.hero_media_alt} />
              <TextField label="Media note" name={prefix + "hero_media_note"} defaultValue={campaign.hero_media_note} />
            </div>
          </section>
        );
      })}

      <div className="admin-campaign-add-row">
        <button className="button button--secondary" type="button" onClick={addCampaign} disabled={slides.length >= 12}>
          + Add campaign {slides.length >= 12 ? "(maximum 12)" : ""}
        </button>
        <span className="form-note">{slides.length} of 12 campaign slots used</span>
      </div>
    </div>
  );
}
