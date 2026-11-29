import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedStorePage } from "@/lib/storefront/pages";
import { StorePageRenderer } from "@/components/store-page-renderer";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedStorePage("about");
  return {
    title: page?.title || "Our Story",
    description: page?.meta_description || undefined
  };
}

export default async function aboutPage() {
  const page = await getPublishedStorePage("about");
  if (page) return <StorePageRenderer page={page} eyebrow="ABOUT NAFFEEZ" />;
  return (
    import Link from "next/link";

<div className="container page-section--compact">
  <div className="empty-state">
    <p className="eyebrow">ABOUT NAFFEEZ</p>
    <h1>Modern menswear, considered in every detail.</h1>
    <p>The approved brand story and editorial copy will be published by the Naffeez team.</p>
    <Link className="button button--secondary" href="/shop">Explore the collection</Link>
  </div>
</div>
  );
}
