import type { Metadata } from "next";
import { getPublishedStorePage } from "@/lib/storefront/pages";
import { StorePageRenderer } from "@/components/store-page-renderer";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedStorePage("privacy");
  return {
    title: page?.title || "Privacy",
    description: page?.meta_description || undefined
  };
}

export default async function privacyPage() {
  const page = await getPublishedStorePage("privacy");
  if (page) return <StorePageRenderer page={page} eyebrow="LEGAL" />;
  return (
    <div className="container page-section--compact">
  <div className="empty-state">
    <p className="eyebrow">LEGAL</p>
    <h1>Privacy policy</h1>
    <p>The final privacy notice must be reviewed against the live authentication, analytics, payment-proof storage and notification providers before publication.</p>
  </div>
</div>
  );
}
