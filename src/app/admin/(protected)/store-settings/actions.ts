"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAdminAudit } from "@/lib/admin/audit";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { HOMEPAGE_BLOCK_IDS } from "@/lib/storefront/homepage-experience";
import { isHeroCampaignUploadWithinLimit } from "@/lib/media/campaign-upload-guards.mjs";
import {
  importStorefrontMediaBatch,
  type StorefrontMediaBatchEntry,
  type StorefrontMediaBatchResult
} from "@/lib/media/import";

const optionalHttpsUrl = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}, "Use a valid HTTPS URL or leave this field empty.");

// Public Drive/Pixabay/Pexels links are imported server-side and verified by file signature.
// The raw input must be HTTPS; the importer rejects unsafe hosts and unsupported file types.
const optionalDirectVideoUrl = optionalHttpsUrl;
const internalPath = z.string().trim().max(160).refine((value) => value.startsWith("/") && !value.startsWith("//"), "Use a path within the Naffeez website.");

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}
function checkbox(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function safeMediaImportReason(error: unknown): string {
  const raw = error instanceof Error ? error.message : "The media file could not be imported.";
  const safe = raw.replace(/https?:\/\/\S+/gi, "the supplied media link").replace(/[\r\n]+/g, " ").trim();
  return safe.slice(0, 220) || "The media file could not be imported. Check its sharing permissions, format and size.";
}

async function savePublicContent(
  actorId: string,
  key: "announcement" | "homepage_campaign" | "social_links" | "homepage_sections" | "category_size_guides" | "homepage_experience" | "store_navigation",
  value: Record<string, unknown>,
  published: boolean
) {
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: before } = await admin.from("storefront_content")
    .select("value_json,is_published")
    .eq("key", key)
    .eq("deployment_environment", environment)
    .maybeSingle();

  const { error } = await admin.from("storefront_content").upsert({
    key,
    deployment_environment: environment,
    value_json: value,
    is_published: published,
    updated_by: actorId,
    updated_at: new Date().toISOString()
  }, { onConflict: "key,deployment_environment" });
  if (error) {
    console.error("[storefront/settings] Content upsert failed", { key, code: error.code });
    throw new Error("The storefront setting could not be saved.");
  }

  await recordAdminAudit({
    actorId,
    action: "storefront_content.update",
    entityType: key,
    before: before ? { value_json: before.value_json, is_published: before.is_published } : null,
    after: { value_json: value, is_published: published }
  });
  revalidatePath("/", "layout");
  const settingsRoute = key === "store_navigation" ? "/admin/store-settings/navigation"
    : key === "homepage_experience" ? "/admin/store-settings/homepage-sections"
      : key === "category_size_guides" ? "/admin/store-settings/size-guides"
        : "/admin/store-settings";
  revalidatePath(settingsRoute);
  revalidatePath("/admin/store-settings");
}

export async function saveStoreNavigation(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("navigation_json") ?? "[]"));
  } catch {
    redirect("/admin/store-settings/navigation?error=navigation");
  }
  const schema = z.array(z.object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
    label: z.string().trim().min(1).max(48),
    href: internalPath,
    enabled: z.boolean(),
    sort_order: z.number().int().min(0).max(1000)
  })).min(1).max(8);
  const parsed = schema.safeParse(raw);
  if (!parsed.success || new Set(parsed.data.map((item) => item.id)).size !== parsed.data.length
    || !parsed.data.some((item) => item.enabled)) {
    redirect("/admin/store-settings/navigation?error=navigation");
  }
  try {
    await savePublicContent(user.id, "store_navigation", {
      items: parsed.data.map((item, index) => ({ ...item, sort_order: (index + 1) * 10 }))
    }, true);
  } catch {
    redirect("/admin/store-settings/navigation?error=save");
  }
  redirect("/admin/store-settings/navigation?updated=navigation");
}

export async function saveAnnouncement(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  const enabled = checkbox(formData, "enabled");
  const parsed = z.object({ text: z.string().trim().max(120) }).safeParse({ text: text(formData, "text") });
  if (!parsed.success || (enabled && parsed.data.text.length < 3)) redirect("/admin/store-settings?error=announcement");
  try {
    await savePublicContent(user.id, "announcement", { text: parsed.data.text, enabled }, true);
  } catch {
    redirect("/admin/store-settings?error=announcement-save");
  }
  redirect("/admin/store-settings?updated=announcement");
}


const campaignSlideSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  name: z.string().trim().min(2).max(80),
  enabled: z.boolean(),
  show_eyebrow: z.boolean(),
  show_headline: z.boolean(),
  show_subheading: z.boolean(),
  show_primary_cta: z.boolean(),
  show_secondary_cta: z.boolean(),
  show_media_note: z.boolean(),
  letter_spacing_eyebrow: z.number().min(-0.1).max(0.5),
  letter_spacing_headline: z.number().min(-0.1).max(0.5),
  letter_spacing_subheading: z.number().min(-0.1).max(0.5),
  letter_spacing_primary_cta: z.number().min(-0.1).max(0.5),
  letter_spacing_secondary_cta: z.number().min(-0.1).max(0.5),
  letter_spacing_media_note: z.number().min(-0.1).max(0.5),
  font_size_eyebrow: z.number().int().min(8).max(28),
  font_size_headline: z.number().int().min(28).max(100),
  font_size_subheading: z.number().int().min(10).max(32),
  font_size_cta: z.number().int().min(9).max(24),
  text_highlights: z.string().max(2000),
  hero_overlay_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  hero_overlay_opacity: z.number().int().min(0).max(100),
  eyebrow: z.string().trim().max(80),
  headline: z.string().trim().max(100),
  subheading: z.string().trim().max(260),
  primary_cta_label: z.string().trim().max(40),
  primary_cta_href: internalPath,
  secondary_cta_label: z.string().trim().max(40),
  secondary_cta_href: internalPath,
  hero_video_url: optionalDirectVideoUrl,
  hero_image_url: optionalHttpsUrl,
  hero_poster_url: optionalHttpsUrl,
  hero_media_alt: z.string().trim().max(240),
  hero_media_note: z.string().trim().max(80)
});

