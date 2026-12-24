import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductGrid } from "@/components/product-grid";
import { CatalogSearchForm } from "@/components/catalog-search-form";
import { getActiveCategories, getPublishedProducts } from "@/lib/catalog/queries";

type SearchParams = Promise<{ q?: string; category?: string; sort?: string; collection?: string; focus?: string }>;

export const metadata = { title: "Shop" };

export default async function ShopPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  if (params.collection) redirect("/collections");
  if (params.sort === "newest") redirect("/new-arrivals");

  const search = params.q?.trim() ?? "";
  const sort = params.sort === "price-low" || params.sort === "price-high" ? params.sort : "newest";
  const [categories, result] = await Promise.all([
    getActiveCategories(),
    getPublishedProducts({
      search,
      categorySlug: params.category,
      sort,
      limit: 48
    })
  ]);

  const category = categories.find((item) => item.slug === params.category) || null;
  const parent = category?.parentId ? categories.find((item) => item.id === category.parentId) || null : null;
  const rootCategories = categories.filter((item) => !item.parentId);
  const childCategories = category && !category.parentId
    ? categories.filter((item) => item.parentId === category.id)
    : [];

  const categoryHeading = category
    ? [parent?.name, category.name].filter(Boolean).join(" / ")
    : "Shop all";

  return (
    <div className="container">
      <header className="page-intro">
        <p className="eyebrow">THE COLLECTION</p>
        <h1>{categoryHeading}</h1>
        <p>Browse the Naffeez collection. Product options and availability are shown from the published catalog.</p>
      </header>
      <div className="category-chips" aria-label="Shop categories">
        <Link className={"category-chip " + (!category ? "is-active" : "")} href="/shop">All</Link>
        {rootCategories.map((item) => (
          <Link
            className={"category-chip " + (category?.id === item.id || parent?.id === item.id ? "is-active" : "")}
            href={"/shop?category=" + item.slug}
            key={item.slug}
          >
            {item.name}
          </Link>
        ))}
        {category?.parentId && parent && (
          <Link className="category-chip is-active category-chip--child" href={"/shop?category=" + category.slug}>
            {category.name}
          </Link>
        )}
        {childCategories.map((item) => (
          <Link className="category-chip category-chip--child" href={"/shop?category=" + item.slug} key={item.slug}>
            {item.name}
          </Link>
        ))}
      </div>
      <div className="catalog-toolbar">
        <span className="form-note">{result.products.length} {result.products.length === 1 ? "product" : "products"} shown</span>
        <div className="catalog-toolbar__controls">
          <CatalogSearchForm value={search} category={category?.slug} autoFocus={params.focus === "search"} />
        </div>
      </div>
      {result.products.length > 0 ? (
        <ProductGrid products={result.products} />
      ) : (
        <div className="empty-state">
          <p className="eyebrow">{categoryHeading.toUpperCase()}</p>
          <h2>{result.configured ? (result.unavailable ? "The catalog is temporarily unavailable." : "No published products in this selection.") : "The catalog is not connected yet."}</h2>
          <p>{result.configured ? (result.unavailable ? "Please try again later." : "Published Naffeez products will appear here when the store team adds them.") : "Connect the approved Naffeez Supabase project to load real products, prices, variants and availability."}</p>
          {search && <Link className="button button--secondary" href="/shop">Clear search</Link>}
        </div>
      )}
    </div>
  );
}
