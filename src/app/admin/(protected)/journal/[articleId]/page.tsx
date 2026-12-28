import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { deleteJournalArticle, importJournalCoverFromUrl, updateJournalArticle, uploadJournalCover } from "../actions";

export const metadata = { title: "Edit Journal Article" };

export default async function AdminJournalArticlePage({ params, searchParams }: {
  params: Promise<{ articleId: string }>;
  searchParams: Promise<{ error?: string; mediaReason?: string; updated?: string; created?: string; "cover-updated"?: string }>;
}) {
  await requireAdminPermission("journal.manage");
  const { articleId } = await params;
  const messages = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(articleId)) notFound();
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: article } = await admin.from("journal_articles").select("*").eq("id", articleId).eq("deployment_environment", environment).maybeSingle();
  if (!article) notFound();
  let coverUrl: string | null = null;
  if (article.cover_storage_path) {
    try {
      const url = new URL(article.cover_storage_path);
      if (url.protocol === "https:" && url.hostname === "images.unsplash.com") coverUrl = url.toString();
    } catch {
      coverUrl = admin.storage.from("journal-media").getPublicUrl(article.cover_storage_path).data.publicUrl;
    }
    if (!coverUrl && !article.cover_storage_path.startsWith("https://")) {
      coverUrl = admin.storage.from("journal-media").getPublicUrl(article.cover_storage_path).data.publicUrl;
    }
  }

  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">JOURNAL / EDIT</p><h1>{article.title}</h1>
      <p>Preview and publish article content.</p></div>
      <Link className="button button--secondary" href="/admin/journal">Back to Journal</Link></header>
    {messages.error && <p className="auth-message auth-message--error" role="alert">
      {messages.error === "cover-import" ? <><span>The public cover image could not be imported.</span><br /><strong>Import details:</strong> {messages.mediaReason || "Use a publicly downloadable image URL or upload the file from your device."}</>
        : messages.error === "cover-link" ? "Paste an individual public HTTPS image URL."
        : messages.error === "cover-upload" ? "The cover was downloaded but could not be saved to journal storage."
        : "The article operation failed (" + messages.error + ")."}
    </p>}
    {(messages.updated || messages.created || messages["cover-updated"]) && <p className="auth-message auth-message--success" role="status">Article changes saved.</p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">ARTICLE EDITOR</p><h2>Content and publication</h2></div>
        <span className={"admin-status-pill " + (article.status === "published" ? "is-published" : "")}>{article.status}</span></div>
      <form action={updateJournalArticle} className="admin-form-grid">
        <input type="hidden" name="articleId" value={article.id} />
        <label className="admin-field"><span>Title</span><input name="title" required minLength={3} maxLength={160} defaultValue={article.title} /></label>
        <label className="admin-field"><span>URL slug</span><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={article.slug} /></label>
        <label className="admin-field"><span>Category</span><select name="category" defaultValue={article.category}><option value="style">Style</option><option value="fabric">Fabric</option><option value="care">Care</option><option value="news">News</option></select></label>
        <label className="admin-field"><span>Author display name</span><input name="author_name" maxLength={100} defaultValue={article.author_name} /></label>
        <label className="admin-field"><span>Status</span><select name="status" defaultValue={article.status}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="admin-checkbox"><input type="checkbox" name="is_featured" defaultChecked={article.is_featured} /> Feature this article</label>
        <label className="admin-field admin-field--wide"><span>Excerpt</span><textarea name="excerpt" rows={2} maxLength={360} defaultValue={article.excerpt || ""} /></label>
        <label className="admin-field admin-field--wide"><span>Article body (Markdown)</span><textarea name="body_markdown" rows={16} maxLength={60000} defaultValue={article.body_markdown} /></label>
        <button className="button button--primary" type="submit">Save article</button>
      </form>
    </section>

    <section className="admin-settings-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">COVER MEDIA</p><h2>Article image</h2>
        <p>JPEG, PNG, WebP or AVIF up to 8 MB. Published article covers are public.</p></div></div>
      {coverUrl && <div className="admin-journal-cover"><Image src={coverUrl} alt={article.cover_alt_text || article.title} width={1280} height={720} sizes="(max-width: 680px) 100vw, 640px" unoptimized /></div>}
      <form action={uploadJournalCover} className="admin-form-grid">
        <input type="hidden" name="articleId" value={article.id} />
        <label className="admin-field"><span>Choose cover image</span><input name="file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required /></label>
        <label className="admin-field"><span>Accessible alt text</span><input name="cover_alt_text" maxLength={240} defaultValue={article.cover_alt_text || article.title} /></label>
        <button className="button button--secondary" type="submit">Upload cover</button>
      </form>
      <form action={importJournalCoverFromUrl} className="admin-form-grid">
        <input type="hidden" name="articleId" value={article.id} />
        <label className="admin-field admin-field--wide"><span>Or import from a public URL / Google Drive / Pixabay / Pexels</span><input name="cover_url" type="url" maxLength={2048} placeholder="https://drive.google.com/file/d/…/view" required /></label>
        <label className="admin-field"><span>Accessible alt text</span><input name="cover_alt_text" maxLength={240} defaultValue={article.cover_alt_text || article.title} /></label>
        <p className="admin-field-help">Use a direct, downloadable JPEG/PNG/WebP/AVIF file URL, an individual Google Drive file shared as Anyone with the link · Viewer, or a Pixabay/Pexels page that exposes a downloadable image. If a provider returns 403, use its direct CDN file URL or the device-upload form above.</p>
        <button className="button button--secondary" type="submit">Import public cover</button>
      </form>
    </section>

    <section className="admin-settings-panel admin-danger-panel">
      <div className="admin-panel-heading"><div><p className="eyebrow">DANGER ZONE</p><h2>Delete article</h2></div></div>
      <form action={deleteJournalArticle}><input type="hidden" name="articleId" value={article.id} />
        <button className="button button--secondary" type="submit">Delete article permanently</button></form>
    </section>
  </div>;
}