export async function saveHomepageCampaign(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  let rawIds: unknown;
  try {
    rawIds = JSON.parse(String(formData.get("slide_ids") ?? "[]"));
  } catch {
    redirect("/admin/store-settings?error=campaign");
  }
  const idsResult = z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)).min(1).max(12).safeParse(rawIds);
  if (!idsResult.success || new Set(idsResult.data).size !== idsResult.data.length) {
    redirect("/admin/store-settings?error=campaign");
  }

  const slides = idsResult.data.map((id) => {
    const fieldName = (key: string) => "slide_" + id + "_" + key;
    return {
      id,
      name: text(formData, fieldName("name")),
      enabled: checkbox(formData, fieldName("enabled")),
      show_eyebrow: checkbox(formData, fieldName("show_eyebrow")),
      show_headline: checkbox(formData, fieldName("show_headline")),
      show_subheading: checkbox(formData, fieldName("show_subheading")),
      show_primary_cta: checkbox(formData, fieldName("show_primary_cta")),
      show_secondary_cta: checkbox(formData, fieldName("show_secondary_cta")),
      show_media_note: checkbox(formData, fieldName("show_media_note")),
      letter_spacing_eyebrow: Number(formData.get(fieldName("letter_spacing_eyebrow")) ?? 0),
      letter_spacing_headline: Number(formData.get(fieldName("letter_spacing_headline")) ?? 0),
      letter_spacing_subheading: Number(formData.get(fieldName("letter_spacing_subheading")) ?? 0),
      letter_spacing_primary_cta: Number(formData.get(fieldName("letter_spacing_primary_cta")) ?? 0),
      letter_spacing_secondary_cta: Number(formData.get(fieldName("letter_spacing_secondary_cta")) ?? 0),
      letter_spacing_media_note: Number(formData.get(fieldName("letter_spacing_media_note")) ?? 0),
      font_size_eyebrow: Number(formData.get(fieldName("font_size_eyebrow")) ?? 10),
      font_size_headline: Number(formData.get(fieldName("font_size_headline")) ?? 64),
      font_size_subheading: Number(formData.get(fieldName("font_size_subheading")) ?? 16),
      font_size_cta: Number(formData.get(fieldName("font_size_cta")) ?? 12),
      text_highlights: String(formData.get(fieldName("text_highlights")) ?? "").trim(),
      hero_overlay_color: text(formData, fieldName("hero_overlay_color")) || "#000000",
      hero_overlay_opacity: Number(formData.get(fieldName("hero_overlay_opacity")) ?? 16),
      eyebrow: text(formData, fieldName("eyebrow")),
      headline: String(formData.get(fieldName("headline")) ?? "").trim().replace(/\\n/g, "\n"),
      subheading: String(formData.get(fieldName("subheading")) ?? "").trim(),
      primary_cta_label: text(formData, fieldName("primary_cta_label")),
      primary_cta_href: text(formData, fieldName("primary_cta_href")),
      secondary_cta_label: text(formData, fieldName("secondary_cta_label")),
      secondary_cta_href: text(formData, fieldName("secondary_cta_href")),
      hero_video_url: text(formData, fieldName("hero_video_url")),
      hero_image_url: text(formData, fieldName("hero_image_url")),
      hero_poster_url: text(formData, fieldName("hero_poster_url")),
      hero_media_alt: text(formData, fieldName("hero_media_alt")),
      hero_media_note: text(formData, fieldName("hero_media_note"))
    };
  });

  const campaignFiles = idsResult.data.map((id) => {
    const fieldName = (key: string) => "slide_" + id + "_" + key;
    const readFile = (key: string) => {
      const value = formData.get(fieldName(key));
      return value instanceof File && value.size > 0 ? value : undefined;
    };
    return {
      image: readFile("hero_image_file"),
      video: readFile("hero_video_file"),
      poster: readFile("hero_poster_file")
    };
  });

  // Limit combined device uploads so multipart form parsing stays below the configured
  // 50 MiB Server Actions / Proxy buffer ceiling. Public media URLs are not counted.
  if (!isHeroCampaignUploadWithinLimit(campaignFiles)) {
    redirect("/admin/store-settings?error=campaign-upload-size");
  }

  const parsed = z.array(campaignSlideSchema).min(1).max(12).safeParse(slides);
  if (!parsed.success) {
    const invalidVideoUrl = parsed.error.issues.some((issue) => issue.path[issue.path.length - 1] === "hero_video_url");
    redirect(invalidVideoUrl ? "/admin/store-settings?error=campaign-video-url" : "/admin/store-settings?error=campaign");
  }

  const missingMediaIndex = parsed.data.findIndex((slide, index) => slide.enabled
    && !slide.hero_video_url && !slide.hero_image_url
    && !campaignFiles[index].video && !campaignFiles[index].image);
  if (missingMediaIndex >= 0) {
    redirect("/admin/store-settings?error=campaign-media&campaign=" + String(missingMediaIndex + 1));
  }
  const missingPosterIndex = parsed.data.findIndex((slide, index) => slide.enabled
    && (slide.hero_video_url || campaignFiles[index].video)
    && !slide.hero_poster_url && !slide.hero_image_url
    && !campaignFiles[index].poster && !campaignFiles[index].image);
  if (missingPosterIndex >= 0) {
    redirect("/admin/store-settings?error=campaign-poster&campaign=" + String(missingPosterIndex + 1));
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const campaignMediaEntries: StorefrontMediaBatchEntry[] = [];
  parsed.data.forEach((slide, index) => {
    const campaignNumber = index + 1;
    const files = campaignFiles[index];
    if (slide.hero_video_url || files.video) campaignMediaEntries.push({
      key: String(index) + ":video",
      label: "Campaign " + campaignNumber + " · Hero video",
      url: slide.hero_video_url,
      file: files.video,
      expected: "video"
    });
    if (slide.hero_image_url || files.image) campaignMediaEntries.push({
      key: String(index) + ":image",
      label: "Campaign " + campaignNumber + " · Hero image",
      url: slide.hero_image_url,
      file: files.image,
      expected: "image"
    });
    if (slide.hero_poster_url || files.poster) campaignMediaEntries.push({
      key: String(index) + ":poster",
      label: "Campaign " + campaignNumber + " · Video poster",
      url: slide.hero_poster_url,
      file: files.poster,
      expected: "image"
    });
  });

  let importedMediaBatch: StorefrontMediaBatchResult | null = null;
  let importedSlides: typeof parsed.data;
  try {
    importedMediaBatch = await importStorefrontMediaBatch(admin, campaignMediaEntries, environment);
    importedSlides = parsed.data.map((slide, index) => ({
      ...slide,
      hero_video_url: importedMediaBatch?.urls.get(String(index) + ":video") ?? "",
      hero_image_url: importedMediaBatch?.urls.get(String(index) + ":image") ?? "",
      hero_poster_url: importedMediaBatch?.urls.get(String(index) + ":poster") ?? ""
    }));
  } catch (error) {
    const reason = safeMediaImportReason(error);
    redirect("/admin/store-settings?error=campaign-media-import&mediaReason=" + encodeURIComponent(reason));
  }

  try {
    await savePublicContent(user.id, "homepage_campaign", { slides: importedSlides }, checkbox(formData, "published"));
  } catch {
    await importedMediaBatch?.cleanup().catch(() => undefined);
    redirect("/admin/store-settings?error=campaign-save");
  }
  redirect("/admin/store-settings?updated=campaign");
}


