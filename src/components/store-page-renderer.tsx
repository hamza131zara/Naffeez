import Image from "next/image";
import Link from "next/link";
import type { StorePage } from "@/lib/storefront/pages";

function renderMarkdown(body: string) {
  return body.split(/\n{2,}/).map((block, index) => {
    const value = block.trim();
    if (!value) return null;
    const imageMatch = value.match(/^!\[([^\]]*)\]\((https:\/\/images\.unsplash\.com\/[^)\s]+)\)$/);
    if (imageMatch) {
      return <figure className="store-page__figure" key={index}>
        <Image src={imageMatch[2]} alt={imageMatch[1] || "Naffeez editorial sample"} width={1800} height={1100} unoptimized />
        {imageMatch[1] && <figcaption>{imageMatch[1]}</figcaption>}
      </figure>;
    }
    const buttonMatch = value.match(/^\[\[button:\s*(.*?)\s*\|\s*(\/[^|\s]*)\s*\]\]$/);
    if (buttonMatch && buttonMatch[2].startsWith("/") && !buttonMatch[2].startsWith("//")) {
      return <p className="store-page__cta" key={index}><Link className="button button--primary" href={buttonMatch[2]}>{buttonMatch[1]}</Link></p>;
    }
    if (value.startsWith("> ")) return <blockquote className="store-page__notice" key={index}>{value.slice(2)}</blockquote>;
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
