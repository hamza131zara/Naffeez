import Link from "next/link";
import { ProductGrid } from "@/components/product-grid";
import { getPublishedProducts } from "@/lib/catalog/queries";

export const metadata = { title: "New Arrivals" };

export default async function NewArrivalsPage() {
  const result = await getPublishedProducts({ sort: "newest", limit: 48 });
  return (
    <div className="container">
      <header className="page-intro">
        <p className="eyebrow">FRESH FROM NAFFEEZ</p>
        <h1>New Arrivals</h1>
        <p>The latest pieces published by the Naffeez team, ordered by publication date.</p>
      </header>
      {result.products.length > 0 ? <ProductGrid products={result.products} /> : (
        <div className="empty-state">
          <p className="eyebrow">THE LATEST EDIT</p>
          <h2>{result.configured ? (result.unavailable ? "New arrivals are temporarily unavailable." : "New arrivals are on their way.") : "The collection is being prepared."}</h2>
          <p>{result.configured ? (result.unavailable ? "Please try again shortly." : "Newly published products will appear here as soon as the Naffeez team adds them.") : "Connect the Naffeez catalog to display the latest published products."}</p>
          <Link className="button button--secondary" href="/shop">Browse all products</Link>
        </div>
      )}
    </div>
  );
}