export async function saveHomepageExperience(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  let rawBlocks: unknown;
  try {
    rawBlocks = JSON.parse(String(formData.get("homepage_blocks_json") ?? "{}"));
  } catch {
    redirect("/admin/store-settings/homepage-sections?error=homepage-experience");
  }

  const benefitItemSchema = z.object({
    enabled: z.boolean(),
    title: z.string().trim().max(100),
    body: z.string().trim().max(180)
  });
  const homepageCardSchema = z.object({
    enabled: z.boolean(),
    title: z.string().trim().max(100),
    body: z.string().trim().max(1200),
    imageUrl: optionalHttpsUrl,
    imageAlt: z.string().trim().max(240),
    href: z.string().trim().max(160).refine((value) => !value || (value.startsWith("/") && !value.startsWith("//")), "Use an internal Naffeez path."),
    meta: z.string().trim().max(100)
  });
  const homepageTickerItemSchema = z.object({
    enabled: z.boolean(),
    text: z.string().trim().max(120),
    href: z.string().trim().max(160).refine((value) => value.startsWith("/") && !value.startsWith("//"), "Use an internal Naffeez path.")
  });
  const homepageBlockSchema = z.object({
    enabled: z.boolean(),
    showEyebrow: z.boolean(),
    eyebrow: z.string().trim().max(100),
    showTitle: z.boolean(),
    title: z.string().trim().max(180),
    showBody: z.boolean(),
    body: z.string().trim().max(1200),
    showCta: z.boolean(),
    ctaLabel: z.string().trim().max(60),
    ctaHref: z.string().trim().max(160).refine((value) => !value || (value.startsWith("/") && !value.startsWith("//")), "Use a path within the Naffeez website."),
    showMedia: z.boolean(),
    mediaUrl: optionalHttpsUrl,
    mediaAlt: z.string().trim().max(240),
    mediaLabel: z.string().trim().max(80),
    videoUrl: optionalDirectVideoUrl,
    posterUrl: optionalHttpsUrl,
    productSlug: z.string().trim().max(120).regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    productSlugs: z.array(z.string().trim().max(120).regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/)).max(8),
    categorySlugs: z.array(z.string().trim().max(120).regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/)).max(5),
    mark: z.string().trim().max(12),
    code: z.string().trim().max(32).regex(/^[A-Za-z0-9_-]*$/),
    finePrint: z.string().trim().max(240),
    showFinePrint: z.boolean(),
    textAlign: z.enum(["left", "center", "right"]),
    backgroundEnabled: z.boolean(),
    backgroundScope: z.enum(["section", "text"]),
    backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    textColorLight: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    textColorDark: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    categoryTileTextColorLight: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    categoryTileTextColorDark: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    buttonBgLight: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    buttonTextLight: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    buttonBgDark: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    buttonTextDark: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    eyebrowFontSize: z.number().int().min(8).max(80),
    titleFontSize: z.number().int().min(8).max(80),
    bodyFontSize: z.number().int().min(8).max(80),
    ctaFontSize: z.number().int().min(8).max(80),
    marginTopPx: z.number().int().min(0).max(160),
    marginBottomPx: z.number().int().min(0).max(160),
    productLimit: z.number().int().min(4).max(12),
    cards: z.array(homepageCardSchema).max(10),
    tickerItems: z.array(homepageTickerItemSchema).max(12),
    items: z.array(benefitItemSchema).max(4)
  });

  const parsed = z.record(z.string(), homepageBlockSchema).safeParse(rawBlocks);
  const keys = parsed.success ? Object.keys(parsed.data).sort() : [];
  const expectedKeys = [...HOMEPAGE_BLOCK_IDS].sort();
  const completeBlockSet = keys.length === expectedKeys.length && keys.every((key, index) => key === expectedKeys[index]);

  const featuredSlugs = parsed.success && completeBlockSet
    ? parsed.data.spotlights.productSlugs.filter(Boolean)
    : [];
  const validSlugs = z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).max(3).safeParse(featuredSlugs);
  const validProductPlacements = parsed.success && completeBlockSet && Object.entries(parsed.data).every(([id, block]) => {
    const selected = block.productSlugs.filter(Boolean);
    const limit = id === "selectedPieces" ? 8 : id === "spotlights" ? 3 : 0;
    return selected.length <= limit && new Set(selected).size === selected.length;
  });
  const validCategoryPlacements = parsed.success && completeBlockSet
    && parsed.data.categories.categorySlugs.length <= 5
    && new Set(parsed.data.categories.categorySlugs).size === parsed.data.categories.categorySlugs.length;

  if (!parsed.success || !completeBlockSet || !validSlugs.success || !validProductPlacements || !validCategoryPlacements) {
    redirect("/admin/store-settings/homepage-sections?error=homepage-experience");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const requestedProductSlugs = Array.from(new Set(
    Object.values(parsed.data).flatMap((block) => [...block.productSlugs, block.productSlug].filter(Boolean))
  ));
  const requestedCategorySlugs = parsed.data.categories.categorySlugs;
  let validCategorySlugs = new Set<string>();
  let cleanedCategorySelections = false;
  if (requestedCategorySlugs.length) {
    const { data: availableCategories, error: categoryError } = await admin
      .from("categories")
      .select("slug")
      .eq("deployment_environment", environment)
      .eq("is_active", true)
      .in("slug", requestedCategorySlugs);
    if (categoryError) redirect("/admin/store-settings/homepage-sections?error=homepage-categories-query");
    validCategorySlugs = new Set((availableCategories || []).map((category) => category.slug));
    cleanedCategorySelections = requestedCategorySlugs.some((slug) => !validCategorySlugs.has(slug));
  }
  let validProductSlugs = new Set<string>();
  let cleanedProductReferences = false;
  if (requestedProductSlugs.length) {
    const { data: availableProducts, error: productError } = await admin
      .from("products")
      .select("slug,product_media(storage_path)")
      .eq("deployment_environment", environment)
      .eq("status", "published")
      .not("slug", "like", "sample-%")
      .in("slug", requestedProductSlugs);
    if (productError) redirect("/admin/store-settings/homepage-sections?error=homepage-products-query");
    validProductSlugs = new Set((availableProducts || [])
      .filter((product) => Array.isArray(product.product_media) && product.product_media.some((media) => {
        const path = typeof media.storage_path === "string" ? media.storage_path : "";
        if (!path) return false;
        if (!path.startsWith("https://")) return true;
        try {
          const host = new URL(path).hostname.toLowerCase();
          return !["unsplash.com", "pixabay.com", "pexels.com"].some((domain) => host === domain || host.endsWith("." + domain));
        } catch {
          return false;
        }
      }))
      .map((product) => product.slug));
    cleanedProductReferences = requestedProductSlugs.some((slug) => !validProductSlugs.has(slug));
  }
  // Keep valid placements and clear only stale, unpublished or media-less product references.
  const cleanedBlocks = Object.fromEntries(Object.entries(parsed.data).map(([id, block]) => [
    id,
    {
      ...block,
      categorySlugs: id === "categories" ? block.categorySlugs.filter((slug) => validCategorySlugs.has(slug)) : [],
      productSlug: block.productSlug && validProductSlugs.has(block.productSlug) ? block.productSlug : "",
      productSlugs: block.productSlugs.map((slug) => slug && validProductSlugs.has(slug) ? slug : "")
    }
  ])) as typeof parsed.data;

  const homepageMediaEntries: StorefrontMediaBatchEntry[] = [];
  const readMediaFile = (name: string) => {
    const value = formData.get(name);
    return value instanceof File && value.size > 0 ? value : undefined;
  };
  for (const [id, block] of Object.entries(cleanedBlocks)) {
    const mediaFile = readMediaFile("homepage_" + id + "_media_file");
    if (block.mediaUrl || mediaFile) homepageMediaEntries.push({
      key: id + ":media",
      label: "Homepage section " + id + " · image",
      url: block.mediaUrl,
      file: mediaFile,
      expected: "image"
    });
    const videoFile = readMediaFile("homepage_" + id + "_video_file");
    if (block.videoUrl || videoFile) homepageMediaEntries.push({
      key: id + ":video",
      label: "Homepage section " + id + " · video",
      url: block.videoUrl,
      file: videoFile,
      expected: "video"
    });
    const posterFile = readMediaFile("homepage_" + id + "_poster_file");
    if (block.posterUrl || posterFile) homepageMediaEntries.push({
      key: id + ":poster",
      label: "Homepage section " + id + " · video poster",
      url: block.posterUrl,
      file: posterFile,
      expected: "image"
    });
    block.cards.forEach((card, index) => {
      const cardFile = readMediaFile("homepage_" + id + "_card_" + String(index) + "_image_file");
      if (card.imageUrl || cardFile) homepageMediaEntries.push({
        key: id + ":card:" + String(index) + ":image",
        label: "Homepage section " + id + " · card " + String(index + 1) + " image",
        url: card.imageUrl,
        file: cardFile,
        expected: "image"
      });
    });
  }

  let homepageMediaBatch: StorefrontMediaBatchResult | null = null;
  let importedBlocks: typeof parsed.data;
  try {
    homepageMediaBatch = await importStorefrontMediaBatch(admin, homepageMediaEntries, environment);
    importedBlocks = Object.fromEntries(Object.entries(cleanedBlocks).map(([id, block]) => [
      id,
      {
        ...block,
        mediaUrl: homepageMediaBatch?.urls.get(id + ":media") ?? "",
        videoUrl: homepageMediaBatch?.urls.get(id + ":video") ?? "",
        posterUrl: homepageMediaBatch?.urls.get(id + ":poster") ?? "",
        cards: block.cards.map((card, index) => ({
          ...card,
          imageUrl: homepageMediaBatch?.urls.get(id + ":card:" + String(index) + ":image") ?? ""
        }))
      }
    ])) as typeof parsed.data;
  } catch (error) {
    const reason = safeMediaImportReason(error);
    redirect("/admin/store-settings/homepage-sections?error=homepage-media-import&mediaReason=" + encodeURIComponent(reason));
  }

  const normalizedBlocks = Object.fromEntries(Object.entries(importedBlocks).map(([id, block]) => [
    id,
    { ...block, productSlugs: block.productSlugs.filter(Boolean) }
  ]));
  const value = { blocks: normalizedBlocks, featured_product_slugs: cleanedBlocks.spotlights.productSlugs.filter(Boolean) };
  try {
    await savePublicContent(user.id, "homepage_experience", value, checkbox(formData, "published"));
  } catch {
    await homepageMediaBatch?.cleanup().catch(() => undefined);
    redirect("/admin/store-settings/homepage-sections?error=homepage-save");
  }
  redirect("/admin/store-settings/homepage-sections?updated=homepage-experience"
    + (cleanedProductReferences ? "&products-cleaned=1" : "")
    + (cleanedCategorySelections ? "&categories-cleaned=1" : ""));
}

