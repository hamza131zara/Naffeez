import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedStorePage } from "@/lib/storefront/pages";
import { StorePageRenderer } from "@/components/store-page-renderer";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedStorePage("size-guide");
  return {
    title: page?.title || "Size Guide",
    description: page?.meta_description || undefined
  };
}

export default async function sizeGuidePage() {
  const page = await getPublishedStorePage("size-guide");
  if (page) return <StorePageRenderer page={page} eyebrow="SIZE GUIDE" />;
  return (
    import Link from "next/link";

<div className="container page-section--compact">
  <div className="empty-state">
    <p className="eyebrow">SIZE GUIDE</p>
    <h1>Find your fit.</h1>
    <p>Approved Naffeez size charts and measurement units have not yet been supplied. We will publish the correct shirt, trouser and hoodie measurements here rather than inventing sizes.</p>
    <Link className="button button--secondary" href="/contact">Ask for sizing help</Link>
  </div>
</div>
  );
}
