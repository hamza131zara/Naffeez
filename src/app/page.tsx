import Link from "next/link";
import Image from "next/image";
import { ProductCarousel } from "@/components/product-carousel";
import { getPublishedProducts, getActiveCategories } from "@/lib/catalog/queries";
import { StoreIcon } from "@/components/store-icon";
import { getPublishedStorefrontContent, safePublicHttpsUrl, safePublicVideoUrl } from "@/lib/storefront/content";
import { getPublishedJournalArticles } from "@/lib/journal/queries";
import { HeroCampaignCarousel, type HeroCampaignSlide } from "@/components/hero-campaign-carousel";
import { HomepageCommunityVideo } from "@/components/homepage-community-video";
import { normalizeHomepageBlocks, type HomepageBlock } from "@/lib/storefront/homepage-experience";
import type { CSSProperties } from "react";

export default async function HomePage() {
  const [catalog, campaign, sections, journalArticles, activeCategories, experienceContent] = await Promise.all([
    getPublishedProducts({ limit: 24, mediaLimit: 2 }),
    getPublishedStorefrontContent("homepage_campaign", {
      slides: [] as unknown[],
      eyebrow: "THE NAFFEEZ EDIT · MODERN MENSWEAR",
      headline: "Modern layers.\nTimeless style.",
      subheading: "A considered edit of everyday menswear — from casual layers to tailored essentials.",
      primary_cta_label: "Explore the collection",
      primary_cta_href: "/shop",
      secondary_cta_label: "Discover Naffeez",
      secondary_cta_href: "/shop",
      hero_image_url: process.env.NEXT_PUBLIC_HERO_IMAGE_URL || "",
      hero_video_url: process.env.NEXT_PUBLIC_HERO_VIDEO_URL || "",
      hero_poster_url: process.env.NEXT_PUBLIC_HERO_POSTER_URL || "",
      hero_media_alt: "Naffeez seasonal menswear campaign",
      hero_media_note: "01 / THE SEASONAL EDIT"
    }),
    getPublishedStorefrontContent("homepage_sections", {
      show_categories: true,
      show_featured_products: true,
      show_product_studio: true,
      show_journal: true
    }),
    getPublishedJournalArticles(3),
    getActiveCategories(),
    getPublishedStorefrontContent("homepage_experience", {
      community_enabled: true,
      offers_enabled: true,
      spotlight_enabled: true,
      editorial_enabled: true,
      featured_product_slugs: [] as string[]
    })
  ]);

  const homeBlocks = normalizeHomepageBlocks(experienceContent, sections);
  const rootCategories = activeCategories.filter((category) => !category.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const configuredCategoryCards = homeBlocks.categories.categorySlugs
    .map((slug) => activeCategories.find((category) => category.slug === slug))
    .filter((category): category is (typeof activeCategories)[number] => Boolean(category));
  const homepageTileCategories = configuredCategoryCards.length ? configuredCategoryCards : rootCategories;
  const categoryCards = homepageTileCategories.slice(0, 5).map((category) => {
    const matchingCategoryIds = category.parentId
      ? new Set([category.id])
      : new Set(activeCategories.filter((item) => item.parentId === category.id).map((item) => item.id));
    const categoryProduct = catalog.products.find((product) => product.categoryId && matchingCategoryIds.has(product.categoryId) && product.images[0]);
    const parentCategory = category.parentId
      ? activeCategories.find((item) => item.id === category.parentId)
      : null;
    return {
      slug: category.slug,
      label: category.name.toUpperCase(),
      group: parentCategory?.name.toUpperCase()
        || (category.slug === "tops" ? "UPPER BODY" : category.slug === "bottoms" ? "LOWER BODY" : "COLLECTION"),
      image: categoryProduct?.images[0] ?? null
    };
  });
  const categoryGridClass = "category-grid category-grid--count-" + Math.max(1, Math.min(5, categoryCards.length));
  const categoryImageSizes = categoryCards.length === 4
    ? "(max-width: 767px) 50vw, 25vw"
    : categoryCards.length === 5
      ? "(max-width: 767px) 50vw, 20vw"
      : "(max-width: 767px) 50vw, " + Math.round(100 / Math.max(1, categoryCards.length)) + "vw";
  const selectedPieceSlugs = homeBlocks.selectedPieces.productSlugs.filter(Boolean);
  const availableCatalogProducts = catalog.products.filter((product) =>
    product.variants.some((variant) => variant.isActive && variant.availableQuantity > 0)
  );
  const selectedInStockProducts = selectedPieceSlugs
    .map((slug) => catalog.products.find((product) => product.slug === slug))
    .filter((product): product is (typeof catalog.products)[number] =>
      Boolean(product && product.variants.some((variant) => variant.isActive && variant.availableQuantity > 0))
    );
  const selectedPieceProducts = [
    ...selectedInStockProducts,
    ...availableCatalogProducts.filter((product) =>
      !selectedInStockProducts.some((selected) => selected.id === product.id)
    )
  ].slice(0, 8);
  const newArrivalProducts = availableCatalogProducts.slice(0, homeBlocks.newArrivals.productLimit);
  const featuredSlugs = homeBlocks.spotlights.productSlugs.filter(Boolean);
  const spotlightProducts = (featuredSlugs.length
    ? featuredSlugs.map((slug) => catalog.products.find((product) => product.slug === slug)).filter((product): product is (typeof catalog.products)[number] => Boolean(product))
    : catalog.products.slice(0, 3)).slice(0, 3);
  const studioProduct = homeBlocks.productStudio.productSlug
    ? catalog.products.find((product) => product.slug === homeBlocks.productStudio.productSlug) ?? null
    : catalog.products.find((product) => product.images[0]) ?? null;
  const editorialLeftProduct = homeBlocks.editorialLeft.productSlug
    ? catalog.products.find((product) => product.slug === homeBlocks.editorialLeft.productSlug) ?? null
    : catalog.products[0] ?? null;
  const editorialRightProduct = homeBlocks.editorialRight.productSlug
    ? catalog.products.find((product) => product.slug === homeBlocks.editorialRight.productSlug && product.id !== editorialLeftProduct?.id) ?? null
    : catalog.products.find((product) => product.id !== editorialLeftProduct?.id) ?? editorialLeftProduct;
  const blockHref = (value: string, fallback: string) => value.startsWith("/") && !value.startsWith("//") ? value : fallback;
  const blockThemeStyle = (block: HomepageBlock) => ({
    "--homepage-text-light": block.textColorLight,
    "--homepage-text-dark": block.textColorDark,
    "--homepage-category-tile-text-light": block.categoryTileTextColorLight,
    "--homepage-category-tile-text-dark": block.categoryTileTextColorDark,
    "--homepage-button-bg-light": block.buttonBgLight,
    "--homepage-button-text-light": block.buttonTextLight,
    "--homepage-button-bg-dark": block.buttonBgDark,
    "--homepage-button-text-dark": block.buttonTextDark,
    "--homepage-font-eyebrow": block.eyebrowFontSize + "px",
    "--homepage-font-title": block.titleFontSize + "px",
    "--homepage-font-body": block.bodyFontSize + "px",
    "--homepage-font-cta": block.ctaFontSize + "px"
  });
  const blockSectionStyle = (block: HomepageBlock): CSSProperties => ({
    marginTop: block.marginTopPx + "px",
    marginBottom: block.marginBottomPx + "px",
    textAlign: block.textAlign,
    ...blockThemeStyle(block),
    ...(block.backgroundEnabled && block.backgroundScope === "section"
      ? { backgroundColor: block.backgroundColor }
      : {})
  } as CSSProperties);
  const blockCopyLayoutStyle = (block: HomepageBlock): CSSProperties => ({
    textAlign: block.textAlign,
    ...blockThemeStyle(block),
    alignItems: block.textAlign === "center" ? "center" : block.textAlign === "right" ? "flex-end" : "flex-start",
    justifyItems: block.textAlign === "center" ? "center" : block.textAlign === "right" ? "end" : "start"
  } as CSSProperties);
  const blockCopyStyle = (block: HomepageBlock): CSSProperties => ({
    ...blockCopyLayoutStyle(block),
    ...(block.backgroundEnabled && block.backgroundScope === "text"
      ? { backgroundColor: block.backgroundColor, padding: "clamp(18px, 2.2vw, 32px)", borderRadius: "12px" }
      : {})
  } as CSSProperties);
  const perksHeadingSectionStyle = (block: HomepageBlock): CSSProperties => ({
    marginTop: block.marginTopPx + "px",
    marginBottom: block.marginBottomPx + "px",
    textAlign: block.textAlign,
    ...blockThemeStyle(block),
    ...(block.backgroundEnabled ? { backgroundColor: block.backgroundColor } : {})
  } as CSSProperties);
  const renderBlockHeading = (
    block: HomepageBlock,
    keepBackgroundInsideText = true,
    ctaOverride?: { label: string; href: string }
  ) => (
    <div className="section-heading motion-text-reveal" style={keepBackgroundInsideText ? blockCopyStyle(block) : blockCopyLayoutStyle(block)}>
      <div>
        {block.showEyebrow && block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
        {block.showTitle && block.title && <h2>{block.title}</h2>}
        {block.showBody && block.body && <p className="section-heading__description">{block.body}</p>}
      </div>
      {(ctaOverride || (block.showCta && block.ctaLabel)) && (
        <Link className="text-link" href={ctaOverride?.href ?? blockHref(block.ctaHref, "/shop")}>
          {ctaOverride?.label ?? block.ctaLabel} ↗
        </Link>
      )}
    </div>
  );
  const studioImageUrl = safePublicHttpsUrl(homeBlocks.productStudio.mediaUrl) ?? studioProduct?.images[0]?.src ?? null;
  const fullWidthBannerImageUrl = safePublicHttpsUrl(homeBlocks.fullWidthBanner.mediaUrl);
  const communityVideoUrl = safePublicVideoUrl(homeBlocks.community.videoUrl);
  const communityPosterUrl = safePublicHttpsUrl(homeBlocks.community.posterUrl) ?? safePublicHttpsUrl(homeBlocks.community.mediaUrl);
  const giftImageUrl = safePublicHttpsUrl(homeBlocks.giftFeature.mediaUrl);
  const editorialLeftImageUrl = safePublicHttpsUrl(homeBlocks.editorialLeft.mediaUrl) ?? editorialLeftProduct?.images[0]?.src ?? null;
  const editorialRightImageUrl = safePublicHttpsUrl(homeBlocks.editorialRight.mediaUrl) ?? editorialRightProduct?.images[0]?.src ?? null;
  const reviewCards = homeBlocks.reviews.cards
    .filter((card) => card.enabled && card.title.trim() && card.body.trim())
    .slice(0, 10);
  const customerPhotoCards = homeBlocks.customerGallery.cards
    .filter((card) => card.enabled && safePublicHttpsUrl(card.imageUrl))
    .slice(0, 10);
  const tickerItems = homeBlocks.ticker.tickerItems.filter((item) => item.enabled && item.text.trim() && blockHref(item.href, "/shop")).slice(0, 12);

  const rawCampaignSlides = Array.isArray(campaign.slides) ? campaign.slides : [campaign];
  const heroSlides: HeroCampaignSlide[] = rawCampaignSlides.slice(0, 12).flatMap((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const slide = entry as Record<string, unknown>;
    if (slide.enabled === false) return [];

    let headline = typeof slide.headline === "string" ? slide.headline : "";
    headline = headline.replace(/\\n/g, "\n");
    if (index === 0 && headline === "Modern layers.Timeless style.") headline = "Modern layers.\nTimeless style.";
    const lines = headline.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 2);
    const videoUrl = safePublicVideoUrl(slide.hero_video_url);
    const imageUrl = safePublicHttpsUrl(slide.hero_image_url);
    const posterUrl = safePublicHttpsUrl(slide.hero_poster_url);
    if (!videoUrl && !imageUrl && !posterUrl) return [];

    const internalHref = (value: unknown, fallback: string) =>
      typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : fallback;
    const flag = (key: string, fallback = true) => typeof slide[key] === "boolean" ? slide[key] as boolean : fallback;

    return [{
      id: typeof slide.id === "string" ? slide.id : "campaign-" + (index + 1),
      eyebrow: typeof slide.eyebrow === "string" ? slide.eyebrow : "THE NAFFEEZ EDIT",
      showEyebrow: flag("show_eyebrow"),
      headline: lines,
      showHeadline: flag("show_headline"),
      subheading: typeof slide.subheading === "string" ? slide.subheading : "",
      showSubheading: flag("show_subheading"),
      primaryLabel: typeof slide.primary_cta_label === "string" ? slide.primary_cta_label : "Explore the collection",
      showPrimaryCta: flag("show_primary_cta"),
      primaryHref: internalHref(slide.primary_cta_href, "/shop"),
      secondaryLabel: typeof slide.secondary_cta_label === "string" ? slide.secondary_cta_label : "Discover Naffeez",
      showSecondaryCta: flag("show_secondary_cta"),
      secondaryHref: internalHref(slide.secondary_cta_href, "/about"),
      videoUrl,
      imageUrl,
      posterUrl,
      mediaAlt: typeof slide.hero_media_alt === "string" ? slide.hero_media_alt : "Naffeez campaign",
      mediaNote: typeof slide.hero_media_note === "string" ? slide.hero_media_note : "",
      showMediaNote: flag("show_media_note", false),
      fontSizes: {
        eyebrow: typeof slide.font_size_eyebrow === "number" ? Math.max(8, Math.min(28, slide.font_size_eyebrow)) : 10,
        headline: typeof slide.font_size_headline === "number" ? Math.max(28, Math.min(100, slide.font_size_headline)) : 64,
        subheading: typeof slide.font_size_subheading === "number" ? Math.max(10, Math.min(32, slide.font_size_subheading)) : 16,
        cta: typeof slide.font_size_cta === "number" ? Math.max(9, Math.min(24, slide.font_size_cta)) : 12
      },
      letterSpacing: {
        eyebrow: typeof slide.letter_spacing_eyebrow === "number" ? slide.letter_spacing_eyebrow : 0,
        headline: typeof slide.letter_spacing_headline === "number" ? slide.letter_spacing_headline : 0,
        subheading: typeof slide.letter_spacing_subheading === "number" ? slide.letter_spacing_subheading : 0,
        primaryCta: typeof slide.letter_spacing_primary_cta === "number" ? slide.letter_spacing_primary_cta : 0,
        secondaryCta: typeof slide.letter_spacing_secondary_cta === "number" ? slide.letter_spacing_secondary_cta : 0,
        mediaNote: typeof slide.letter_spacing_media_note === "number" ? slide.letter_spacing_media_note : 0
      },
      textHighlights: typeof slide.text_highlights === "string" ? slide.text_highlights : "",
      overlayColor: typeof slide.hero_overlay_color === "string" && /^#[0-9a-fA-F]{6}$/.test(slide.hero_overlay_color) ? slide.hero_overlay_color : "#000000",
      overlayOpacity: typeof slide.hero_overlay_opacity === "number" ? Math.max(0, Math.min(100, slide.hero_overlay_opacity)) : 16
    }];
  });

  const fallbackHeroSlides: HeroCampaignSlide[] = [{
    id: "campaign-default",
    eyebrow: "THE NAFFEEZ EDIT · MODERN MENSWEAR",
    showEyebrow: true,
    headline: ["Modern layers.", "Timeless style."],
    showHeadline: true,
    subheading: "A considered edit of everyday menswear — from casual layers to tailored essentials.",
    showSubheading: true,
    primaryLabel: "Explore the collection",
    showPrimaryCta: true,
    primaryHref: "/shop",
    secondaryLabel: "Discover Naffeez",
    showSecondaryCta: true,
    secondaryHref: "/about",
    videoUrl: safePublicVideoUrl(process.env.NEXT_PUBLIC_HERO_VIDEO_URL),
    imageUrl: safePublicHttpsUrl(process.env.NEXT_PUBLIC_HERO_IMAGE_URL),
    posterUrl: safePublicHttpsUrl(process.env.NEXT_PUBLIC_HERO_POSTER_URL),
    mediaAlt: "Naffeez seasonal menswear campaign",
    mediaNote: "01 / THE SEASONAL EDIT",    showMediaNote: true,
    fontSizes: { eyebrow: 10, headline: 64, subheading: 16, cta: 12 },
    letterSpacing: { eyebrow: 0, headline: 0, subheading: 0, primaryCta: 0, secondaryCta: 0, mediaNote: 0 },
    textHighlights: "",
    overlayColor: "#000000",
    overlayOpacity: 16
  }];
  const displayedHeroSlides = heroSlides.length ? heroSlides : fallbackHeroSlides;


  return (
    <div>
      <HeroCampaignCarousel slides={displayedHeroSlides} />

      {homeBlocks.benefits.enabled && <section className="container benefit-strip homepage-managed-section" aria-label="Store information" style={blockSectionStyle(homeBlocks.benefits)}>
        <div className="benefit-strip__inner" style={blockCopyStyle(homeBlocks.benefits)}>
          {(homeBlocks.benefits.showEyebrow || homeBlocks.benefits.showTitle || homeBlocks.benefits.showBody) && <div className="benefit-strip__intro">
            {homeBlocks.benefits.showEyebrow && homeBlocks.benefits.eyebrow && <p className="eyebrow">{homeBlocks.benefits.eyebrow}</p>}
            {homeBlocks.benefits.showTitle && homeBlocks.benefits.title && <h2>{homeBlocks.benefits.title}</h2>}
            {homeBlocks.benefits.showBody && homeBlocks.benefits.body && <p>{homeBlocks.benefits.body}</p>}
          </div>}
          <div className="benefit-strip__items">
            {homeBlocks.benefits.items.filter((entry) => entry.enabled).map((entry, index) => (
              <div className="benefit-strip__item" key={index}>
                <strong>{entry.title}</strong>
                <span>{entry.body}</span>
              </div>
            ))}
          </div>
        </div>
      </section>}

      {homeBlocks.categories.enabled && <section className="container page-section homepage-managed-section" style={blockSectionStyle(homeBlocks.categories)}>
        {renderBlockHeading(homeBlocks.categories)}
        <div className={categoryGridClass}>
          {categoryCards.map((category) => (
            <Link className="category-tile" href={"/shop?category=" + category.slug} key={category.slug}>
              {homeBlocks.categories.showMedia && category.image && <Image className="category-tile__image" src={category.image.src} alt={category.image.alt || category.label} fill unoptimized sizes={categoryImageSizes} />}
              <span className="category-tile__shade" aria-hidden="true" />
              <strong>{category.label}</strong>
              <span className="category-tile__group">{category.group} <span aria-hidden="true">↗</span></span>
            </Link>
          ))}
        </div>
      </section>}

      {homeBlocks.selectedPieces.enabled && <section className="container page-section homepage-managed-section homepage-selected-pieces" style={blockSectionStyle(homeBlocks.selectedPieces)}>
        {renderBlockHeading(homeBlocks.selectedPieces, true, { label: "View all Top Selling", href: "/shop" })}
        {selectedPieceProducts.length > 0 ? (
          <ProductCarousel products={selectedPieceProducts} showMedia={homeBlocks.selectedPieces.showMedia} />
        ) : (
          <div className="empty-state">
            <p className="eyebrow">{catalog.configured ? (catalog.unavailable ? "CATALOG UNAVAILABLE" : "CATALOG PREPARATION") : "STORE SETUP"}</p>
            <h2>{catalog.configured ? (catalog.unavailable ? "We couldn't load the collection." : selectedPieceSlugs.length ? "The selected products are not currently available." : "The collection is being prepared.") : "Your product collection will appear here."}</h2>
            <p>{catalog.configured ? (catalog.unavailable ? "Please try again shortly. The storefront is still available while the catalog service is being checked." : selectedPieceSlugs.length ? "Review the selected products in Admin → Store Settings → Homepage Control Center, or choose automatic selection." : "Once the Naffeez team publishes products in the admin catalog, they will appear here automatically.") : "Connect the Naffeez Supabase project and publish real product details and photography. No sample products or prices are shown as real inventory."}</p>
            <Link className="button button--secondary" href="/shop">Browse categories</Link>
          </div>
        )}
      </section>}

      {homeBlocks.ticker.enabled && tickerItems.length > 0 && <section className="container homepage-ticker homepage-managed-section" aria-label="Naffeez highlights" style={blockSectionStyle(homeBlocks.ticker)}>
        <div className="homepage-ticker__viewport">
          <div className="homepage-ticker__track">
            {[0, 1].map((copy) => <div className="homepage-ticker__group" aria-hidden={copy === 1} key={copy}>
              {tickerItems.map((item, index) => (
                <Link key={index} href={blockHref(item.href, "/shop")} tabIndex={copy === 1 ? -1 : undefined}>
                  <span>{item.text}</span><span aria-hidden="true">✳</span>
                </Link>
              ))}
            </div>)}
          </div>
        </div>
      </section>}

      {homeBlocks.newArrivals.enabled && newArrivalProducts.length > 0 && <section className="container page-section homepage-managed-section homepage-new-arrivals" style={blockSectionStyle(homeBlocks.newArrivals)}>
        {renderBlockHeading(homeBlocks.newArrivals, true, { label: "View all New Arrivals", href: "/shop" })}
        <ProductCarousel products={newArrivalProducts} forceCarousel ariaLabel="New arrivals product carousel" />
      </section>}

      {homeBlocks.community.enabled && <section className={"container page-section homepage-community homepage-managed-section" + (homeBlocks.community.showMedia && (communityVideoUrl || communityPosterUrl) ? "" : " homepage-community--no-media")} style={blockSectionStyle(homeBlocks.community)}>
        {homeBlocks.community.showMedia && (communityVideoUrl || communityPosterUrl) && <div className="homepage-community__media">
          {communityVideoUrl ? (
            <HomepageCommunityVideo
              src={communityVideoUrl}
              poster={communityPosterUrl}
              label={homeBlocks.community.mediaAlt || "Naffeez community story"}
            />
          ) : communityPosterUrl ? (
            <div className="homepage-community__poster">
              <Image src={communityPosterUrl} alt={homeBlocks.community.mediaAlt || "Naffeez community story preview"} fill unoptimized sizes="(max-width: 900px) 100vw, 50vw" />
              <span>ABOUT NAFFEEZ</span>
            </div>
          ) : null}
        </div>}
        <div className="homepage-community__copy" style={blockCopyStyle(homeBlocks.community)}>
          {homeBlocks.community.showEyebrow && homeBlocks.community.eyebrow && <p className="eyebrow">{homeBlocks.community.eyebrow}</p>}
          {homeBlocks.community.showTitle && homeBlocks.community.title && <h2>{homeBlocks.community.title}</h2>}
          {homeBlocks.community.showBody && homeBlocks.community.body && <p>{homeBlocks.community.body}</p>}
          {homeBlocks.community.showCta && homeBlocks.community.ctaLabel && <Link className="text-link" href={blockHref(homeBlocks.community.ctaHref, "/about")}>{homeBlocks.community.ctaLabel} ↗</Link>}
          {homeBlocks.community.showFinePrint && homeBlocks.community.finePrint && <small>{homeBlocks.community.finePrint}</small>}
        </div>
      </section>}



      {(homeBlocks.perksIntro.enabled || homeBlocks.voucherBanner.enabled || homeBlocks.giftFeature.enabled) && <div className="homepage-perks">
        {homeBlocks.perksIntro.enabled && <section className="homepage-perks__heading homepage-managed-section" style={perksHeadingSectionStyle(homeBlocks.perksIntro)}>
          <div className="container homepage-perks__heading-inner">
            {renderBlockHeading(homeBlocks.perksIntro, false)}
          </div>
        </section>}

        {homeBlocks.voucherBanner.enabled && <section className="homepage-voucher-banner homepage-managed-section" style={blockSectionStyle(homeBlocks.voucherBanner)}>
          <div className="homepage-voucher-banner__inner" style={blockCopyStyle(homeBlocks.voucherBanner)}>
            {homeBlocks.voucherBanner.mark && <span className="homepage-voucher-banner__mark">{homeBlocks.voucherBanner.mark}</span>}
            <div className="homepage-voucher-banner__copy">
              {homeBlocks.voucherBanner.showEyebrow && homeBlocks.voucherBanner.eyebrow && <p className="eyebrow">{homeBlocks.voucherBanner.eyebrow}</p>}
              {homeBlocks.voucherBanner.showTitle && homeBlocks.voucherBanner.title && <h2>{homeBlocks.voucherBanner.title}</h2>}
              {homeBlocks.voucherBanner.showBody && homeBlocks.voucherBanner.body && <p>{homeBlocks.voucherBanner.body}</p>}
              {homeBlocks.voucherBanner.code && <span className="homepage-voucher-banner__code">{homeBlocks.voucherBanner.code}</span>}
              {homeBlocks.voucherBanner.showFinePrint && homeBlocks.voucherBanner.finePrint && <small>{homeBlocks.voucherBanner.finePrint}</small>}
            </div>
            {homeBlocks.voucherBanner.showCta && homeBlocks.voucherBanner.ctaLabel && <Link className="homepage-voucher-banner__cta" href={blockHref(homeBlocks.voucherBanner.ctaHref, "/shop")}>{homeBlocks.voucherBanner.ctaLabel}</Link>}
          </div>
        </section>}

        {homeBlocks.giftFeature.enabled && <section className="container homepage-gift-feature homepage-managed-section" style={blockSectionStyle(homeBlocks.giftFeature)}>
          <div className="homepage-gift-feature__copy" style={blockCopyStyle(homeBlocks.giftFeature)}>
            {homeBlocks.giftFeature.showEyebrow && homeBlocks.giftFeature.eyebrow && <p className="eyebrow">{homeBlocks.giftFeature.eyebrow}</p>}
            {homeBlocks.giftFeature.showTitle && homeBlocks.giftFeature.title && <h2>{homeBlocks.giftFeature.title}</h2>}
            {homeBlocks.giftFeature.showBody && homeBlocks.giftFeature.body && <p>{homeBlocks.giftFeature.body}</p>}
            {homeBlocks.giftFeature.showCta && homeBlocks.giftFeature.ctaLabel && <Link className="button button--primary" href={blockHref(homeBlocks.giftFeature.ctaHref, "/shop")}>{homeBlocks.giftFeature.ctaLabel}</Link>}
            {homeBlocks.giftFeature.showFinePrint && homeBlocks.giftFeature.finePrint && <small>{homeBlocks.giftFeature.finePrint}</small>}
          </div>
          {homeBlocks.giftFeature.showMedia && giftImageUrl && <Link className="homepage-gift-feature__media" href={blockHref(homeBlocks.giftFeature.ctaHref, "/shop")} aria-label={homeBlocks.giftFeature.mediaAlt || "Explore the Naffeez gift feature"}>
            {giftImageUrl && <Image src={giftImageUrl} alt={homeBlocks.giftFeature.mediaAlt || "Naffeez featured gift image"} fill unoptimized sizes="(max-width: 900px) 100vw, 50vw" />}
          </Link>}
        </section>}
      </div>}

      {homeBlocks.spotlights.enabled && spotlightProducts.length > 0 && <section className="container page-section homepage-spotlight homepage-managed-section" style={blockSectionStyle(homeBlocks.spotlights)}>
        {renderBlockHeading(homeBlocks.spotlights)}
        <div className="homepage-spotlight__grid">
          {spotlightProducts.map((product) => <Link className="homepage-spotlight__card" href={"/products/" + product.slug} key={product.id}>
            <div className="homepage-spotlight__image">
              {homeBlocks.spotlights.showMedia && product.images[0] && <Image src={product.images[0].src} alt="" fill unoptimized sizes="(max-width: 767px) 100vw, 33vw" />}

            </div>
            <strong>{product.title}</strong>
          </Link>)}
        </div>
      </section>}

      {homeBlocks.productStudio.enabled && <section className={"container studio-feature homepage-managed-section" + (homeBlocks.productStudio.showMedia && studioImageUrl ? "" : " studio-feature--no-media")} style={blockSectionStyle(homeBlocks.productStudio)}>
        <div className="studio-feature__copy" style={blockCopyStyle(homeBlocks.productStudio)}>
          {homeBlocks.productStudio.showEyebrow && homeBlocks.productStudio.eyebrow && <p className="eyebrow">{homeBlocks.productStudio.eyebrow}</p>}
          {homeBlocks.productStudio.showTitle && homeBlocks.productStudio.title && <h2>{homeBlocks.productStudio.title}</h2>}
          {homeBlocks.productStudio.showBody && homeBlocks.productStudio.body && <p>{homeBlocks.productStudio.body}</p>}
          {homeBlocks.productStudio.showCta && homeBlocks.productStudio.ctaLabel && <Link className="button button--primary" href={studioProduct ? "/products/" + studioProduct.slug : "/shop"}>{homeBlocks.productStudio.ctaLabel} <StoreIcon name="arrow-right" size={16} /></Link>}
        </div>
        {homeBlocks.productStudio.showMedia && studioImageUrl && <Link className="studio-feature__media studio-feature__media--has-image" href={studioProduct ? "/products/" + studioProduct.slug : "/shop"}>
          {studioImageUrl && <Image src={studioImageUrl} alt={homeBlocks.productStudio.mediaAlt || (studioProduct?.images[0]?.alt ?? "Naffeez Product Studio")} fill unoptimized sizes="(max-width: 900px) 100vw, 55vw" />}
          {homeBlocks.productStudio.mediaLabel && <span>{homeBlocks.productStudio.mediaLabel}</span>}
          {studioProduct && <small>{studioProduct.title}</small>}
        </Link>}
      </section>}

      {homeBlocks.fullWidthBanner.enabled && homeBlocks.fullWidthBanner.showMedia && fullWidthBannerImageUrl && (
        <section className="homepage-full-banner homepage-managed-section" aria-label="Naffeez campaign banner" style={blockSectionStyle(homeBlocks.fullWidthBanner)}>
          <Image
            className="homepage-full-banner__backdrop"
            src={fullWidthBannerImageUrl}
            alt=""
            fill
            unoptimized
            sizes="100vw"
            aria-hidden="true"
          />
          <Image
            className="homepage-full-banner__image"
            src={fullWidthBannerImageUrl}
            alt={homeBlocks.fullWidthBanner.mediaAlt || "Naffeez fashion campaign"}
            fill
            unoptimized
            sizes="100vw"
          />
          <span
            className={"homepage-full-banner__shade" + (
              !(homeBlocks.fullWidthBanner.showEyebrow && homeBlocks.fullWidthBanner.eyebrow
                || homeBlocks.fullWidthBanner.showTitle && homeBlocks.fullWidthBanner.title
                || homeBlocks.fullWidthBanner.showBody && homeBlocks.fullWidthBanner.body
                || homeBlocks.fullWidthBanner.showCta && homeBlocks.fullWidthBanner.ctaLabel)
                ? " is-clear" : ""
            )}
            aria-hidden="true"
          />
          {(homeBlocks.fullWidthBanner.showEyebrow && homeBlocks.fullWidthBanner.eyebrow
            || homeBlocks.fullWidthBanner.showTitle && homeBlocks.fullWidthBanner.title
            || homeBlocks.fullWidthBanner.showBody && homeBlocks.fullWidthBanner.body
            || homeBlocks.fullWidthBanner.showCta && homeBlocks.fullWidthBanner.ctaLabel) && (
            <div className="homepage-full-banner__content" style={blockCopyStyle(homeBlocks.fullWidthBanner)}>
              {homeBlocks.fullWidthBanner.showEyebrow && homeBlocks.fullWidthBanner.eyebrow && <p className="eyebrow">{homeBlocks.fullWidthBanner.eyebrow}</p>}
              {homeBlocks.fullWidthBanner.showTitle && homeBlocks.fullWidthBanner.title && <h2>{homeBlocks.fullWidthBanner.title}</h2>}
              {homeBlocks.fullWidthBanner.showBody && homeBlocks.fullWidthBanner.body && <p>{homeBlocks.fullWidthBanner.body}</p>}
              {homeBlocks.fullWidthBanner.showCta && homeBlocks.fullWidthBanner.ctaLabel && (
                <Link className="homepage-full-banner__cta" href={blockHref(homeBlocks.fullWidthBanner.ctaHref, "/shop")}>
                  {homeBlocks.fullWidthBanner.ctaLabel} <StoreIcon name="arrow-right" size={16} />
                </Link>
              )}
            </div>
          )}
        </section>
      )}

      {(homeBlocks.editorialLeft.enabled || homeBlocks.editorialRight.enabled) && <section className="container homepage-editorial-strip homepage-managed-section" aria-label="Naffeez editorial highlights" style={blockSectionStyle(homeBlocks.editorialLeft)}>
        {homeBlocks.editorialLeft.enabled && <>
          {homeBlocks.editorialLeft.showMedia && editorialLeftImageUrl && <Link className="homepage-editorial-strip__image" href={editorialLeftProduct ? "/products/" + editorialLeftProduct.slug : "/shop"}>
            <Image src={editorialLeftImageUrl} alt={homeBlocks.editorialLeft.mediaAlt || editorialLeftProduct?.images[0]?.alt || "Naffeez everyday edit"} fill unoptimized sizes="(max-width: 760px) 100vw, 25vw" />
          </Link>}
          <article className="homepage-editorial-strip__copy" style={blockCopyStyle(homeBlocks.editorialLeft)}>
            {homeBlocks.editorialLeft.showEyebrow && homeBlocks.editorialLeft.eyebrow && <p className="eyebrow">{homeBlocks.editorialLeft.eyebrow}</p>}
            {homeBlocks.editorialLeft.showTitle && homeBlocks.editorialLeft.title && <h3>{homeBlocks.editorialLeft.title}</h3>}
            {homeBlocks.editorialLeft.showBody && homeBlocks.editorialLeft.body && <p>{homeBlocks.editorialLeft.body}</p>}
            {homeBlocks.editorialLeft.showCta && homeBlocks.editorialLeft.ctaLabel && <Link href={blockHref(homeBlocks.editorialLeft.ctaHref, editorialLeftProduct ? "/products/" + editorialLeftProduct.slug : "/shop")}>{homeBlocks.editorialLeft.ctaLabel} ↗</Link>}
          </article>
        </>}
        {homeBlocks.editorialRight.enabled && <>
          {homeBlocks.editorialRight.showMedia && editorialRightImageUrl && <Link className="homepage-editorial-strip__image" href={editorialRightProduct ? "/products/" + editorialRightProduct.slug : "/shop"}>
            <Image src={editorialRightImageUrl} alt={homeBlocks.editorialRight.mediaAlt || editorialRightProduct?.images[0]?.alt || "Naffeez product details"} fill unoptimized sizes="(max-width: 760px) 100vw, 25vw" />
          </Link>}
          <article className="homepage-editorial-strip__copy" style={blockCopyStyle(homeBlocks.editorialRight)}>
            {homeBlocks.editorialRight.showEyebrow && homeBlocks.editorialRight.eyebrow && <p className="eyebrow">{homeBlocks.editorialRight.eyebrow}</p>}
            {homeBlocks.editorialRight.showTitle && homeBlocks.editorialRight.title && <h3>{homeBlocks.editorialRight.title}</h3>}
            {homeBlocks.editorialRight.showBody && homeBlocks.editorialRight.body && <p>{homeBlocks.editorialRight.body}</p>}
            {homeBlocks.editorialRight.showCta && homeBlocks.editorialRight.ctaLabel && <Link href={blockHref(homeBlocks.editorialRight.ctaHref, editorialRightProduct ? "/products/" + editorialRightProduct.slug : "/shop")}>{homeBlocks.editorialRight.ctaLabel} ↗</Link>}
          </article>
        </>}
      </section>}

      {homeBlocks.reviews.enabled && reviewCards.length > 0 && <section className="container page-section homepage-managed-section homepage-reviews" style={blockSectionStyle(homeBlocks.reviews)}>
        {renderBlockHeading(homeBlocks.reviews)}
        <div className="homepage-marquee homepage-marquee--reviews" aria-label="Customer reviews carousel">
          <div className="homepage-marquee__track">
            {[0, 1].map((copy) => <div className="homepage-marquee__group" aria-hidden={copy === 1} key={copy}>
              {reviewCards.map((card, index) => (
                <article className="homepage-review-card" key={index}>
                  <span className="homepage-review-card__quote" aria-hidden="true">“</span>
                  <p>{card.body}</p>
                  <div className="homepage-review-card__byline">
                    <strong>{card.title}</strong>
                    {card.meta && <small>{card.meta}</small>}
                  </div>
                </article>
              ))}
            </div>)}
          </div>
        </div>
      </section>}

      {homeBlocks.customerGallery.enabled && customerPhotoCards.length > 0 && <section className="container page-section homepage-managed-section homepage-customer-gallery" style={blockSectionStyle(homeBlocks.customerGallery)}>
        {renderBlockHeading(homeBlocks.customerGallery)}
        <div className="homepage-marquee homepage-marquee--photos" aria-label="Customer style photographs carousel">
          <div className="homepage-marquee__track">
            {[0, 1].map((copy) => <div className="homepage-marquee__group" aria-hidden={copy === 1} key={copy}>
              {customerPhotoCards.map((card, index) => {
                const imageUrl = safePublicHttpsUrl(card.imageUrl);
                const photo = (
                  <article className="homepage-customer-photo" key={index}>
                    {imageUrl && <Image src={imageUrl} alt={card.imageAlt || card.title || "Naffeez customer style"} fill unoptimized sizes="(max-width: 620px) 70vw, 24vw" />}
                    {(card.title || card.meta) && <div className="homepage-customer-photo__caption">
                      {card.title && <strong>{card.title}</strong>}
                      {card.meta && <small>{card.meta}</small>}
                    </div>}
                  </article>
                );
                return card.href && copy === 0
                  ? <Link href={blockHref(card.href, "/shop")} className="homepage-customer-photo-link" key={index}>{photo}</Link>
                  : <div className="homepage-customer-photo-wrap" key={index} tabIndex={copy === 1 ? -1 : undefined}>{photo}</div>;
              })}
            </div>)}
          </div>
        </div>
      </section>}

      {homeBlocks.journal.enabled && <section className="container page-section journal-teaser homepage-managed-section" style={blockSectionStyle(homeBlocks.journal)}>
        {renderBlockHeading(homeBlocks.journal)}
        {journalArticles.length > 0 ? <div className="journal-teaser__grid">
          {journalArticles.map((article) => <article className="journal-teaser-card" key={article.id}>
            <Link href={"/journal/" + article.slug} className="journal-teaser-card__media">
              {homeBlocks.journal.showMedia && (article.cover_url
                ? <Image src={article.cover_url} alt={article.cover_alt_text || article.title} fill unoptimized sizes="(max-width: 720px) 100vw, 33vw" />
                : <span className="image-empty"><strong>NAFFEEZ</strong><small>{article.category}</small></span>)}
            </Link>
            <div><p className="eyebrow">{article.category.toUpperCase()}</p>
              <h3><Link href={"/journal/" + article.slug}>{article.title}</Link></h3>
              {article.excerpt && <span>{article.excerpt}</span>}
            </div>
          </article>)}
        </div> : <div className="empty-state"><p>New editorial stories will appear here when published.</p></div>}
      </section>}
    </div>
  );
}