"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
  ticker: "Between-section text ticker",
  newArrivals: "New arrivals product carousel",
  community: "About Naffeez video and narration",
  perksIntro: "Perks section heading",
  voucherBanner: "Full-width voucher banner",
  giftFeature: "Gift feature — text and image",
  spotlights: "Three product spotlights",
  productStudio: "Product Studio feature",
  fullWidthBanner: "Full-viewport homepage banner",
  editorialLeft: "Editorial strip — left image and text",
  editorialRight: "Editorial strip — right image and text",
  reviews: "Customer reviews carousel",
  customerGallery: "Customer wearing photos carousel",
  journal: "Journal section"
};

const MEDIA_BLOCKS = new Set<HomepageBlockId>(["categories", "selectedPieces", "community", "giftFeature", "spotlights", "productStudio", "fullWidthBanner", "editorialLeft", "editorialRight", "customerGallery", "journal"]);
const URL_BLOCKS = new Set<HomepageBlockId>(["community", "giftFeature", "productStudio", "fullWidthBanner", "editorialLeft", "editorialRight"]);

type ProductOption = { slug: string; title: string };
type CategoryOption = { id: string; name: string; slug: string; parentId: string | null; parentName: string | null };

function cleanUnavailableProductReferences(blocks: HomepageBlockRecord, products: ProductOption[]): HomepageBlockRecord {
  const available = new Set(products.map((product) => product.slug));
  return Object.fromEntries(HOMEPAGE_BLOCK_IDS.map((id) => {
    const block = blocks[id];
    const supportsOrderedProducts = id === "selectedPieces" || id === "spotlights";
    return [id, {
      ...block,
      productSlug: block.productSlug && available.has(block.productSlug) ? block.productSlug : "",
      productSlugs: supportsOrderedProducts
        ? block.productSlugs.map((slug) => slug && available.has(slug) ? slug : "")
        : []
    }];
  })) as HomepageBlockRecord;
}

type Props = {
  initialExperience: unknown;
  initialSections: unknown;
  products: ProductOption[];
  categories: CategoryOption[];
  draftKey: string;
  clearDraft?: boolean;
};

