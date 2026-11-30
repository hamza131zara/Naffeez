import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { createJournalArticle } from "./actions";
import { createStorePage } from "./pages-actions";

export const metadata = { title: "Journal & Pages" };

const STORE_PAGE_OPTIONS = [
  ["about", "Our Story"], ["shipping-returns", "Shipping & Returns"], ["faqs", "FAQs"],
  ["size-guide", "Size Guide"], ["privacy", "Privacy Policy"], ["terms", "Terms & Conditions"]
] as const;

export default async function AdminJournalPage({ searchParams }: {
  searchParams: Promise<{ error?: string; deleted?: string }>;
}) {
  await requireAdminPermission("journal.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const [{ data: articles }, { data: pages }] = await Promise.all([
    admin.from("journal_articles")
      .select("id,title,slug,category,status,is_featured,published_at,updated_at,author_name")
      .eq("deployment_environment", environment)
      .order("updated_at", { ascending: false })
      .limit(100),
    admin.from("store_pages")
      .select("id,title,slug,status,updated_at")
      .eq("deployment_environment", environment)
      .order("updated_at", { ascending: false })
  ]);
  const existingPageSlugs = new Set((pages || []).map((page) => page.slug));
  const availablePages = STORE_PAGE_OPTIONS.filter(([slug]) => !existingPageSlugs.has(slug));

  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">WEBSITE CONTROL CENTER</p><h1>Journal & Pages</h1>
      <p>Write, edit and publish customer-facing editorial content.</p></div>
      <span className="admin-role-pill">{(articles || []).length} articles</span></header>
    {params.error && <p className="auth-message auth-message--error" role="alert">The Journal operation could not be completed ({params.error}).</p>}
    {params.deleted && <p className="auth-message auth-message--success" role="status">Article deleted.</p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">EDITORIAL CMS</p><h2>Create an article</h2>
        <p>Drafts are private. Publishing makes the article visible at its public Journal URL.</p></div></div>
      <form action={createJournalArticle} className="admin-form-grid">
        <label className="admin-field"><span>Article title</span><input name="title" required minLength={3} maxLength={160} /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="choosing-the-right-fit" /></label>
        <label className="admin-field"><span>Category</span><select name="category" defaultValue="style"><option value="style">Style</option><option value="fabric">Fabric</option><option value="care">Care</option><option value="news">News</option></select></label>
        <label className="admin-field"><span>Author display name</span><input name="author_name" defaultValue="Naffeez Editorial" maxLength={100} /></label>
        <label className="admin-field"><span>Initial status</span><select name="status" defaultValue="draft"><option value="draft">Draft</option><option value="published">Publish</option><option value="archived">Archive</option></select></label>
        <label className="admin-checkbox"><input type="checkbox" name="is_featured" /> Feature this article</label>
        <label className="admin-field admin-field--wide"><span>Excerpt</span><textarea name="excerpt" rows={2} maxLength={360} /></label>
        <label className="admin-field admin-field--wide"><span>Article body (Markdown)</span><textarea name="body_markdown" rows={8} maxLength={60000} placeholder="# Heading&#10;&#10;Write your article here. Markdown headings and paragraphs are supported." /></label>
        <button className="button button--primary" type="submit">Create article</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">CONTENT LIBRARY</p><h2>All articles</h2></div></div>
      {(articles || []).length ? <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>Article</th><th>Category</th><th>Status</th><th>Featured</th><th>Updated</th><th></th></tr></thead>
        <tbody>{(articles || []).map((article) => <tr key={article.id}>
          <td><strong>{article.title}</strong><small>/{article.slug}</small></td>
          <td>{article.category}</td>
          <td><span className={"admin-status-pill " + (article.status === "published" ? "is-published" : "")}>{article.status}</span></td>
          <td>{article.is_featured ? "Yes" : "No"}</td>
          <td>{new Date(article.updated_at).toLocaleDateString("en-PK")}</td>
          <td><Link className="text-action" href={"/admin/journal/" + article.id}>Edit</Link></td>
        </tr>)}</tbody>
      </table></div> : <div className="empty-state"><h2>No articles yet.</h2><p>Create a draft and publish it when editorial review is complete.</p></div>}
    </section>
    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">STATIC STORE PAGES</p><h2>Manage website pages</h2>
        <p>Edit the Our Story, Shipping & Returns, FAQs, Size Guide, Privacy and Terms pages. Staging content is kept separate from Production.</p></div>
        <span className="admin-role-pill">{(pages || []).length} pages</span>
      </div>
      {availablePages.length > 0 ? <form action={createStorePage} className="admin-form-grid">
        <label className="admin-field"><span>Page route</span><select name="slug" defaultValue={availablePages[0][0]}>
          {availablePages.map(([slug, label]) => <option value={slug} key={slug}>{label} · /{slug}</option>)}
        </select></label>
        <label className="admin-field"><span>Page title</span><input name="title" required minLength={3} maxLength={160} placeholder="Enter the approved page title" /></label>
        <label className="admin-field admin-field--wide"><span>SEO description</span><textarea name="meta_description" rows={2} maxLength={360} /></label>
        <label className="admin-field"><span>Initial status</span><select name="status" defaultValue="draft"><option value="draft">Draft</option><option value="published">Publish</option><option value="archived">Archive</option></select></label>
        <label className="admin-field admin-field--wide"><span>Page content (Markdown)</span><textarea name="body_markdown" rows={7} required minLength={10} maxLength={40000} placeholder="# Main heading&#10;&#10;Write approved customer-facing content here." /></label>
        <button className="button button--primary" type="submit">Create store page</button>
      </form> : <p className="admin-field-help">All six built-in store pages already have CMS records. Use Edit to update them.</p>}
      {(pages || []).length ? <div className="admin-table-wrap admin-pages-table"><table className="admin-table">
        <thead><tr><th>Page</th><th>Route</th><th>Status</th><th>Updated</th><th></th></tr></thead>
        <tbody>{(pages || []).map((page) => <tr key={page.id}>
          <td><strong>{page.title}</strong></td>
          <td>/{page.slug}</td>
          <td><span className={"admin-status-pill " + (page.status === "published" ? "is-published" : "")}>{page.status}</span></td>
          <td>{new Date(page.updated_at).toLocaleDateString("en-PK")}</td>
          <td><Link className="text-action" href={"/admin/journal/pages/" + page.id}>Edit</Link></td>
        </tr>)}</tbody>
      </table></div> : <div className="empty-state"><p>No editable store pages yet. Create a draft above and publish it after review.</p></div>}
    </section>
  </div>;
}
