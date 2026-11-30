import Link from "next/link";
import Image from "next/image";
import { getPublishedJournalArticles } from "@/lib/journal/queries";

export const metadata = { title: "Journal" };

export default async function JournalPage() {
  const articles = await getPublishedJournalArticles(30);
  return (
    <div className="container page-section--compact">
      <header className="page-intro">
        <p className="eyebrow">THE NAFFEEZ JOURNAL</p>
        <h1>Notes on modern dressing.</h1>
        <p>Stories on fit, fabric and everyday style, published by the Naffeez editorial team.</p>
      </header>
      {articles.length ? <div className="journal-articles-grid">
        {articles.map((article) => <article className="journal-article-card" key={article.id}>
          <Link href={"/journal/" + article.slug} className="journal-article-card__media">
            {article.cover_url
              ? <Image src={article.cover_url} alt={article.cover_alt_text || article.title} fill sizes="(max-width: 720px) 100vw, 33vw" unoptimized />
              : <span className="image-empty"><strong>NAFFEEZ JOURNAL</strong><small>{article.category}</small></span>}
          </Link>
          <div className="journal-article-card__body">
            <p className="eyebrow">{article.category.toUpperCase()} {article.is_featured ? "· FEATURED" : ""}</p>
            <h2><Link href={"/journal/" + article.slug}>{article.title}</Link></h2>
            {article.excerpt && <p>{article.excerpt}</p>}
            <span className="journal-article-card__meta">{article.author_name} · {article.published_at ? new Date(article.published_at).toLocaleDateString("en-PK", { year: "numeric", month: "short", day: "numeric" }) : ""}</span>
            <Link className="text-link" href={"/journal/" + article.slug}>Read article ↗</Link>
          </div>
        </article>)}
      </div> : <div className="empty-state">
        <h2>Editorial stories are being prepared.</h2>
        <p>Only articles published by the Naffeez team will appear here.</p>
        <Link className="button button--secondary" href="/shop">Explore the collection</Link>
      </div>}
    </div>
  );
}
