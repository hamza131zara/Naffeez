"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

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
  letter_spacing_eyebrow: number;
  letter_spacing_headline: number;
  letter_spacing_subheading: number;
  letter_spacing_primary_cta: number;
  letter_spacing_secondary_cta: number;
  letter_spacing_media_note: number;
  font_size_eyebrow: number;
  font_size_headline: number;
  font_size_subheading: number;
  font_size_cta: number;
  text_highlights: string;
  hero_overlay_color: string;
  hero_overlay_opacity: number;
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

function Toggle({ name, defaultChecked, children, onChange }: {
  name: string; defaultChecked: boolean; children: ReactNode; onChange?: (checked: boolean) => void;
}) {
  return <label className="admin-checkbox">
    <input
      type="checkbox"
      name={name}
      defaultChecked={defaultChecked}
      onChange={onChange ? (event) => onChange(event.currentTarget.checked) : undefined}
    />
    {children}
  </label>;
}

function NumberField({ label, name, defaultValue, min, max, step = 0.01, help }: {
  label: string; name: string; defaultValue: number; min: number; max: number; step?: number; help?: string;
}) {
  return <label className="admin-field">
    <span>{label}</span>
    <input name={name} type="number" defaultValue={defaultValue} min={min} max={max} step={step} />
    {help && <small>{help}</small>}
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
    letter_spacing_eyebrow: 0,
    letter_spacing_headline: 0,
    letter_spacing_subheading: 0,
    letter_spacing_primary_cta: 0,
    letter_spacing_secondary_cta: 0,
    letter_spacing_media_note: 0,
    font_size_eyebrow: 10,
    font_size_headline: 64,
    font_size_subheading: 16,
    font_size_cta: 12,
    text_highlights: "",
    hero_overlay_color: "#000000",
    hero_overlay_opacity: 16,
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

export function AdminHeroCampaignManager({
  initialSlides,
  draftKey,
  clearDraft = false
}: {
  initialSlides: HeroCampaignDraft[];
  draftKey: string;
  clearDraft?: boolean;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [draftFields, setDraftFields] = useState<Record<string, string> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (clearDraft) {
      window.sessionStorage.removeItem(draftKey);
      return;
    }
    const restoreTimer = window.setTimeout(() => {
      try {
        const raw = window.sessionStorage.getItem(draftKey);
        if (!raw) return;
        const saved = JSON.parse(raw) as Record<string, string>;
        const savedIds = JSON.parse(saved.slide_ids || "[]") as unknown;
        if (Array.isArray(savedIds) && savedIds.length > 0 && savedIds.length <= 12
          && savedIds.every((id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id))) {
          setSlides((current) => savedIds.map((id, index) => {
            const existing = current.find((slide) => slide.id === id);
            return existing ?? { ...newCampaign(index), id };
          }));
        }
        setDraftFields(saved);
      } catch {
        window.sessionStorage.removeItem(draftKey);
      }
    }, 0);
    return () => window.clearTimeout(restoreTimer);
  }, [clearDraft, draftKey]);

  useEffect(() => {
    if (!draftFields) return;
    const form = rootRef.current?.closest("form");
    if (!form) {
      setDraftFields(null);
      return;
    }
    for (const [name, value] of Object.entries(draftFields)) {
      if (name === "slide_ids") continue;
      const controls = Array.from(form.elements).filter((element) =>
        "name" in element && element.name === name
      );
      for (const control of controls) {
        if (control instanceof HTMLInputElement && control.type === "file") {
          continue;
        }
        if (control instanceof HTMLInputElement && control.type === "checkbox") {
          control.checked = value === "on";
        } else if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) {
          control.value = value;
        }
      }
    }
    setSlides((current) => current.map((slide) => {
      const enabledField = draftFields["slide_" + slide.id + "_enabled"];
      return enabledField === undefined ? slide : { ...slide, enabled: enabledField === "on" };
    }));
    setDraftFields(null);
  }, [slides, draftFields]);

  function saveDraft() {
    if (typeof window === "undefined") return;
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const fields: Record<string, string> = {};
    for (const element of Array.from(form.elements)) {
      if (!("name" in element) || !element.name) continue;
      if (element instanceof HTMLInputElement && element.type === "file") continue;
      if (element instanceof HTMLInputElement && element.type === "checkbox") {
        fields[element.name] = element.checked ? "on" : "";
      } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
        fields[element.name] = element.value;
      }
    }
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify(fields));
    } catch {
      // The editor remains usable when browser storage is unavailable.
    }
  }

  function addCampaign() {
    setSlides((current) => current.length >= 12 ? current : [...current, newCampaign(current.length)]);
    window.setTimeout(saveDraft, 0);
  }

  function removeCampaign(id: string) {
    setSlides((current) => current.length <= 1 ? current : current.filter((slide) => slide.id !== id));
    window.setTimeout(saveDraft, 0);
  }

  return (
    <div
      ref={rootRef}
      className="admin-campaign-manager__body"
      onInput={saveDraft}
      onChange={saveDraft}
    >
      <input type="hidden" name="slide_ids" value={JSON.stringify(slides.map((slide) => slide.id))} />
      <p className="form-note">Campaign edits are kept in this browser session when a save fails, so you can correct the issue and retry without re-entering your media links. Device uploads across all campaigns are limited to 45 MiB per save; use public HTTPS media links or save larger batches separately.</p>
      {slides.map((campaign, index) => {
        const prefix = "slide_" + campaign.id + "_";
        return (
          <section className="admin-settings-panel admin-campaign-slide" key={campaign.id}>
            <div className="admin-panel-heading">
              <div>
                <p className="eyebrow">CAMPAIGN {String(index + 1).padStart(2, "0")}</p>
                <h3>{campaign.name}</h3>
                <p>Control the content, buttons and media for this slide. Disabled elements keep their saved text.</p>
                <p className="form-note">Temporarily hide this campaign by turning off its homepage-carousel checkbox and saving. Its text, buttons and media remain saved for later. Use Delete only when you want to remove the campaign permanently.</p>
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
                  aria-label={"Delete campaign " + (index + 1)}
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="admin-form-grid">
              <TextField label="Internal campaign name" name={prefix + "name"} defaultValue={campaign.name} />
              <Toggle
                name={prefix + "enabled"}
                defaultChecked={campaign.enabled}
                onChange={(enabled) => setSlides((current) => current.map((slide) =>
                  slide.id === campaign.id ? { ...slide, enabled } : slide
                ))}
              >
                Include this campaign in the homepage carousel
              </Toggle>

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
              <TextField label="Hero video URL or public video link" name={prefix + "hero_video_url"} type="url" defaultValue={campaign.hero_video_url} help="Use a direct, publicly downloadable MP4/WebM URL or an individual Google Drive file link shared as Anyone with the link · Viewer. Pexels/Pixabay pages work only when they expose a downloadable file. If a provider returns 403, upload the file below or use its direct CDN file URL." />
              <label className="admin-field"><span>Or upload hero video from your device</span><input name={prefix + "hero_video_file"} type="file" accept="video/mp4,video/webm" /><small>MP4/WebM · up to 25 MiB. A video needs a poster image or a hero image fallback.</small></label>
              <TextField label="Hero image URL or public image link" name={prefix + "hero_image_url"} type="url" defaultValue={campaign.hero_image_url} help="Use a direct, publicly downloadable JPEG/PNG/WebP/AVIF file URL or an individual Google Drive file link shared as Anyone with the link · Viewer. Pixabay download endpoints may return 403; use a direct cdn.pixabay.com file URL or upload the file below." />
              <label className="admin-field"><span>Or upload hero image from your device</span><input name={prefix + "hero_image_file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG/PNG/WebP/AVIF · up to 8 MiB.</small></label>
              <TextField label="Video poster URL or public image link" name={prefix + "hero_poster_url"} type="url" defaultValue={campaign.hero_poster_url} help="Optional when a hero image is already set. Use a direct image file URL or a public individual Google Drive image link." />
              <label className="admin-field"><span>Or upload video poster from your device</span><input name={prefix + "hero_poster_file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG/PNG/WebP/AVIF · up to 8 MiB.</small></label>
              <TextField label="Media alt text" name={prefix + "hero_media_alt"} defaultValue={campaign.hero_media_alt} />
              <div className="admin-campaign-visibility admin-field--wide">
                <p className="admin-form-heading">Typography and word highlights</p>
                <p className="form-note">Letter spacing uses em units. Highlight any word or phrase with one rule per line: word|#RRGGBB. Rules apply wherever that word appears in this campaign.</p>
                <div className="admin-campaign-visibility__grid">
                  <NumberField label="Eyebrow letter spacing (em)" name={prefix + "letter_spacing_eyebrow"} defaultValue={campaign.letter_spacing_eyebrow} min={-0.1} max={0.5} />
                  <NumberField label="Headline letter spacing (em)" name={prefix + "letter_spacing_headline"} defaultValue={campaign.letter_spacing_headline} min={-0.1} max={0.5} />
                  <NumberField label="Subheading letter spacing (em)" name={prefix + "letter_spacing_subheading"} defaultValue={campaign.letter_spacing_subheading} min={-0.1} max={0.5} />
                  <NumberField label="Primary button letter spacing (em)" name={prefix + "letter_spacing_primary_cta"} defaultValue={campaign.letter_spacing_primary_cta} min={-0.1} max={0.5} />
                  <NumberField label="Secondary button letter spacing (em)" name={prefix + "letter_spacing_secondary_cta"} defaultValue={campaign.letter_spacing_secondary_cta} min={-0.1} max={0.5} />
                  <NumberField label="Media note letter spacing (em)" name={prefix + "letter_spacing_media_note"} defaultValue={campaign.letter_spacing_media_note} min={-0.1} max={0.5} />
                </div>
                <p className="admin-form-heading">Font sizes · responsive scaling (px)</p>
                <div className="admin-campaign-visibility__grid">
                  <NumberField label="Eyebrow font size" name={prefix + "font_size_eyebrow"} defaultValue={campaign.font_size_eyebrow} min={8} max={28} step={1} />
                  <NumberField label="Headline font size" name={prefix + "font_size_headline"} defaultValue={campaign.font_size_headline} min={28} max={100} step={1} />
                  <NumberField label="Subheading font size" name={prefix + "font_size_subheading"} defaultValue={campaign.font_size_subheading} min={10} max={32} step={1} />
                  <NumberField label="CTA font size" name={prefix + "font_size_cta"} defaultValue={campaign.font_size_cta} min={9} max={24} step={1} />
                </div>
                <TextArea label="Word / phrase highlight rules" name={prefix + "text_highlights"} rows={3} maxLength={2000} defaultValue={campaign.text_highlights} help="Example: Every|#E11D48 (red), Modern|#2563EB (blue), layers|#16A34A (green)." />
              </div>
              <div className="admin-campaign-visibility admin-field--wide">
                <p className="admin-form-heading">Full-screen hero shadow overlay</p>
                <p className="form-note">This colour layer covers the full campaign media. Choose a theme-compatible shade and manage its transparency independently for this slide.</p>
                <div className="admin-campaign-visibility__grid">
                  <TextField label="Overlay colour" name={prefix + "hero_overlay_color"} type="color" defaultValue={campaign.hero_overlay_color} />
                  <NumberField label="Overlay transparency (%)" name={prefix + "hero_overlay_opacity"} defaultValue={campaign.hero_overlay_opacity} min={0} max={100} step={1} help="0% is transparent; 100% is fully opaque." />
                </div>
              </div>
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
