import type { StorePage } from "@/lib/storefront/pages";

function renderMarkdown(body: string) {
  return body.split(/\n{2,}/).map((block, index) => {
    const value = block.trim();
    if (!value) return null;
    if (value.startsWith("### ")) return <h3 key={index}>{value.slice(4)}</h3>;
    if (value.startsWith("## ")) return <h2 key={index}>{value.slice(3)}</h2>;
    if (value.startsWith("# ")) return <h2 key={index}>{value.slice(2)}</h2>;

    const lines = value.split(/\r?\n/);
    if (lines.every((line) => /^[-*] /.test(line))) {
      return <ul key={index}>{lines.map((line, item) => <li key={item}>{line.slice(2)}</li>)}</ul>;
    }
    if (lines.every((line) => /^\d+\. /.test(line))) {
      return <ol key={index}>{lines.map((line, item) => <li key={item}>{line.replace(/^\d+\. /, "")}</li>)}</ol>;
    }
    return <p key={index}>{value}</p>;
  });
}

export function StorePageRenderer({ page, eyebrow = "NAFFEEZ" }: {
  page: StorePage;
  eyebrow?: string;
}) {
  return <div className="container page-section--compact store-page">
    <header className="page-intro">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{page.title}</h1>
      {page.meta_description && <p>{page.meta_description}</p>}
    </header>
    <article className="store-page__body">{renderMarkdown(page.body_markdown)}</article>
  </div>;
}
