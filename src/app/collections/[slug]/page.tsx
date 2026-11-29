import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGrid } from "@/components/product-grid";
import { getPublishedCollectionPage } from "@/lib/catalog/queries";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const result = await getPublishedCollectionPage(slug);
  return { title: result.collection?.name ?? "Collection" };
}

export default async function CollectionDetailPage({ params }: { params: Params }) {
  const { slug } = await params;
  const result = await getPublishedCollectionPage(slug);
  if (result.configured && !result.unavailable && !result.collection) notFound();

  return (
    <div className="container">
      <header className="page-intro">
        <p className="eyebrow">THE NAFFEEZ EDIT</p>
        <h1>{result.collection?.name ?? "Collection"}</h1>
        <p>{result.collection?.description ?? "A curated selection of Naffeez pieces."}</p>
      </header>
      {result.products.length > 0 ? <ProductGrid products={result.products} /> : (
        <div className="empty-state">
          <h2>{result.unavailable ? "This collection is temporarily unavailable." : "Products are being added to this collection."}</h2>
          <p>Only published products assigned to this collection appear here.</p>
          <Link className="button button--secondary" href="/collections">Back to collections</Link>
        </div>
      )}
    </div>
  );
}
