import Link from "next/link";
import { getPublishedCollections } from "@/lib/catalog/queries";

export const metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const result = await getPublishedCollections();
  return (
    <div className="container">
      <header className="page-intro">
        <p className="eyebrow">CURATED BY NAFFEEZ</p>
        <h1>Collections</h1>
        <p>Explore curated edits and seasonal selections published by the Naffeez team.</p>
      </header>
      {result.collections.length > 0 ? (
        <div className="collections-grid">
          {result.collections.map((collection) => (
            <Link className="collection-card" href={"/collections/" + collection.slug} key={collection.id}>
              <div>
                <p className="eyebrow">THE NAFFEEZ EDIT</p>
                <h2>{collection.name}</h2>
                {collection.description && <p>{collection.description}</p>}
              </div>
              <span className="collection-card__link"><span>Explore collection</span><span aria-hidden="true">↗</span></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <p className="eyebrow">CURATED EDITS</p>
          <h2>{result.configured ? (result.unavailable ? "Collections are temporarily unavailable." : "Collections are being prepared.") : "The collection service is not connected yet."}</h2>
          <p>{result.configured ? (result.unavailable ? "Please try again later." : "The Naffeez team will publish curated collections here. You can browse the launch categories in the shop in the meantime.") : "Connect the approved Naffeez Supabase project to load published collections."}</p>
          <Link className="button button--secondary" href="/shop">Browse the shop</Link>
        </div>
      )}
    </div>
  );
}
