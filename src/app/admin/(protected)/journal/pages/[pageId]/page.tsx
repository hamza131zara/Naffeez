import Link from "next/link";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { updateStorePage } from "../../pages-actions";

export const metadata = { title: "Edit Store Page" };

const PAGE_OPTIONS = [
  ["about", "Our Story"],
  ["shipping-returns", "Shipping & Returns"],
  ["faqs", "FAQs"],
  ["size-guide", "Size Guide"],
  ["privacy", "Privacy Policy"],
  ["terms", "Terms & Conditions"]
] as const;

export default async function StorePageEditor({ params, searchParams }: {
  params: Promise<{ pageId: string }>;
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  await requireAdminPermission("pages.manage");
  const { pageId } = await params;
  const notices = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(pageId)) notFound();

  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: page } = await admin.from("store_pages").select("*")
    .eq("id", pageId)
    .eq("deployment_environment", environment)
    .maybeSingle();
  if (!page) notFound();

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">JOURNAL & PAGES / STORE PAGE</p><h1>{page.title}</h1>
        <p>Edit the customer-facing page for {environment === "staging" ? "Staging" : "Production"} only.</p></div>
      <Link className="button button--secondary" href="/admin/journal">Back to Journal & Pages</Link>
    </header>
    {notices.error && <p className="auth-message auth-message--error" role="alert">The page could not be saved ({notices.error}).</p>}
    {(notices.created || notices.updated) && <p className="auth-message auth-message--success" role="status">Page saved successfully.</p>}

    <section className="admin-settings-panel">
      <div className="admin-panel-heading">
        <div><p className="eyebrow">STORE PAGE CMS</p><h2>Content and publishing</h2>
          <p>Unpublished pages continue to show the safe built-in fallback copy on the storefront.</p></div>
        <span className={"admin-status-pill " + (page.status === "published" ? "is-published" : "")}>{page.status}</span>
      </div>
      <form action={updateStorePage} className="admin-form-grid">
        <input type="hidden" name="pageId" value={page.id} />
        <label className="admin-field"><span>Page route</span>
          <select name="slug" defaultValue={page.slug}>
            {PAGE_OPTIONS.map(([slug, label]) => <option value={slug} key={slug}>{label} · /{slug}</option>)}
          </select>
        </label>
        <label className="admin-field"><span>Page title</span><input name="title" required minLength={3} maxLength={160} defaultValue={page.title} /></label>
        <label className="admin-field admin-field--wide"><span>SEO description</span><textarea name="meta_description" rows={2} maxLength={360} defaultValue={page.meta_description || ""} /></label>
        <label className="admin-field"><span>Publication status</span>
          <select name="status" defaultValue={page.status}>
            <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
          </select>
        </label>
        <label className="admin-field admin-field--wide"><span>Page content (Markdown)</span>
          <textarea name="body_markdown" rows={18} required minLength={10} maxLength={40000} defaultValue={page.body_markdown} />
          <small>Supported: headings (#, ##, ###), paragraphs, and ordered or unordered lists. Raw HTML is not rendered.</small>
        </label>
        <button className="button button--primary" type="submit">Save page</button>
      </form>
    </section>
  </div>;
}