export async function saveCategorySizeGuides(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: categories } = await admin.from("categories")
    .select("id,name,slug,parent_id")
    .eq("deployment_environment", environment)
    .not("parent_id", "is", null)
    .order("sort_order", { ascending: true });
  if (!categories?.length) redirect("/admin/store-settings/size-guides?error=size-guide");

  const rows = categories.map((category) => ({
    slug: category.slug,
    enabled: checkbox(formData, "guide_" + category.slug + "_enabled"),
    title: text(formData, "guide_" + category.slug + "_title"),
    note: text(formData, "guide_" + category.slug + "_note"),
    chart: String(formData.get("guide_" + category.slug + "_chart") ?? "").trim(),
    diagram_url: text(formData, "guide_" + category.slug + "_diagram_url"),
    measurement_guide: text(formData, "guide_" + category.slug + "_measurement_guide"),
    is_sample: checkbox(formData, "guide_" + category.slug + "_sample")
  }));
  const schema = z.array(z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    enabled: z.boolean(),
    title: z.string().trim().min(2).max(120),
    note: z.string().max(500),
    chart: z.string().max(6000),
    diagram_url: optionalHttpsUrl,
    measurement_guide: z.string().max(2000),
    is_sample: z.boolean()
  })).max(100);
  const parsed = schema.safeParse(rows);
  const hasCompleteChart = (chart: string) => {
    const rows = chart.split(/\r?\n/).map((line) => line.split("|").map((cell) => cell.trim())).filter((row) => row.some(Boolean));
    if (rows.length < 2 || rows[0].length < 2) return false;
    const columnCount = rows[0].length;
    return rows.slice(1).every((row) => row.length === columnCount && row.every((cell) => cell.length > 0));
  };
  if (!parsed.success || parsed.data.some((guide) => guide.enabled && !hasCompleteChart(guide.chart))) {
    redirect("/admin/store-settings/size-guides?error=size-guide");
  }

  const guideMediaEntries: StorefrontMediaBatchEntry[] = parsed.data.flatMap((guide) => {
    const value = formData.get("guide_" + guide.slug + "_diagram_file");
    const file = value instanceof File && value.size > 0 ? value : undefined;
    if (!guide.diagram_url && !file) return [];
    return [{
      key: guide.slug + ":diagram",
      label: "Size guide " + guide.slug + " · measurement diagram",
      url: guide.diagram_url,
      file,
      expected: "image" as const
    }];
  });

  const { data: previousContent } = await admin.from("storefront_content")
    .select("value_json")
    .eq("key", "category_size_guides")
    .eq("deployment_environment", environment)
    .maybeSingle();
  const previousValue = previousContent?.value_json && typeof previousContent.value_json === "object"
    && !Array.isArray(previousContent.value_json)
    ? previousContent.value_json as Record<string, unknown>
    : {};
  const previousGuides = previousValue.guides && typeof previousValue.guides === "object"
    && !Array.isArray(previousValue.guides)
    ? previousValue.guides as Record<string, unknown>
    : {};
  let guideMediaBatch: StorefrontMediaBatchResult | null = null;
  let importedGuides: typeof parsed.data;
  try {
    guideMediaBatch = await importStorefrontMediaBatch(admin, guideMediaEntries, environment, "size-guides");
    importedGuides = parsed.data.map((guide) => ({
      ...guide,
      diagram_url: guideMediaBatch?.urls.get(guide.slug + ":diagram") ?? ""
    }));
  } catch (error) {
    const reason = safeMediaImportReason(error);
    redirect("/admin/store-settings/size-guides?error=size-guide-media&mediaReason=" + encodeURIComponent(reason));
  }

  const guides = {
    ...previousGuides,
    ...Object.fromEntries(importedGuides.map(({ slug, ...guide }) => [slug, guide]))
  };
  try {
    await savePublicContent(user.id, "category_size_guides", { guides }, true);
  } catch {
    await guideMediaBatch?.cleanup().catch(() => undefined);
    redirect("/admin/store-settings/size-guides?error=size-guide-save");
  }
  redirect("/admin/store-settings/size-guides?updated=size-guides");
}

