import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedStorePage } from "@/lib/storefront/pages";
import { StorePageRenderer } from "@/components/store-page-renderer";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedStorePage("shipping-returns");
  return {
    title: page?.title || "Shipping & Returns",
    description: page?.meta_description || undefined
  };
}

export default async function shippingReturnsPage() {
  const page = await getPublishedStorePage("shipping-returns");
  if (page) return <StorePageRenderer page={page} eyebrow="STORE POLICIES" />;
  return (
    import Link from "next/link";

<div className="container page-section--compact">
  <div className="empty-state">
    <p className="eyebrow">STORE POLICIES</p>
    <h1>Shipping & returns</h1>
    <p>Delivery coverage, charges, COD availability and return/exchange conditions are pending owner approval. The store will publish the confirmed policy here before checkout is enabled.</p>
    <Link className="button button--secondary" href="/contact">Contact support</Link>
  </div>
</div>
  );
}
