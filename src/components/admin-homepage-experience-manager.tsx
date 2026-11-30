"use client";

import { useState } from "react";
import {
  HOMEPAGE_BLOCK_IDS,
  normalizeHomepageBlocks,
  type HomepageBlock,
  type HomepageBlockId,
  type HomepageBlockRecord
} from "@/lib/storefront/homepage-experience";

const TITLES: Record<HomepageBlockId, string> = {
  benefits: "Store benefits strip",
  categories: "Shop by category",
  selectedPieces: "Selected Pieces product carousel",
  community: "About Naffeez video and narration",
  perksIntro: "Perks section heading",
  voucherBanner: "Full-width voucher banner",
  giftFeature: "Gift feature — text and image",
  spotlights: "Three product spotlights",
  productStudio: "Product Studio feature",
  editorialLeft: "Editorial strip — left image and text",
  editorialRight: "Editorial strip — right image and text",
  journal: "Journal section"
};

const MEDIA_BLOCKS = new Set<HomepageBlockId>(["categories", "selectedPieces", "community", "giftFeature", "spotlights", "productStudio", "editorialLeft", "editorialRight", "journal"]);
const URL_BLOCKS = new Set<HomepageBlockId>(["community", "giftFeature", "productStudio", "editorialLeft", "editorialRight"]);

type Props = {
  initialExperience: unknown;
  initialSections: unknown;
};

