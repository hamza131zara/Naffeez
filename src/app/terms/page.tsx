import type { Metadata } from "next";
import { getPublishedStorePage } from "@/lib/storefront/pages";
import { StorePageRenderer } from "@/components/store-page-renderer";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedStorePage("terms");
  return {
    title: page?.title || "Terms",
    description: page?.meta_description || undefined
  };
}

export default async function termsPage() {
  const page = await getPublishedStorePage("terms");
  if (page) return <StorePageRenderer page={page} eyebrow="LEGAL" />;
  return (
    <div className="container page-section--compact">
  <div className="empty-state">
    <p className="eyebrow">LEGAL</p>
    <h1>Terms & conditions</h1>
    <p>Final commercial terms and product, delivery, cancellation, payment and returns provisions require owner approval before publication.</p>
  </div>
</div>
  );
}