export async function saveCustomSizeGuide(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  const slug = text(formData, "custom_slug");
  const title = text(formData, "custom_title");
  const categorySlug = text(formData, "custom_category_slug");
  const note = text(formData, "custom_note");
  const chart = String(formData.get("custom_chart") ?? "").trim();
  const diagramUrl = text(formData, "custom_diagram_url");
  const measurementGuide = text(formData, "custom_measurement_guide");
  const enabled = checkbox(formData, "custom_enabled");
  const isSample = checkbox(formData, "custom_sample");
  const parsed = z.object({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(2).max(120),
    title: z.string().trim().min(2).max(120),
    categorySlug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(2).max(120),
    note: z.string().max(500),
    chart: z.string().min(1).max(6000),
    diagramUrl: optionalHttpsUrl,
    measurementGuide: z.string().max(2000),
    enabled: z.boolean(),
    isSample: z.boolean()
  }).safeParse({ slug, title, categorySlug, note, chart, diagramUrl, measurementGuide, enabled, isSample });
  const hasCompleteChart = (value: string) => {
    const rows = value.split(/\\r?\\n/).map((line) => line.split("|").map((cell) => cell.trim())).filter((row) => row.some(Boolean));
    if (rows.length < 2 || rows[0].length < 2) return false;
    const width = rows[0].length;
    return rows.slice(1).every((row) => row.length === width && row.every((cell) => cell.length > 0));
  };
  if (!parsed.success || !hasCompleteChart(chart)) {
    redirect("/admin/store-settings/size-guides?error=custom-size-guide");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const [{ data: category }, { data: allCategories }, { data: previousContent }] = await Promise.all([
    admin.from("categories").select("id,name,slug,parent_id,is_active")
      .eq("slug", parsed.data.categorySlug)
      .eq("deployment_environment", environment)
      .maybeSingle(),
    admin.from("categories").select("id,name,slug,parent_id,is_active")
      .eq("deployment_environment", environment),
    admin.from("storefront_content").select("value_json").eq("key", "category_size_guides")
      .eq("deployment_environment", environment).maybeSingle()
  ]);
  if (!category || !category.is_active || !category.parent_id) {
    redirect("/admin/store-settings/size-guides?error=custom-size-guide-category");
  }
  const parent = (allCategories || []).find((item) => item.id === category.parent_id);
  if (!parent || !["tops", "bottoms"].includes(parent.slug)) {
    redirect("/admin/store-settings/size-guides?error=custom-size-guide-category");
  }
  const { data: slugCollision } = await admin.from("categories").select("id")
    .eq("slug", parsed.data.slug).eq("deployment_environment", environment).maybeSingle();
  if (slugCollision) redirect("/admin/store-settings/size-guides?error=custom-size-guide-slug");

  const previousValue = previousContent?.value_json && typeof previousContent.value_json === "object"
    && !Array.isArray(previousContent.value_json) ? previousContent.value_json as Record<string, unknown> : {};
  const previousGuides = previousValue.guides && typeof previousValue.guides === "object"
    && !Array.isArray(previousValue.guides) ? previousValue.guides as Record<string, unknown> : {};

  const existingGuide = previousGuides[parsed.data.slug] && typeof previousGuides[parsed.data.slug] === "object"
    && !Array.isArray(previousGuides[parsed.data.slug])
    ? previousGuides[parsed.data.slug] as Record<string, unknown>
    : {};
  const fileValue = formData.get("custom_diagram_file");
  const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : undefined;
  const mediaEntries: StorefrontMediaBatchEntry[] = parsed.data.diagramUrl || file ? [{
    key: parsed.data.slug + ":diagram",
    label: "Custom size guide " + parsed.data.slug + " · measurement diagram",
    url: parsed.data.diagramUrl,
    file,
    expected: "image"
  }] : [];
  let mediaBatch: StorefrontMediaBatchResult | null = null;
  let diagram_url = parsed.data.diagramUrl || String(existingGuide.diagram_url || "");
  try {
    if (mediaEntries.length) {
      mediaBatch = await importStorefrontMediaBatch(admin, mediaEntries, environment, "size-guides");
      diagram_url = mediaBatch.urls.get(parsed.data.slug + ":diagram") ?? "";
    }
  } catch (error) {
    const reason = safeMediaImportReason(error);
    redirect("/admin/store-settings/size-guides?error=size-guide-media&mediaReason=" + encodeURIComponent(reason));
  }

  const guide = {
    title: parsed.data.title,
    group: parent.slug,
    category_slug: category.slug,
    category_name: category.name,
    enabled: parsed.data.enabled,
    note: parsed.data.note,
    chart: parsed.data.chart,
    diagram_url,
    measurement_guide: parsed.data.measurementGuide,
    is_sample: parsed.data.isSample,
    custom: true
  };
  try {
    await savePublicContent(user.id, "category_size_guides", {
      ...previousValue,
      guides: { ...previousGuides, [parsed.data.slug]: guide }
    }, true);
  } catch {
    await mediaBatch?.cleanup().catch(() => undefined);
    redirect("/admin/store-settings/size-guides?error=save");
  }
  await recordAdminAudit({
    actorId: user.id,
    action: "storefront_content.custom_size_guide",
    entityType: "category_size_guides",
    after: { slug: parsed.data.slug, ...guide }
  });
  redirect("/admin/store-settings/size-guides?updated=custom-size-guide");
}

export async function deleteCustomSizeGuide(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  const slug = text(formData, "custom_slug");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    redirect("/admin/store-settings/size-guides?error=custom-size-guide");
  }

  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const [{ data: previousContent }, { count: assignedCount }] = await Promise.all([
    admin.from("storefront_content").select("value_json")
      .eq("key", "category_size_guides").eq("deployment_environment", environment).maybeSingle(),
    admin.from("products").select("id", { count: "exact", head: true })
      .eq("deployment_environment", environment).eq("size_guide_slug", slug)
  ]);
  const previousValue = previousContent?.value_json && typeof previousContent.value_json === "object"
    && !Array.isArray(previousContent.value_json) ? previousContent.value_json as Record<string, unknown> : {};
  const previousGuides = previousValue.guides && typeof previousValue.guides === "object"
    && !Array.isArray(previousValue.guides) ? previousValue.guides as Record<string, unknown> : {};
  const existing = previousGuides[slug];
  if (!existing || typeof existing !== "object" || Array.isArray(existing)
    || (existing as Record<string, unknown>).custom !== true) {
    redirect("/admin/store-settings/size-guides?error=custom-size-guide-missing");
  }
  if ((assignedCount || 0) > 0) {
    redirect("/admin/store-settings/size-guides?error=custom-size-guide-in-use");
  }

  const nextGuides = { ...previousGuides };
  delete nextGuides[slug];
  try {
    await savePublicContent(user.id, "category_size_guides", {
      ...previousValue,
      guides: nextGuides
    }, true);
  } catch {
    redirect("/admin/store-settings/size-guides?error=save");
  }
  await recordAdminAudit({
    actorId: user.id,
    action: "storefront_content.custom_size_guide.delete",
    entityType: "category_size_guides",
    before: { slug, guide: existing },
    after: { slug, removed: true }
  });
  redirect("/admin/store-settings/size-guides?updated=custom-size-guide-removed");
}

