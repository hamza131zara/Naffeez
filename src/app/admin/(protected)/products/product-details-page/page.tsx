import type { Metadata } from "next";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS, normalizeProductDetailPageSettings } from "@/lib/storefront/product-detail-settings";
import { saveProductDetailPageSettings } from "./actions";

export const metadata: Metadata = { title: "Product Details Page Settings" };

export default async function ProductDetailsPageSettings({ searchParams }: {
  searchParams: Promise<{ updated?: string; error?: string }>;
}) {
  await requireAdminPermission("products.manage");
  const params = await searchParams;
  const admin = createSupabaseAdminClient();
  const environment = await getDeploymentEnvironment();
  const { data: row } = await admin.from("storefront_content")
    .select("value_json,is_published")
    .eq("key", "product_detail_page")
    .eq("deployment_environment", environment)
    .maybeSingle();
  const settings = normalizeProductDetailPageSettings(row?.value_json ?? DEFAULT_PRODUCT_DETAIL_PAGE_SETTINGS);

  return (
    <div className="admin-content">
      <header className="admin-page-heading">
        <div>
          <p className="eyebrow">PRODUCT CATALOGUE · STOREFRONT</p>
          <h1>Product details page</h1>
          <p>Manage the product-page label and related-products recommendations. Settings are kept separate for Staging and Production.</p>
        </div>
        <span className="admin-role-pill">{environment.toUpperCase()}</span>
      </header>

      {params.updated && <p className="auth-message auth-message--success" role="status">Product details page settings saved successfully.</p>}
      {params.error && <p className="auth-message auth-message--error" role="alert">
        {params.error === "validation" ? "Check the settings and try again." : "Settings could not be saved. Please try again."}
      </p>}

      <form action={saveProductDetailPageSettings} className="admin-campaign-form">
        <section className="admin-settings-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="eyebrow">PRODUCT INFORMATION</p>
              <h2>Product Studio label</h2>
              <p>This small label appears above the product name on product details pages. Leave it empty to remove it completely.</p>
            </div>
          </div>
          <label className="admin-field">
            <span>Product details eyebrow (optional)</span>
            <input name="productEyebrow" maxLength={80} defaultValue={settings.productEyebrow} placeholder="NAFFEEZ PRODUCT STUDIO" />
          </label>
        </section>

        <section className="admin-settings-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="eyebrow">AUTOMATIC PRODUCT DISCOVERY</p>
              <h2>Related pieces</h2>
              <p>Products are matched automatically to the item being viewed. No manual carousel assignments are needed.</p>
            </div>
          </div>
          <label className="admin-checkbox">
            <input type="checkbox" name="recommendationsEnabled" defaultChecked={settings.recommendationsEnabled} />
            Show related pieces on product pages
          </label>
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>Eyebrow</span>
              <input name="recommendationsEyebrow" maxLength={80} defaultValue={settings.recommendationsEyebrow} />
            </label>
            <label className="admin-field">
              <span>Section title</span>
              <input name="recommendationsTitle" maxLength={120} defaultValue={settings.recommendationsTitle} />
            </label>
            <label className="admin-field admin-field--wide">
              <span>Section description</span>
              <textarea name="recommendationsDescription" rows={3} maxLength={300} defaultValue={settings.recommendationsDescription} />
            </label>
            <label className="admin-field">
              <span>Maximum related products</span>
              <input name="recommendationsMaxProducts" type="number" min={2} max={8} step={1} defaultValue={settings.recommendationsMaxProducts} />
              <small>Between 2 and 8 products. The current product is never repeated here.</small>
            </label>
            <label className="admin-field">
              <span>Recommendation category scope</span>
              <select name="recommendationsScope" defaultValue={settings.recommendationsScope}>
                <option value="subcategory">Exact subcategory only (recommended)</option>
                <option value="main-category">Same main category and matching product family</option>
              </select>
              <small>Recommended: exact subcategory. A hoodie page then shows other hoodies, and a trouser page shows trousers. Broader mode can include matching sibling subcategories under TOPS or BOTTOMS.</small>
            </label>
            <label className="admin-field">
              <span>Product display layout</span>
              <select name="recommendationsLayout" defaultValue={settings.recommendationsLayout}>
                <option value="automatic">Automatic — carousel with 4+ matches, grid with 2–3</option>
                <option value="grid">Always use a grid</option>
              </select>
              <small>Automatic is best for a small catalogue. Fewer than two related products hides the section instead of showing an empty or repetitive carousel.</small>
            </label>
          </div>
          <div className="form-note">
            Matching products are ranked by exact category, stock availability, season, wishlist and recently viewed interests. Those interest signals only change the order of relevant products; they never add unrelated categories.
          </div>
        </section>

        <section className="admin-settings-panel admin-campaign-publish">
          <label className="admin-checkbox">
            <input type="checkbox" name="published" defaultChecked={row?.is_published ?? true} />
            Publish product details page settings
          </label>
          <p className="form-note">Settings are saved only for the {environment.toUpperCase()} environment. Uncheck Publish to save a draft without changing what customers see.</p>
          <button className="button button--primary" type="submit">Save product details settings</button>
        </section>
      </form>
    </div>
  );
}
