import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedStorePage } from "@/lib/storefront/pages";
import { StorePageRenderer } from "@/components/store-page-renderer";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedStorePage("faqs");
  return {
    title: page?.title || "FAQs",
    description: page?.meta_description || undefined
  };
}

export default async function faqsPage() {
  const page = await getPublishedStorePage("faqs");
  if (page) return <StorePageRenderer page={page} eyebrow="HELP & SUPPORT" />;
  return (
    import Link from "next/link";

<div className="container page-section--compact">
  <div className="empty-state">
    <p className="eyebrow">HELP & SUPPORT</p>
    <h1>Frequently asked questions</h1>
    <p>Verified delivery, payment, sizing and returns answers will be added when the relevant store policies are approved.</p>
    <Link className="button button--secondary" href="/contact">Contact support</Link>
  </div>
</div>
  );
}