export function AdminHomepageExperienceManager({ initialExperience, initialSections }: Props) {
  const [blocks, setBlocks] = useState<HomepageBlockRecord>(() => normalizeHomepageBlocks(initialExperience, initialSections));

  function update(id: HomepageBlockId, patch: Partial<HomepageBlock>) {
    setBlocks((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  function updateItem(id: HomepageBlockId, index: number, patch: { enabled?: boolean; title?: string; body?: string }) {
    setBlocks((current) => ({
      ...current,
      [id]: {
        ...current[id],
        items: current[id].items.map((entry, itemIndex) => itemIndex === index ? { ...entry, ...patch } : entry)
      }
    }));
  }

  const textInput = (id: HomepageBlockId, key: keyof HomepageBlock, label: string, multiline = false) => {
    const value = blocks[id][key];
    const stringValue = typeof value === "string" ? value : "";
    return (
      <label className="admin-field">
        <span>{label}</span>
        {multiline ? (
          <textarea rows={3} value={stringValue} onChange={(event) => update(id, { [key]: event.target.value } as Partial<HomepageBlock>)} />
        ) : (
          <input value={stringValue} onChange={(event) => update(id, { [key]: event.target.value } as Partial<HomepageBlock>)} />
        )}
      </label>
    );
  };

  const visibility = (id: HomepageBlockId, key: "showEyebrow" | "showTitle" | "showBody" | "showCta" | "showMedia" | "showFinePrint", label: string) => (
    <label className="admin-checkbox">
      <input type="checkbox" checked={blocks[id][key]} onChange={(event) => update(id, { [key]: event.target.checked })} />
      {label}
    </label>
  );

  return (
    <>
      <input type="hidden" name="homepage_blocks_json" value={JSON.stringify(blocks)} />
      <div className="homepage-editor-intro">
        <p>Every block below has its own visibility switch, editable copy, text alignment, background controls and spacing. Unchecking an individual text visibility option hides only that element; disabling a block hides the entire section.</p>
      </div>
      <div className="homepage-editor-grid">
        {HOMEPAGE_BLOCK_IDS.map((id) => {
          const block = blocks[id];
          return (
            <details className="admin-settings-panel homepage-editor-card" key={id} open={id === "voucherBanner" || id === "giftFeature"}>
              <summary className="homepage-editor-card__summary">
                <span><strong>{TITLES[id]}</strong><small>{block.enabled ? "Visible on homepage" : "Hidden on homepage"}</small></span>
                <span className={"admin-status-pill " + (block.enabled ? "is-published" : "")}>{block.enabled ? "Enabled" : "Disabled"}</span>
              </summary>
              <div className="homepage-editor-card__body">
                <label className="admin-checkbox homepage-editor-enable">
                  <input type="checkbox" checked={block.enabled} onChange={(event) => update(id, { enabled: event.target.checked })} />
                  Enable this homepage section
                </label>

                <div className="homepage-editor-visibility">
                  {visibility(id, "showEyebrow", "Show eyebrow / small label")}
                  {visibility(id, "showTitle", "Show title / heading")}
                  {visibility(id, "showBody", "Show paragraph / statement")}
                  {visibility(id, "showCta", "Show button / text link")}
                  {MEDIA_BLOCKS.has(id) && visibility(id, "showMedia", "Show section image / video")}
                  {(id === "voucherBanner" || id === "giftFeature") && visibility(id, "showFinePrint", "Show fine print / note")}
                </div>

                <div className="admin-form-grid">
                  <div className="homepage-editor-field">
                    {textInput(id, "eyebrow", "Eyebrow / small label")}
                  </div>
                  <div className="homepage-editor-field">
                    {textInput(id, "title", "Title / heading")}
                  </div>
                  <div className="homepage-editor-field homepage-editor-field--wide">
                    {textInput(id, "body", "Paragraph / supporting text", true)}
                  </div>
                  <div className="homepage-editor-field">
                    {textInput(id, "ctaLabel", "Button / link label")}
                  </div>
                  <div className="homepage-editor-field">
                    {textInput(id, "ctaHref", "Internal page link")}
                  </div>
                  <div className="homepage-editor-field homepage-editor-field--wide">
                    {textInput(id, "finePrint", "Fine print / note", true)}
                  </div>
                </div>

                {URL_BLOCKS.has(id) && (
                  <div className="admin-form-grid">
                    {textInput(id, "mediaUrl", "Image URL (optional override)")}
                    {textInput(id, "mediaAlt", "Image alternative text")}
                    {id === "community" && <>
                      {textInput(id, "videoUrl", "Narrated MP4/WebM video URL")}
                      {textInput(id, "posterUrl", "Video poster image URL")}
                    </>}
                    {id === "editorialLeft" || id === "editorialRight" ? textInput(id, "productSlug", "Fallback product slug") : null}
                  </div>
                )}

                {id === "voucherBanner" && (
                  <div className="admin-form-grid">
                    {textInput(id, "mark", "Brand mark / short label")}
                    {textInput(id, "code", "Voucher code (preview only)")}
                  </div>
                )}

                {id === "benefits" && (
                  <div className="homepage-benefit-editor">
                    <h4>Four benefit items</h4>
                    {block.items.map((entry, index) => (
                      <div className="homepage-benefit-editor__item" key={index}>
                        <label className="admin-checkbox">
                          <input type="checkbox" checked={entry.enabled} onChange={(event) => updateItem(id, index, { enabled: event.target.checked })} />
                          Show item {index + 1}
                        </label>
                        <label className="admin-field"><span>Item {index + 1} title</span><input value={entry.title} onChange={(event) => updateItem(id, index, { title: event.target.value })} /></label>
                        <label className="admin-field"><span>Item {index + 1} description</span><input value={entry.body} onChange={(event) => updateItem(id, index, { body: event.target.value })} /></label>
                      </div>
                    ))}
                  </div>
                )}

                <div className="homepage-editor-layout">
                  <h4>Alignment, background and spacing</h4>
                  <div className="admin-form-grid">
                    <label className="admin-field">
                      <span>Text alignment</span>
                      <select value={block.textAlign} onChange={(event) => update(id, { textAlign: event.target.value as HomepageBlock["textAlign"] })}>
                        <option value="left">Start / left</option>
                        <option value="center">Center</option>
                        <option value="right">End / right</option>
                      </select>
                    </label>
                    <label className="admin-field">
                      <span>Background area</span>
                      <select value={block.backgroundScope} onChange={(event) => update(id, { backgroundScope: event.target.value as HomepageBlock["backgroundScope"] })}>
                        <option value="section">Complete section</option>
                        <option value="text">Text area only</option>
                      </select>
                    </label>
                    <label className="admin-field">
                      <span>Background color</span>
                      <input type="color" value={block.backgroundColor} onChange={(event) => update(id, { backgroundColor: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Text color</span>
                      <input type="color" value={block.textColor} onChange={(event) => update(id, { textColor: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Space before section (px)</span>
                      <input type="number" min="0" max="160" step="4" value={block.marginTopPx} onChange={(event) => update(id, { marginTopPx: Math.max(0, Math.min(160, Number(event.target.value) || 0)) })} />
                    </label>
                    <label className="admin-field">
                      <span>Space after section (px)</span>
                      <input type="number" min="0" max="160" step="4" value={block.marginBottomPx} onChange={(event) => update(id, { marginBottomPx: Math.max(0, Math.min(160, Number(event.target.value) || 0)) })} />
                    </label>
                  </div>
                  <label className="admin-checkbox">
                    <input type="checkbox" checked={block.backgroundEnabled} onChange={(event) => update(id, { backgroundEnabled: event.target.checked })} />
                    Enable custom background (uncheck to remove it)
                  </label>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
