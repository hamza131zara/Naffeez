import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductStudio } from "@/components/product-studio";
import { ProductRecommendations } from "@/components/product-recommendations";
import { getPublishedProductBySlug, getPublishedProducts, getActiveCategories } from "@/lib/catalog/queries";
import { getPublishedStorefrontContent, productDisplaySettingsKey } from "@/lib/storefront/content";
import { DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS, normalizeProductDetailPageSettings } from "@/lib/storefront/product-detail-settings";
import { DEFAULT_PRODUCT_DISPLAY_SETTINGS, type ProductDisplaySettings } from "@/lib/catalog/types";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getPublishedProductBySlug(slug);
  return { title: product?.title ?? "Product" };
}

export default async function ProductStudioPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [product, catalogue, categories, sizeGuideContent, productDetailContent] = await Promise.all([
    getPublishedProductBySlug(slug),
    getPublishedProducts({ limit: 24, mediaLimit: 1 }),
    getActiveCategories(),
    getPublishedStorefrontContent("category_size_guides", { guides: {} as Record<string, unknown> }),
    getPublishedStorefrontContent("product_detail_page", DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS as unknown as Record<string, unknown>)
  ]);
  if (!product) notFound();
  const rawDisplaySettings = await getPublishedStorefrontContent(
    productDisplaySettingsKey(product.id),
    { ...DEFAULT_PRODUCT_DISPLAY_SETTINGS }
  );
  const displaySettings = { ...DEFAULT_PRODUCT_DISPLAY_SETTINGS, ...rawDisplaySettings } as ProductDisplaySettings;
  const detailSettings = normalizeProductDetailPageSettings(productDetailContent);

  const category = categories.find((item) => item.id === product.categoryId);
  const parentCategory = category?.parentId ? categories.find((item) => item.id === category.parentId) : null;
  const guides = sizeGuideContent.guides && typeof sizeGuideContent.guides === "object" && !Array.isArray(sizeGuideContent.guides)
    ? sizeGuideContent.guides as Record<string, unknown>
    : {};
  const selectedGuideSlug = product.sizeGuideSlug || category?.slug || "";
  const rawGuide = selectedGuideSlug ? guides[selectedGuideSlug] : null;
  const guideRecord = rawGuide && typeof rawGuide === "object" && !Array.isArray(rawGuide)
    ? rawGuide as Record<string, unknown>
    : null;
  const sizeGuide = guideRecord && guideRecord.enabled !== false ? {
    title: typeof guideRecord.title === "string" ? guideRecord.title : (category?.name ?? "Product") + " Size Guide",
    note: typeof guideRecord.note === "string" ? guideRecord.note : "",
    chart: typeof guideRecord.chart === "string" ? guideRecord.chart : "",
    isSample: guideRecord.is_sample === true,
    diagramUrl: typeof guideRecord.diagram_url === "string" ? guideRecord.diagram_url : "",
    measurementGuide: typeof guideRecord.measurement_guide === "string" ? guideRecord.measurement_guide : ""
  } : null;

  return (
    <div className="container page-section--compact product-detail-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> &nbsp;/&nbsp; <Link href="/shop">Shop</Link> &nbsp;/&nbsp; {product.title}
      </nav>
      <ProductStudio
        product={product}
        sizeGuide={sizeGuide}
        displaySettings={displaySettings}
        categoryLabel={[parentCategory?.name, category?.name].filter(Boolean).join(" / ") || "Products"}
        studioEyebrow={detailSettings.productEyebrow}
      />
      <ProductRecommendations currentProduct={product} products={catalogue.products} categories={categories} settings={detailSettings} />
    </div>
  );
}
