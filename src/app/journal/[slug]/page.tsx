import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getPublishedJournalArticle } from "@/lib/journal/queries";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublishedJournalArticle(slug);
  return {
    title: article?.title || "Journal",
    description: article?.excerpt || "Stories on fit, fabric and everyday style from Naffeez."
  };
}

function renderArticleBody(body: string) {
  return body.split(/\n{2,}/).map((block, index) => {
    const trimmed = block.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("### ")) return <h3 key={index}>{trimmed.slice(4)}</h3>;
    if (trimmed.startsWith("## ")) return <h2 key={index}>{trimmed.slice(3)}</h2>;
    if (trimmed.startsWith("# ")) return <h2 key={index}>{trimmed.slice(2)}</h2>;
    const lines = trimmed.split(/\r?\n/);
    if (lines.every((line) => /^[-*] /.test(line))) {
      return <ul key={index}>{lines.map((line, itemIndex) => <li key={itemIndex}>{line.slice(2)}</li>)}</ul>;
    }
    return <p key={index}>{trimmed}</p>;
  });
}

export default async function JournalArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const article = await getPublishedJournalArticle(slug);
  if (!article) notFound();

  return <article className="container journal-article-page">
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <Link href="/">Home</Link> / <Link href="/journal">Journal</Link> / {article.title}
    </nav>
    <header className="journal-article-page__header">
      <p className="eyebrow">{article.category.toUpperCase()} {article.is_featured ? "· FEATURED" : ""}</p>
      <h1>{article.title}</h1>
      {article.excerpt && <p>{article.excerpt}</p>}
      <span>{article.author_name} · {article.published_at ? new Date(article.published_at).toLocaleDateString("en-PK", { year: "numeric", month: "long", day: "numeric" }) : ""}</span>
    </header>
    {article.cover_url && <div className="journal-article-page__cover">
      <Image src={article.cover_url} alt={article.cover_alt_text || article.title} fill priority sizes="(max-width: 900px) 100vw, 1100px" unoptimized />
    </div>}
    <div className="journal-article-page__body">{renderArticleBody(article.body_markdown)}</div>
    <footer className="journal-article-page__footer"><Link className="button button--secondary" href="/journal">Back to Journal</Link></footer>
  </article>;
}