export async function saveSocialLinks(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  const platforms = ["instagram", "facebook", "tiktok", "threads"] as const;
  const links = platforms.map((platform, index) => ({
    platform,
    url: text(formData, platform + "_url"),
    enabled: checkbox(formData, platform + "_enabled"),
    sort_order: index + 1
  }));
  const schema = z.array(z.object({
    platform: z.enum(platforms),
    url: optionalHttpsUrl,
    enabled: z.boolean(),
    sort_order: z.number().int()
  }));
  const parsed = schema.safeParse(links);
  if (!parsed.success || parsed.data.some((link) => link.enabled && !link.url)) {
    redirect("/admin/store-settings?error=socials");
  }
  try {
    await savePublicContent(user.id, "social_links", { links: parsed.data }, checkbox(formData, "published"));
  } catch {
    redirect("/admin/store-settings?error=save");
  }
  redirect("/admin/store-settings?updated=socials");
}

export async function saveHomepageSections(formData: FormData) {
  const { user } = await requireAdminPermission("storefront.manage");
  const value = {
    show_categories: checkbox(formData, "show_categories"),
    show_featured_products: checkbox(formData, "show_featured_products"),
    show_product_studio: checkbox(formData, "show_product_studio"),
    show_journal: checkbox(formData, "show_journal")
  };
  try {
    await savePublicContent(user.id, "homepage_sections", value, true);
  } catch {
    redirect("/admin/store-settings?error=save");
  }
  redirect("/admin/store-settings?updated=sections");
}

