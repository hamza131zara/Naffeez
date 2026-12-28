import type { Metadata } from "next";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { requireAdminPermission } from "@/lib/supabase/permissions";
import { normalizeProductDetailPageSettings } from "@/lib/storefront/product-detail-settings";
import { saveProductDetailPageSettings } from "./actions";

export const metadata: Metadata = { title: "Product Details Page Settings" };

export default async function ProductDetailsPageSettings({ searchParams }: {
  searchParams: Promise<{ updated?: string; error?: string }>;
}) {
  await requireAdminPermission("products.manage");
  const params = await searchParams;
  const [admin, environment] = [createSupabaseAdminClient(), await getDeploymentEnvironment()];
  const { data: row } = await admin.from("storefront_content")
    .select("value_json,is_published")
    .eq("key", "product_detail_page")
    .eq("deployment_environment", environment)
    .maybeSingle();
  const settings = normalizeProductDetailPageSettings(row?.value_json);

  return (
    <div className="admin-content">
      <header className="admin-page-heading">
        <div>
          <p className="eyebrow">PRODUCT CATALOGUE · STOREFRONT</p>
          <h1>Product details page</h1>
          <p>Manage the product-page label and the automatically related products area. These settings apply to published product pages in the current environment.</p>
        </div>
        <span className="admin-role-pill">{environment.toUpperCase()}</span>
      </header>

      {params.updated && <p className="auth-message auth-message--success" role="status">Product details page settings saved.</p>}
      {params.error && <p className="auth-message auth-message--error" role="alert">{params.error === "validation" ? "Check the settings and try again." : "Settings could not be saved. Please try again."}</p>}

      <form action={saveProductDetailPageSettings} className="admin-campaign-form">
        <section className="admin-settings-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="eyebrow">PRODUCT INFORMATION</p>
              <h2>Product Studio label</h2>
              <p>This small label appears above the product name on every product details page. Clear the field to remove it.</p>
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
              <h2>Related pieces section</h2>
              <p>No manual product assignment is needed. The system recommends products related to the product being viewed, then uses wishlist and recently viewed interests to rank eligible items.</p>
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
            <label className="admin-field admin-homepage-field--wide">
              <span>Section description</span>
              <textarea name="recommendationsDescription" rows={3} maxLength={300} defaultValue={settings.recommendationsDescription} />
            </label>
            <label className="admin-field">
              <span>Maximum related products</span>
              <input name="recommendationsMaxProducts" type="number" min={2} max={8} step={1} defaultValue={settings.recommendationsMaxProducts} />
              <small>Shows up to this number when enough matching products are available.</small>
            </label>
            <label className="admin-field">
              <span>Recommendation category scope</span>
              <select name="recommendationsScope" defaultValue={settings.recommendationsScope}>
                <option value="main-category">Same main category — include related subcategories</option>
                <option value="subcategory">Exact subcategory only</option>
              </select>
              <small>Recommended: same main category, so a hoodie page can include other TOPS/hoodies while trousers remain within BOTTOMS.</small>
            </label>
            <label className="admin-field">
              <span>Product display layout</span>
              <select name="recommendationsLayout" defaultValue={settings.recommendationsLayout}>
                <option value="automatic">Automatic — carousel with 4+, grid with 2–3</option>
                <option value="grid">Always use a grid</option>
              </select>
            </label>
          </div>
          <div className="form-note">
            Automatic mode avoids an empty or repetitive carousel: four or more matching products use the carousel; two or three use a static product grid; fewer than two hide the section. The current product is never repeated inside its own recommendations.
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
