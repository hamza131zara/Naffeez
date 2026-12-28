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
  ticker: "Between-section text ticker",
  editorialLeft: "Editorial strip — left image and text",
  editorialRight: "Editorial strip — right image and text",
  reviews: "Customer reviews carousel",
  customerGallery: "Customer wearing photos carousel",
  journal: "Journal section"
};

const MEDIA_BLOCKS = new Set<HomepageBlockId>(["categories", "selectedPieces", "community", "giftFeature", "spotlights", "productStudio", "editorialLeft", "editorialRight", "customerGallery", "journal"]);
const URL_BLOCKS = new Set<HomepageBlockId>(["community", "giftFeature", "productStudio", "editorialLeft", "editorialRight"]);

type HomepageCategoryOption = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
};

type Props = {
  initialExperience: unknown;
  initialSections: unknown;
  categories: HomepageCategoryOption[];
};

export function AdminHomepageExperienceManager({ initialExperience, initialSections, categories }: Props) {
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

  function updateCard(id: HomepageBlockId, index: number, patch: Partial<HomepageBlock["cards"][number]>) {
    setBlocks((current) => ({
      ...current,
      [id]: {
        ...current[id],
        cards: (Array.isArray(current[id].cards) ? current[id].cards : []).map((entry, itemIndex) => itemIndex === index ? { ...entry, ...patch } : entry)
      }
    }));
  }

  function addCard(id: HomepageBlockId) {
    setBlocks((current) => ({
      ...current,
      [id]: { ...current[id], cards: [...(Array.isArray(current[id].cards) ? current[id].cards : []), { enabled: true, title: "", body: "", imageUrl: "", imageAlt: "", href: "", meta: "" }].slice(0, 10) }
    }));
  }

  function updateTickerItem(index: number, patch: Partial<HomepageBlock["tickerItems"][number]>) {
    setBlocks((current) => ({
      ...current,
      ticker: {
        ...current.ticker,
        tickerItems: (Array.isArray(current.ticker.tickerItems) ? current.ticker.tickerItems : []).map((entry, itemIndex) => itemIndex === index ? { ...entry, ...patch } : entry)
      }
    }));
  }

  function addTickerItem() {
    setBlocks((current) => ({
      ...current,
      ticker: { ...current.ticker, tickerItems: [...(Array.isArray(current.ticker.tickerItems) ? current.ticker.tickerItems : []), { enabled: true, text: "", href: "/shop" }].slice(0, 12) }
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
        <p>Every block below has its own visibility switch, editable copy, text alignment, background controls, responsive typography and spacing. Light and Dark text/button palettes are checked for readable contrast. Staging shows clearly labelled layout previews until genuine customer reviews and customer photos are supplied.</p>
      </div>
      <div className="homepage-editor-grid">
        {HOMEPAGE_BLOCK_IDS.map((id) => {
          const block = blocks[id];
          const selectedCategoryIds = block.categoryIds ?? categories.slice(0, 5).map((category) => category.id);
          const moveCategory = (index: number, direction: -1 | 1) => {
            const next = [...selectedCategoryIds];
            const target = index + direction;
            if (target < 0 || target >= next.length) return;
            [next[index], next[target]] = [next[target], next[index]];
            update("categories", { categoryIds: next });
          };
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

                {id === "categories" && (
                  <div className="homepage-benefit-editor homepage-category-editor">
                    <div className="homepage-editor-card-row">
                      <h4>Category tiles shown directly below the hero</h4>
                      <span className="admin-status-pill">{selectedCategoryIds.length} / 5 selected</span>
                    </div>
                    <p className="form-note">Choose active main categories or subcategories. Select up to five. Four tiles automatically expand to four equal full-width columns; five keep the existing five-column layout.</p>
                    {categories.length ? (
                      <div className="homepage-category-picker">
                        {categories.map((category) => {
                          const selected = selectedCategoryIds.includes(category.id);
                          const parent = categories.find((entry) => entry.id === category.parentId);
                          return (
                            <label className="homepage-category-picker__option" key={category.id}>
                              <input
                                type="checkbox"
                                checked={selected}
                                disabled={!selected && selectedCategoryIds.length >= 5}
                                onChange={(event) => update("categories", {
                                  categoryIds: event.target.checked
                                    ? [...selectedCategoryIds, category.id].slice(0, 5)
                                    : selectedCategoryIds.filter((idValue) => idValue !== category.id)
                                })}
                              />
                              <span>{category.parentId ? "↳ " : ""}{category.name}</span>
                              <small>{parent?.name ?? "Main category"}</small>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="form-note">No active categories found. Add or activate categories from Products first.</p>
                    )}
                    {selectedCategoryIds.length > 0 && (
                      <div className="homepage-category-order">
                        <h4>Tile display order</h4>
                        {selectedCategoryIds.map((categoryId, index) => {
                          const category = categories.find((entry) => entry.id === categoryId);
                          if (!category) return null;
                          return (
                            <div className="homepage-category-order__item" key={categoryId}>
                              <span><strong>{index + 1}. {category.name}</strong><small>{category.parentId ? categories.find((entry) => entry.id === category.parentId)?.name : "Main category"}</small></span>
                              <div>
                                <button type="button" className="text-action" onClick={() => moveCategory(index, -1)} disabled={index === 0}>Move up</button>
                                <button type="button" className="text-action" onClick={() => moveCategory(index, 1)} disabled={index === selectedCategoryIds.length - 1}>Move down</button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {id === "productStudio" && (
                  <div className="admin-form-grid">
                    {textInput(id, "mediaLabel", "Image overlay text (optional)")}
                    <p className="form-note">Leave this field empty to remove the text from the Product Studio image.</p>
                  </div>
                )}

                {id === "ticker" && (
                  <div className="homepage-benefit-editor">
                    <div className="homepage-editor-card-row">
                      <h4>Scrolling text links</h4>
                      <button className="button button--secondary" type="button" onClick={addTickerItem} disabled={block.tickerItems.length >= 12}>Add ticker item</button>
                    </div>
                    {block.tickerItems.map((entry, index) => (
                      <div className="homepage-benefit-editor__item homepage-ticker-editor__item" key={index}>
                        <label className="admin-checkbox"><input type="checkbox" checked={entry.enabled} onChange={(event) => updateTickerItem(index, { enabled: event.target.checked })} /> Show item {index + 1}</label>
                        <label className="admin-field"><span>Scrolling text</span><input value={entry.text} maxLength={120} onChange={(event) => updateTickerItem(index, { text: event.target.value })} /></label>
                        <label className="admin-field"><span>Link (internal Naffeez path)</span><input value={entry.href} maxLength={160} onChange={(event) => updateTickerItem(index, { href: event.target.value })} /></label>
                        <button className="button button--secondary" type="button" onClick={() => update("ticker", { tickerItems: block.tickerItems.filter((_, itemIndex) => itemIndex !== index) })}>Remove item</button>
                      </div>
                    ))}
                  </div>
                )}

                {(id === "reviews" || id === "customerGallery") && (
                  <div className="homepage-benefit-editor">
                    <div className="homepage-editor-card-row">
                      <h4>{id === "reviews" ? "Customer review cards" : "Customer wearing images"}</h4>
                      <button className="button button--secondary" type="button" onClick={() => addCard(id)} disabled={block.cards.length >= 10}>Add card</button>
                    </div>
                    <p className="form-note">{id === "reviews" ? "Only add genuine customer feedback you have permission to publish. Add the customer name as the title, their actual comment as the body, and optional context in the meta field." : "Add customer outfit photographs only with the customer's permission. Use an HTTPS image URL, descriptive alt text and an optional product page link."}</p>
                    {block.cards.map((card, index) => (
                      <div className="homepage-content-card-editor" key={index}>
                        <label className="admin-checkbox"><input type="checkbox" checked={card.enabled} onChange={(event) => updateCard(id, index, { enabled: event.target.checked })} /> Publish card {index + 1}</label>
                        <div className="admin-form-grid">
                          <label className="admin-field"><span>{id === "reviews" ? "Customer name / title" : "Caption / title"}</span><input value={card.title} maxLength={100} onChange={(event) => updateCard(id, index, { title: event.target.value })} /></label>
                          <label className="admin-field"><span>Supporting label / context</span><input value={card.meta} maxLength={100} onChange={(event) => updateCard(id, index, { meta: event.target.value })} /></label>
                          {id === "reviews" && <label className="admin-field homepage-editor-field--wide"><span>Customer comment (genuine review)</span><textarea rows={3} value={card.body} maxLength={1200} onChange={(event) => updateCard(id, index, { body: event.target.value })} /></label>}
                          {id === "customerGallery" && <>
                            <label className="admin-field homepage-editor-field--wide"><span>Customer image URL (HTTPS)</span><input value={card.imageUrl} maxLength={2048} onChange={(event) => updateCard(id, index, { imageUrl: event.target.value })} /></label>
                            <label className="admin-field"><span>Image alternative text</span><input value={card.imageAlt} maxLength={240} onChange={(event) => updateCard(id, index, { imageAlt: event.target.value })} /></label>
                            <label className="admin-field"><span>Product link (optional internal path)</span><input value={card.href} maxLength={160} onChange={(event) => updateCard(id, index, { href: event.target.value })} /></label>
                          </>}
                        </div>
                        <button className="button button--secondary" type="button" onClick={() => update(id, { cards: block.cards.filter((_, itemIndex) => itemIndex !== index) })}>Remove card</button>
                      </div>
                    ))}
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
                  <h4>Typography controls</h4>
                  <div className="admin-form-grid">
                    {([
                      ["eyebrowFontSize", "Eyebrow size (px)"],
                      ["titleFontSize", "Title / heading size (px)"],
                      ["bodyFontSize", "Paragraph size (px)"],
                      ["ctaFontSize", "Button / link size (px)"]
                    ] as const).map(([key, label]) => (
                      <label className="admin-field" key={key}>
                        <span>{label}</span>
                        <input type="number" min="8" max="80" step="1" value={block[key]} onChange={(event) => update(id, { [key]: Math.max(8, Math.min(80, Number(event.target.value) || 8)) })} />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="homepage-editor-layout">
                  <h4>Alignment, theme colors, background and spacing</h4>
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
                      <span>Text color · Light theme</span>
                      <input type="color" value={block.textColorLight} onChange={(event) => update(id, { textColorLight: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Text color · Dark theme</span>
                      <input type="color" value={block.textColorDark} onChange={(event) => update(id, { textColorDark: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Button background · Light theme</span>
                      <input type="color" value={block.buttonBgLight} onChange={(event) => update(id, { buttonBgLight: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Button text · Light theme</span>
                      <input type="color" value={block.buttonTextLight} onChange={(event) => update(id, { buttonTextLight: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Button background · Dark theme</span>
                      <input type="color" value={block.buttonBgDark} onChange={(event) => update(id, { buttonBgDark: event.target.value })} />
                    </label>
                    <label className="admin-field">
                      <span>Button text · Dark theme</span>
                      <input type="color" value={block.buttonTextDark} onChange={(event) => update(id, { buttonTextDark: event.target.value })} />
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