export async function savePrivateStoreProfile(formData: FormData) {
  const { user } = await requireAdminPermission("store_settings.manage");
  const schema = z.object({
    store_name: z.string().trim().min(2).max(120),
    support_email: z.union([z.string().email().max(254), z.literal("")]),
    support_phone: z.string().trim().max(30),
    whatsapp_number: z.string().trim().max(30),
    address: z.string().trim().max(500),
    maps_url: optionalHttpsUrl,
    opening_hours: z.string().trim().max(1000),
    legal_business_name: z.string().trim().max(160),
    business_registration_number: z.string().trim().max(100),
    tax_registration_number: z.string().trim().max(100),
    invoice_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,16}$/)
  });
  const parsed = schema.safeParse({
    store_name: text(formData, "store_name"),
    support_email: text(formData, "support_email"),
    support_phone: text(formData, "support_phone"),
    whatsapp_number: text(formData, "whatsapp_number"),
    address: text(formData, "address"),
    maps_url: text(formData, "maps_url"),
    opening_hours: text(formData, "opening_hours"),
    legal_business_name: text(formData, "legal_business_name"),
    business_registration_number: text(formData, "business_registration_number"),
    tax_registration_number: text(formData, "tax_registration_number"),
    invoice_prefix: text(formData, "invoice_prefix") || "NAF"
  });
  if (!parsed.success) redirect("/admin/store-settings/identity?error=profile");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_upsert_private_store_setting_for_environment", {
    p_actor_id: user.id,
    p_environment: environment,
    p_key: "store_profile",
    p_value: parsed.data
  });
  if (error) redirect("/admin/store-settings/identity?error=private");
  revalidatePath("/admin/store-settings/identity");
  redirect("/admin/store-settings/identity?updated=private-profile");
}

