import Link from "next/link";

type ProductSection = "all" | "new" | "categories";

const SECTIONS: Array<{ id: ProductSection; number: string; title: string; description: string; href: string }> = [
  { id: "all", number: "01", title: "All products", description: "Browse, edit, publish and preview products.", href: "/admin/products/all" },
  { id: "new", number: "02", title: "Add new product", description: "Enter product details and create a draft.", href: "/admin/products/new" },
  { id: "categories", number: "03", title: "Categories & sub-categories", description: "Organise TOPS, BOTTOMS and product types.", href: "/admin/products/categories" }
];

export function AdminProductSectionNav({ active }: { active: ProductSection }) {
  return <nav className="admin-product-section-nav" aria-label="Product management sections">
    {SECTIONS.map((section) => <Link
      key={section.id}
      href={section.href}
      className={"admin-product-section-nav__item" + (active === section.id ? " is-active" : "")}
      aria-current={active === section.id ? "page" : undefined}
    >
      <span className="admin-product-section-nav__number">{section.number}</span>
      <span className="admin-product-section-nav__copy">
        <strong>{section.title}</strong>
        <small>{section.description}</small>
      </span>
      <span className="admin-product-section-nav__arrow" aria-hidden="true">↗</span>
    </Link>)}
  </nav>;
}
