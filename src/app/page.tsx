import Link from "next/link";
import Image from "next/image";
import { SectionHeading } from "@/components/section-heading";
import { ProductCarousel } from "@/components/product-carousel";
import { getPublishedProducts, getActiveCategories } from "@/lib/catalog/queries";
import { LAUNCH_CATEGORIES } from "@/lib/catalog/categories";
import { StoreIcon } from "@/components/store-icon";
import { getPublishedStorefrontContent, safePublicHttpsUrl, safePublicVideoUrl } from "@/lib/storefront/content";
import { getPublishedJournalArticles } from "@/lib/journal/queries";
import { HeroCampaignCarousel, type HeroCampaignSlide } from "@/components/hero-campaign-carousel";

export default async function HomePage() {
  const [catalog, campaign, sections, journalArticles, activeCategories] = await Promise.all([
    getPublishedProducts({ limit: 24 }),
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
    getActiveCategories()
  ]);

  const categoryCards = LAUNCH_CATEGORIES.map((category) => {
    const configuredCategory = activeCategories.find((item) => item.slug === category.slug);
    const sampleProduct = catalog.products.find((product) => product.categoryId === configuredCategory?.id && product.images[0]);
    return { ...category, image: sampleProduct?.images[0] ?? null };
  });
  const studioProduct = catalog.products.find((product) => product.images[0]);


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
    mediaNote: "01 / THE SEASONAL EDIT",
    showMediaNote: true,
    letterSpacing: { eyebrow: 0, headline: 0, subheading: 0, primaryCta: 0, secondaryCta: 0, mediaNote: 0 },
    textHighlights: "",
    overlayColor: "#000000",
    overlayOpacity: 16
  }];
  const displayedHeroSlides = heroSlides.length ? heroSlides : fallbackHeroSlides;


  return (
    <div>
      <HeroCampaignCarousel slides={displayedHeroSlides} />

      <section className="container benefit-strip" aria-label="Store information">
        <div className="benefit-strip__item"><strong>Considered essentials</strong><span>Everyday menswear edit</span></div>
        <div className="benefit-strip__item"><strong>Product details</strong><span>Gallery and variant information</span></div>
        <div className="benefit-strip__item"><strong>Flexible payment</strong><span>COD and approved options at launch</span></div>
        <div className="benefit-strip__item"><strong>Customer support</strong><span>WhatsApp and online assistance</span></div>
      </section>

      {sections.show_categories !== false && <section className="container page-section">
        <SectionHeading eyebrow="THE COLLECTION" title="Shop by category" description="Explore the Naffeez launch collection." />
        <div className="category-grid">
          {categoryCards.map((category) => (
            <Link className="category-tile" href={"/shop?category=" + category.slug} key={category.slug}>
              {category.image && <Image className="category-tile__image" src={category.image.src} alt={category.image.alt || category.label} fill sizes="(max-width: 767px) 50vw, 20vw" unoptimized />}
              <span className="category-tile__shade" aria-hidden="true" />
              <strong>{category.label}</strong>
              <span className="category-tile__group">{category.group} <span aria-hidden="true">↗</span></span>
            </Link>
          ))}
        </div>
      </section>}

      {sections.show_featured_products !== false && <section className="container page-section">
        <SectionHeading
          eyebrow="THE CURRENT EDIT"
          title="Selected pieces"
          description="Products published by the Naffeez team."
          action={<Link href="/shop" className="text-link">View all →</Link>}
        />
        {catalog.products.length > 0 ? (
          <ProductCarousel products={catalog.products} />
        ) : (
          <div className="empty-state">
            <p className="eyebrow">{catalog.configured ? (catalog.unavailable ? "CATALOG UNAVAILABLE" : "CATALOG PREPARATION") : "STORE SETUP"}</p>
            <h2>{catalog.configured ? (catalog.unavailable ? "We couldn't load the collection." : "The collection is being prepared.") : "Your product collection will appear here."}</h2>
            <p>{catalog.configured ? (catalog.unavailable ? "Please try again shortly. The storefront is still available while the catalog service is being checked." : "Once the Naffeez team publishes products in the admin catalog, they will appear here automatically.") : "Connect the Naffeez Supabase project and publish real product details and photography. No sample products or prices are shown as real inventory."}</p>
            <Link className="button button--secondary" href="/shop">Browse categories</Link>
          </div>
        )}
      </section>}

      {sections.show_product_studio !== false && <section className="container studio-feature">
        <div className="studio-feature__copy">
          <p className="eyebrow">NAFFEEZ PRODUCT STUDIO</p>
          <h2>Look closer.<br />Know every detail.</h2>
          <p>Explore available product angles, inspect fabric and stitching where high-resolution images are supplied, and choose the right variant.</p>
          <Link className="button button--primary" href={studioProduct ? "/products/" + studioProduct.slug : "/shop"}>{studioProduct ? "View sample product" : "Explore the collection"} <StoreIcon name="arrow-right" size={16} /></Link>
        </div>
        <Link className="studio-feature__media studio-feature__media--sample" href={studioProduct ? "/products/" + studioProduct.slug : "/shop"}>
          {studioProduct?.images[0] && <Image src={studioProduct.images[0].src} alt={studioProduct.images[0].alt || studioProduct.title} fill sizes="(max-width: 900px) 100vw, 55vw" unoptimized />}
          <span>PRODUCT STUDIO</span>
          <small>{studioProduct ? "Preview · " + studioProduct.title : "Product imagery will appear from the published catalogue."}</small>
        </Link>
      </section>}

      {sections.show_journal !== false && <section className="container page-section journal-teaser">
        <SectionHeading eyebrow="THE NAFFEEZ JOURNAL" title="Notes on modern dressing" description="Stories on fit, fabric and everyday style." action={<Link className="text-link" href="/journal">Explore journal →</Link>} />
        {journalArticles.length > 0 ? <div className="journal-teaser__grid">
          {journalArticles.map((article) => <article className="journal-teaser-card" key={article.id}>
            <Link href={"/journal/" + article.slug} className="journal-teaser-card__media">
              {article.cover_url
                ? <Image src={article.cover_url} alt={article.cover_alt_text || article.title} fill sizes="(max-width: 720px) 100vw, 33vw" unoptimized />
                : <span className="image-empty"><strong>NAFFEEZ</strong><small>{article.category}</small></span>}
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
