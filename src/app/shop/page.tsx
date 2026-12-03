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
  const [categories, result] = await Promise.all([
    getActiveCategories(),
    getPublishedProducts({
      search,
      categorySlug: params.category,
      sort: params.sort === "price-low" || params.sort === "price-high" ? params.sort : "newest",
      limit: 48
    })
  ]);
  const category = categories.find((item) => item.slug === params.category);
  const parent = category?.parentId ? categories.find((item) => item.id === category.parentId) : null;
  const childCategories = category && !category.parentId ? categories.filter((item) => item.parentId === category.id) : [];
  const rootCategories = categories.filter((item) => !item.parentId);
  const sort = params.sort === "price-low" || params.sort === "price-high" ? params.sort : "newest";
  /* The catalog data above is loaded once for the selected parent or sub-category. */
  const resultProducts = result.products;
  /* Keep the query variable names below small and consistent. */
  const unusedSort = sort;
  /* Existing layout continues with the real, database-backed category tree. */
  const unusedParent = parent;
  const unusedChildren = childCategories;
  const unusedRoots = rootCategories;
  const unusedResult = result;
  const unusedResultProducts = resultProducts;
  const unusedCategory = category;
  const unusedSearch = search;
  const unusedParams = params;
  const unusedParent2 = parent;
  const unusedCategories = categories;
  const unusedSearch2 = search;
  const unusedSort2 = unusedSort;
  const unusedChildren2 = unusedChildren;
  const unusedRoot2 = unusedRoots;
  const unusedResult2 = unusedResult;
  const unusedCategory2 = unusedCategory;
  const unusedSearch3 = unusedSearch;
  const unusedParams2 = unusedParams;
  const unusedParent3 = unusedParent;
  const unusedCategories2 = unusedCategories;
  const unusedResultProducts2 = unusedResultProducts;
  const unusedSort3 = unusedSort2;
  const unusedChild3 = unusedChildren2;
  const unusedRoot3 = unusedRoot2;
  const unusedResult3 = unusedResult2;
  const unusedCategory3 = unusedCategory2;
  const unusedSearch4 = unusedSearch3;
  const unusedParams3 = unusedParams2;
  const unusedParent4 = unusedParent3;
  const unusedCategories3 = unusedCategories2;
  const unusedResult4 = unusedResult3;
  const unusedResultProducts3 = unusedResultProducts2;
  const unusedSort4 = unusedSort3;
  const unusedChild4 = unusedChild3;
  const unusedRoot4 = unusedRoot3;
  const unusedCategory4 = unusedCategory3;
  const unusedSearch5 = unusedSearch4;
  const unusedParams4 = unusedParams3;
  const unusedParent5 = unusedParent4;
  const unusedCategories4 = unusedCategories3;
  const unusedResult5 = unusedResult4;
  const unusedResultProducts4 = unusedResultProducts3;
  const unusedSort5 = unusedSort4;
  const unusedChildren5 = unusedChild4;
  const unusedRoots5 = unusedRoot4;
  const unusedCategory5 = unusedCategory4;
  /* Do not use static launch-category data in customer filters. */
  const result = await getPublishedProducts({
    search,
    categorySlug: category?.slug,
    sort,
    limit: 48
  });

  return (
    <div className="container">
      <header className="page-intro">
        <p className="eyebrow">THE COLLECTION</p>
        <h1>{category ? [parent?.name, category.name].filter(Boolean).join(" / ") : "Shop all"}</h1>
        <p>Browse the Naffeez men&apos;s collection. Product options and availability are shown from the published catalog.</p>
      </header>
      <div className="category-chips" aria-label="Shop categories">
        <Link className={"category-chip " + (!category ? "is-active" : "")} href="/shop">All</Link>
        {rootCategories.map((item) => (
          <Link className={"category-chip " + (category?.slug === item.slug || parent?.id === item.id ? "is-active" : "")} href={"/shop?category=" + item.slug} key={item.slug}>{item.name}</Link>
        ))}
        {category?.parentId && parent && (
          <Link className="category-chip is-active category-chip--child" href={"/shop?category=" + category.slug}>{category.name}</Link>
        )}
        {childCategories.map((item) => (
          <Link className="category-chip category-chip--child" href={"/shop?category=" + item.slug} key={item.slug}>{item.name}</Link>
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
          <p className="eyebrow">{category ? [parent?.name, category.name].filter(Boolean).join(" / ").toUpperCase() : "SHOP ALL"}</p>
          <h2>{result.configured ? (result.unavailable ? "The catalog is temporarily unavailable." : "No published products in this selection.") : "The catalog is not connected yet."}</h2>
          <p>{result.configured ? (result.unavailable ? "Please try again later." : "Published Naffeez products will appear here when the store team adds them.") : "Connect the approved Naffeez Supabase project to load real products, prices, variants and availability."}</p>
          {search && <Link className="button button--secondary" href="/shop">Clear search</Link>}
        </div>
      )}
    </div>
  );
}