export async function savePrivateDeliveryPolicies(formData: FormData) {
  const { user } = await requireAdminPermission("store_settings.manage");
  const parsed = z.object({
    delivery_coverage: z.string().trim().max(2000),
    delivery_charges: z.string().trim().max(1200),
    delivery_estimate: z.string().trim().max(400),
    shipping_policy: z.string().trim().max(5000),
    cancellation_policy: z.string().trim().max(4000),
    exchange_return_policy: z.string().trim().max(5000),
    cod_rules: z.string().trim().max(2000)
  }).safeParse({
    delivery_coverage: text(formData, "delivery_coverage"),
    delivery_charges: text(formData, "delivery_charges"),
    delivery_estimate: text(formData, "delivery_estimate"),
    shipping_policy: text(formData, "shipping_policy"),
    cancellation_policy: text(formData, "cancellation_policy"),
    exchange_return_policy: text(formData, "exchange_return_policy"),
    cod_rules: text(formData, "cod_rules")
  });
  if (!parsed.success) redirect("/admin/store-settings/delivery?error=policies");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_upsert_private_store_setting_for_environment", {
    p_actor_id: user.id,
    p_environment: environment,
    p_key: "delivery_policies",
    p_value: parsed.data
  });
  if (error) redirect("/admin/store-settings/delivery?error=private");
  revalidatePath("/admin/store-settings/delivery");
  redirect("/admin/store-settings/delivery?updated=policies");
}

export async function savePrivatePaymentInstructions(formData: FormData) {
  const { user } = await requireAdminPermission("store_settings.manage");
  const parsed = z.object({
    cod_enabled: z.boolean(),
    bank_account_title: z.string().trim().max(120),
    bank_name: z.string().trim().max(120),
    bank_account_reference: z.string().trim().max(120),
    easypaisa_account_title: z.string().trim().max(120),
    easypaisa_number: z.string().trim().max(40),
    payment_instructions: z.string().trim().max(3000)
  }).safeParse({
    cod_enabled: checkbox(formData, "cod_enabled"),
    bank_account_title: text(formData, "bank_account_title"),
    bank_name: text(formData, "bank_name"),
    bank_account_reference: text(formData, "bank_account_reference"),
    easypaisa_account_title: text(formData, "easypaisa_account_title"),
    easypaisa_number: text(formData, "easypaisa_number"),
    payment_instructions: text(formData, "payment_instructions")
  });
  if (!parsed.success) redirect("/admin/store-settings/payments?error=payments");
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { error } = await admin.rpc("admin_upsert_private_store_setting_for_environment", {
    p_actor_id: user.id,
    p_environment: environment,
    p_key: "payment_instructions",
    p_value: parsed.data
  });
  if (error) redirect("/admin/store-settings/payments?error=private");
  revalidatePath("/admin/store-settings/payments");
  redirect("/admin/store-settings/payments?updated=payments");
}