export function AdminHomepageExperienceManager({
  initialExperience,
  initialSections,
  products,
  categories,
  draftKey,
  clearDraft = false
}: Props) {
  const initialBlocks = useMemo(
    () => cleanUnavailableProductReferences(normalizeHomepageBlocks(initialExperience, initialSections), products),
    [initialExperience, initialSections, products]
  );
  const [blocks, setBlocks] = useState<HomepageBlockRecord>(initialBlocks);
  const [savedBlocksSnapshot] = useState(() => JSON.stringify(initialBlocks));
  const hasUnsavedDraft = JSON.stringify(blocks) !== savedBlocksSnapshot;
  const [draftReady, setDraftReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (clearDraft) {
      window.sessionStorage.removeItem(draftKey);
      const readyTimer = window.setTimeout(() => setDraftReady(true), 0);
      return () => window.clearTimeout(readyTimer);
    }

    const restoreTimer = window.setTimeout(() => {
      try {
        const raw = window.sessionStorage.getItem(draftKey);
        if (raw) {
          const saved = JSON.parse(raw) as unknown;
          if (saved && typeof saved === "object" && !Array.isArray(saved)) {
            const savedBlocks = saved as Record<string, unknown>;
            const hasOnlyValidKnownBlocks = Object.entries(savedBlocks).every(([id, block]) =>
              !HOMEPAGE_BLOCK_IDS.includes(id as HomepageBlockId)
              || Boolean(block && typeof block === "object" && !Array.isArray(block))
            );
            if (hasOnlyValidKnownBlocks && Object.keys(savedBlocks).length > 0) {
              // Older browser drafts do not contain newly registered blocks.
              // normalizeHomepageBlocks fills new controls from safe defaults.
              setBlocks(cleanUnavailableProductReferences(normalizeHomepageBlocks({ blocks: saved }, initialSections), products));
            }
          }
        }
      } catch {
        window.sessionStorage.removeItem(draftKey);
      }
      setDraftReady(true);
    }, 0);

    return () => window.clearTimeout(restoreTimer);
  }, [clearDraft, draftKey, initialSections, products]);

  useEffect(() => {
    if (!draftReady || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify(blocks));
    } catch {
      // The editor remains usable if browser session storage is unavailable.
    }
  }, [blocks, draftKey, draftReady]);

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

  function updateProductSlot(id: HomepageBlockId, index: number, slug: string) {
    setBlocks((current) => {
      const limit = id === "spotlights" ? 3 : 8;
      const selected = Array.from({ length: limit }, (_, slot) => current[id].productSlugs[slot] ?? "");
      if (slug && selected.some((value, slot) => slot !== index && value === slug)) return current;
      selected[index] = slug;
      return { ...current, [id]: { ...current[id], productSlugs: selected } };
    });
  }

  function updateCategorySelection(slug: string, selected: boolean) {
    setBlocks((current) => {
      const categorySlugs = selected
        ? [...current.categories.categorySlugs.filter((item) => item !== slug), slug].slice(0, 5)
        : current.categories.categorySlugs.filter((item) => item !== slug);
      return { ...current, categories: { ...current.categories, categorySlugs } };
    });
  }

  function moveCategorySelection(slug: string, direction: -1 | 1) {
    setBlocks((current) => {
      const categorySlugs = [...current.categories.categorySlugs];
      const index = categorySlugs.indexOf(slug);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= categorySlugs.length) return current;
      [categorySlugs[index], categorySlugs[nextIndex]] = [categorySlugs[nextIndex], categorySlugs[index]];
      return { ...current, categories: { ...current.categories, categorySlugs } };
    });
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
        <p>Every homepage block below has its own visibility switch and the settings that apply to that section. Changes are kept as a browser draft while you edit; they do not become live until you choose Publish homepage content and press Save homepage content and layout.</p>
        <p className={hasUnsavedDraft ? "form-note homepage-editor-draft-status is-unsaved" : "form-note homepage-editor-draft-status"} role="status">
          {hasUnsavedDraft
            ? "Unsaved browser draft detected. The Enabled/Disabled pills below describe this draft, not the live homepage. Save the page to publish these changes."
            : "Showing saved homepage settings. Any edits you make here remain a draft until you save the page."}
        </p>
        <p>Assign published products to the supported homepage placements in display order. Products without a published gallery are cleared automatically. Light and Dark text/button palettes are checked for readable contrast.</p>
      </div>
      <div className="homepage-editor-grid">
        {HOMEPAGE_BLOCK_IDS.map((id) => {
          const block = blocks[id];
          const selectedCategoryItems = id === "categories"
            ? block.categorySlugs.map((slug) => categories.find((category) => category.slug === slug)).filter((category): category is CategoryOption => Boolean(category))
            : [];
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

                {id === "categories" && (
                  <div className="homepage-benefit-editor homepage-category-selection-editor">
                    <div className="homepage-editor-card-row">
                      <h4>Category tiles shown directly below the hero</h4>
                      <span className="admin-status-pill">{selectedCategoryItems.length || 2} selected · max 5</span>
                    </div>
                    <p className="form-note">Choose any active main category or sub-category and set the display order. Leave every option unchecked to keep the automatic TOPS and BOTTOMS tiles. The selection changes only this homepage area; the catalogue hierarchy stays organised under the two fixed main categories.</p>
                    <div className="homepage-category-selection-editor__options">
                      {categories.map((category) => (
                        <label className={"admin-checkbox homepage-category-option" + (category.parentId ? " is-child" : "")} key={category.id}>
                          <input
                            type="checkbox"
                            checked={block.categorySlugs.includes(category.slug)}
                            disabled={!block.categorySlugs.includes(category.slug) && selectedCategoryItems.length >= 5}
                            onChange={(event) => updateCategorySelection(category.slug, event.target.checked)}
                          />
                          <span>{category.parentId ? "↳ " : ""}{category.name}{category.parentName ? " · " + category.parentName : category.parentId ? "" : " · Main category"}</span>
                        </label>
                      ))}
                      {categories.length === 0 && <p className="form-note">No active categories are available. Add or enable categories in Products → Catalogue structure first.</p>}
                    </div>
                    {selectedCategoryItems.length > 0 && (
                      <div className="homepage-category-selection-editor__order">
                        <h4>Tile display order</h4>
                        {selectedCategoryItems.map((category, index) => (
                          <div className="homepage-category-selection-editor__order-row" key={category.id}>
                            <strong>{index + 1}. {category.name}</strong>
                            {category.parentName && <small>{category.parentName}</small>}
                            <div>
                              <button type="button" className="text-action" onClick={() => moveCategorySelection(category.slug, -1)} disabled={index === 0}>Move up</button>
                              <button type="button" className="text-action" onClick={() => moveCategorySelection(category.slug, 1)} disabled={index === selectedCategoryItems.length - 1}>Move down</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="admin-field-help">To create a new sub-category, rename one, or enable/disable it, open <Link href="/admin/products#product-categories">Products → Catalogue structure ↗</Link>. Only active categories can be selected here.</p>
                  </div>
                )}

                {id === "newArrivals" && (
                  <div className="homepage-benefit-editor">
                    <h4>Automatic product selection</h4>
                    <p className="form-note">New Arrivals automatically displays the newest published products that have at least one active, in-stock variant. Sold-out and unpublished products are never promoted here.</p>
                    <label className="admin-field">
                      <span>Number of products to show</span>
                      <select
                        value={String(block.productLimit)}
                        onChange={(event) => update(id, { productLimit: Number(event.target.value) })}
                      >
                        {[4, 6, 8, 10, 12].map((count) => <option key={count} value={count}>{count} products</option>)}
                      </select>
                    </label>
                  </div>
                )}

                {(id === "selectedPieces" || id === "spotlights") && (
                  <div className="homepage-benefit-editor">
                    <div className="homepage-editor-card-row">
                      <h4>{id === "selectedPieces" ? "Products in the Selected Pieces carousel" : "Products in the three homepage spotlights"}</h4>
                    </div>
                    <p className="form-note">
                      {id === "selectedPieces"
                        ? "Choose up to eight published products in display order. Leave all positions empty to show the latest published products automatically."
                        : "Choose up to three published products in display order. Leave all positions empty to show the latest published products automatically."}
                    </p>
                    <div className="admin-form-grid">
                      {Array.from({ length: id === "selectedPieces" ? 8 : 3 }, (_, index) => {
                        const selectedSlug = block.productSlugs[index] ?? "";
                        return (
                          <label className="admin-field" key={index}>
                            <span>{id === "selectedPieces" ? "Carousel position" : "Spotlight position"} {index + 1}</span>
                            <select value={selectedSlug} onChange={(event) => updateProductSlot(id, index, event.target.value)}>
                              <option value="">Automatic / no manual selection</option>
                              {products.map((product) => (
                                <option
                                  key={product.slug}
                                  value={product.slug}
                                  disabled={block.productSlugs.some((slug, slot) => slot !== index && slug === product.slug)}
                                >
                                  {product.title}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </div>
                    {products.length === 0 && <p className="form-note">No published products with real gallery images are available. Publish a product with photography first.</p>}
                  </div>
                )}

                {URL_BLOCKS.has(id) && (
                  <div className="admin-form-grid">
                    {textInput(id, "mediaUrl", "Image URL / Google Drive / Pixabay / Pexels link (optional)")}
                    {textInput(id, "mediaAlt", "Image alternative text")}
                    <label className="admin-field"><span>Or upload section image from your device</span><input name={"homepage_" + id + "_media_file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG/PNG/WebP/AVIF · up to 8 MiB. Choose a file or use the URL field, not both.</small></label>
                    <p className="admin-field-help">Use a direct, downloadable HTTPS image file URL or an individual Google Drive file link shared as Anyone with the link · Viewer. Pixabay/Pexels pages are supported only when they expose a downloadable asset. If a provider returns 403, use its direct CDN file URL or upload the file above. Drive folders are not supported.</p>
                    {id === "productStudio" && (
                      <label className="admin-field">
                        <span>Image overlay text (optional)</span>
                        <input value={block.mediaLabel} maxLength={80} onChange={(event) => update(id, { mediaLabel: event.target.value })} placeholder="Leave empty to hide the image label" />
                        <small>Clear this field and save to remove PRODUCT STUDIO from the homepage image.</small>
                      </label>
                    )}
                    {id === "community" && <>
                      {textInput(id, "videoUrl", "Video URL / Google Drive / Pixabay / Pexels link")}
                      <label className="admin-field"><span>Or upload section video from your device</span><input name={"homepage_" + id + "_video_file"} type="file" accept="video/mp4,video/webm" /><small>MP4/WebM · up to 25 MiB. Choose a file or use the URL field, not both.</small></label>
                      {textInput(id, "posterUrl", "Video poster image URL / Google Drive link")}
                      <label className="admin-field"><span>Or upload video poster from your device</span><input name={"homepage_" + id + "_poster_file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG/PNG/WebP/AVIF · up to 8 MiB.</small></label>
                    </>}
                    {(id === "productStudio" || id === "editorialLeft" || id === "editorialRight") && (
                      <label className="admin-field">
                        <span>{id === "productStudio" ? "Product Studio featured product" : id === "editorialLeft" ? "Editorial left product" : "Editorial right product"}</span>
                        <select value={block.productSlug} onChange={(event) => update(id, { productSlug: event.target.value })}>
                          <option value="">Automatic product selection</option>
                          {products.map((product) => <option key={product.slug} value={product.slug}>{product.title}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                {id === "voucherBanner" && (
                  <div className="admin-form-grid">
                    {textInput(id, "mark", "Brand mark / short label")}
                    {textInput(id, "code", "Voucher code (preview only)")}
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
                    <p className="form-note">{id === "reviews" ? "Only add genuine customer feedback you have permission to publish. Add the customer name as the title, their actual comment as the body, and optional context in the meta field." : "Add customer outfit photographs only with the customer's permission. Use a public HTTPS image URL, an individual Google Drive file shared as Anyone with the link, or a Pixabay/Pexels photo page that exposes a downloadable image. Imported images are copied into Naffeez storage."}</p>
                    {block.cards.map((card, index) => (
                      <div className="homepage-content-card-editor" key={index}>
                        <label className="admin-checkbox"><input type="checkbox" checked={card.enabled} onChange={(event) => updateCard(id, index, { enabled: event.target.checked })} /> Publish card {index + 1}</label>
                        <div className="admin-form-grid">
                          <label className="admin-field"><span>{id === "reviews" ? "Customer name / title" : "Caption / title"}</span><input value={card.title} maxLength={100} onChange={(event) => updateCard(id, index, { title: event.target.value })} /></label>
                          <label className="admin-field"><span>Supporting label / context</span><input value={card.meta} maxLength={100} onChange={(event) => updateCard(id, index, { meta: event.target.value })} /></label>
                          {id === "reviews" && <label className="admin-field homepage-editor-field--wide"><span>Customer comment (genuine review)</span><textarea rows={3} value={card.body} maxLength={1200} onChange={(event) => updateCard(id, index, { body: event.target.value })} /></label>}
                          {id === "customerGallery" && <>
                            <label className="admin-field homepage-editor-field--wide"><span>Customer image URL / Google Drive / Pixabay / Pexels link</span><input value={card.imageUrl} maxLength={2048} onChange={(event) => updateCard(id, index, { imageUrl: event.target.value })} /></label>
                            <label className="admin-field homepage-editor-field--wide"><span>Or upload customer image from your device</span><input name={"homepage_" + id + "_card_" + String(index) + "_image_file"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" /><small>JPEG/PNG/WebP/AVIF · up to 8 MiB. Choose a file or use the URL field, not both.</small></label>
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
                      <small>Colors below 4.5:1 contrast are automatically adjusted to black or white for accessibility.</small>
                    </label>
                    <label className="admin-field">
                      <span>Text color · Dark theme</span>
                      <input type="color" value={block.textColorDark} onChange={(event) => update(id, { textColorDark: event.target.value })} />
                      <small>Colors below 4.5:1 contrast are automatically adjusted to black or white for accessibility.</small>
                    </label>
                    {id === "categories" && <>
                      <label className="admin-field">
                        <span>Category tile text · Light theme</span>
                        <input type="color" value={block.categoryTileTextColorLight} onChange={(event) => update(id, { categoryTileTextColorLight: event.target.value })} />
                        <small>Controls both the category name and the smaller label over each image.</small>
                      </label>
                      <label className="admin-field">
                        <span>Category tile text · Dark theme</span>
                        <input type="color" value={block.categoryTileTextColorDark} onChange={(event) => update(id, { categoryTileTextColorDark: event.target.value })} />
                        <small>Choose a color that contrasts with the dark image overlay.</small>
                      </label>
                      <p className="form-note admin-field--wide">These tile colors are preserved exactly as selected; they are separate from the section heading colors above.</p>
                    </>}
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
