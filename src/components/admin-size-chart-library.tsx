"use client";

import { useMemo, useState } from "react";
import { AdminSizeChartTable } from "@/components/admin-size-chart-table";
import { deleteCustomSizeGuide, saveCustomSizeGuide } from "@/app/admin/(protected)/store-settings/actions";

export type SizeChartCategoryOption = {
  slug: string;
  name: string;
  parentSlug: "tops" | "bottoms";
  groupLabel: "TOPS" | "BOTTOMS";
};

export type ReusableSizeChart = {
  slug: string;
  title: string;
  group: string;
  categorySlug: string;
  categoryName: string;
  enabled: boolean;
  chart: string;
  note: string;
  diagramUrl: string;
  measurementGuide: string;
  isSample: boolean;
};

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 110).replace(/-+$/g, "");
}

function SizeChartEditor({
  categories,
  allowSampleMeasurements,
  chart,
  onCancel
}: {
  categories: SizeChartCategoryOption[];
  allowSampleMeasurements: boolean;
  chart?: ReusableSizeChart;
  onCancel?: () => void;
}) {
  const [categorySlug, setCategorySlug] = useState(
    chart?.categorySlug || categories[0]?.slug || ""
  );
  const [title, setTitle] = useState(chart?.title || "");
  const category = categories.find((item) => item.slug === categorySlug);
  const generatedSlug = chart?.slug || slugify((categorySlug ? categorySlug + "-" : "") + title);
  const displayCategory = category?.name || "Select a subcategory";
  const groupLabel = category?.groupLabel || "TOPS";

  return (
    <form action={saveCustomSizeGuide} className="admin-form-grid admin-size-chart-editor-form" encType="multipart/form-data">
      <input type="hidden" name="custom_slug" value={generatedSlug} />
      <input type="hidden" name="custom_group" value={category?.parentSlug || "tops"} />
      <label className="admin-field">
        <span>Chart title</span>
        <input
          name="custom_title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          minLength={2}
          maxLength={120}
          placeholder="e.g. Classic Casual Shirt Fit"
        />
      </label>
      <label className="admin-field">
        <span>Product subcategory</span>
        <select
          name="custom_category_slug"
          value={categorySlug}
          onChange={(event) => setCategorySlug(event.target.value)}
          required
        >
          {categories.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.groupLabel} · {item.name}
            </option>
          ))}
        </select>
        <small>Products assigned to this subcategory can use this chart. You can select a different chart on an individual product.</small>
      </label>
      <div className="admin-field admin-field--wide">
        <AdminSizeChartTable
          key={categorySlug + ":" + (chart?.slug || "new")}
          name="custom_chart"
          defaultValue={chart?.chart || ""}
          categoryName={displayCategory}
          groupLabel={groupLabel}
        />
      </div>
      <label className="admin-field admin-field--wide">
        <span>Customer note (optional)</span>
        <textarea name="custom_note" rows={2} maxLength={500} defaultValue={chart?.note || ""} />
      </label>
      <label className="admin-field">
        <span>Measurement diagram URL (optional)</span>
        <input name="custom_diagram_url" type="url" maxLength={2048} defaultValue={chart?.diagramUrl || ""} placeholder="https://…" />
      </label>
      <label className="admin-field">
        <span>Upload or replace measurement diagram</span>
        <input name="custom_diagram_file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" />
        <small>Leave empty to keep the current diagram. JPEG, PNG, WebP or AVIF · up to 8 MiB.</small>
      </label>
      <label className="admin-field admin-field--wide">
        <span>How to measure (one instruction per line)</span>
        <textarea name="custom_measurement_guide" rows={3} maxLength={2000} defaultValue={chart?.measurementGuide || ""} placeholder="Chest: Measure across the garment below the armhole." />
      </label>
      <label className="admin-checkbox">
        <input type="checkbox" name="custom_enabled" defaultChecked={chart?.enabled ?? true} />
        Publish this chart for product selection
      </label>
      {allowSampleMeasurements && <label className="admin-checkbox">
        <input type="checkbox" name="custom_sample" defaultChecked={chart?.isSample ?? false} />
        Mark as Staging sample measurements
      </label>}
      {!allowSampleMeasurements && <input type="hidden" name="custom_sample" value="off" />}
      <div className="admin-size-chart-editor-form__actions">
        <button className="button button--primary" type="submit">{chart ? "Save reusable chart" : "Create reusable chart"}</button>
        {onCancel && <button className="button button--secondary" type="button" onClick={onCancel}>Cancel</button>}
      </div>
      {chart && <p className="admin-field-help admin-field--wide">Chart ID: {chart.slug}. Existing product assignments stay connected when you edit this chart.</p>}
    </form>
  );
}

export function AdminSizeChartLibrary({
  charts,
  categories,
  allowSampleMeasurements
}: {
  charts: ReusableSizeChart[];
  categories: SizeChartCategoryOption[];
  allowSampleMeasurements: boolean;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const sortedCharts = useMemo(() => [...charts].sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
  ), [charts]);
  const editingChart = sortedCharts.find((item) => item.slug === editingSlug);

  return (
    <section className="admin-settings-panel admin-size-chart-library">
      <div className="admin-panel-heading">
        <div>
          <p className="eyebrow">REUSABLE CHART LIBRARY</p>
          <h2>Saved size charts</h2>
          <p>Each chart has a title, TOPS/BOTTOMS group and subcategory. Assign the appropriate chart to a product when you create or edit it.</p>
        </div>
        <span className="admin-status-pill">{sortedCharts.length} saved</span>
      </div>
      <div className="admin-size-chart-library__toolbar">
        <button className="button button--primary" type="button" onClick={() => { setCreateOpen((value) => !value); setEditingSlug(null); }}>
          {createOpen ? "Close new chart" : "+ Add size chart"}
        </button>
      </div>
      {createOpen && <section className="admin-size-chart-editor-card">
        <div className="admin-panel-heading"><div><p className="eyebrow">NEW CHART</p><h3>Create a reusable chart</h3></div></div>
        {categories.length
          ? <SizeChartEditor categories={categories} allowSampleMeasurements={allowSampleMeasurements} onCancel={() => setCreateOpen(false)} />
          : <p className="auth-message auth-message--error">Create an active TOPS or BOTTOMS subcategory before adding a chart.</p>}
      </section>}
      <div className="admin-table-wrap">
        <table className="admin-table admin-size-chart-library__table">
          <thead><tr><th>Chart title</th><th>Category</th><th>Subcategory</th><th>Publication</th><th>Actions</th></tr></thead>
          <tbody>
            {sortedCharts.map((chart) => {
              const assignedCategory = categories.find((item) => item.slug === chart.categorySlug);
              return <tr key={chart.slug}>
                <td><strong>{chart.title}</strong><small>/{chart.slug}</small></td>
                <td>{assignedCategory?.groupLabel || chart.group.toUpperCase()}</td>
                <td>{assignedCategory?.name || chart.categoryName || "Not assigned"}</td>
                <td><span className={"admin-status-pill " + (chart.enabled ? "is-published" : "")}>{chart.enabled ? "Published" : "Disabled"}</span></td>
                <td>
                  <details className="admin-size-chart-menu">
                    <summary aria-label={"Actions for " + chart.title}>⋯</summary>
                    <div className="admin-size-chart-menu__items">
                      <button type="button" onClick={() => { setEditingSlug(editingSlug === chart.slug ? null : chart.slug); setCreateOpen(false); }}>
                        {editingSlug === chart.slug ? "Close editor" : "Edit chart"}
                      </button>
                      <form action={deleteCustomSizeGuide} onSubmit={(event) => {
                        if (!window.confirm("Remove “" + chart.title + "”? Products assigned to this chart must be reassigned first.")) {
                          event.preventDefault();
                        }
                      }}>
                        <input type="hidden" name="custom_slug" value={chart.slug} />
                        <button type="submit" className="text-action--danger">Remove chart</button>
                      </form>
                    </div>
                  </details>
                </td>
              </tr>;
            })}
            {!sortedCharts.length && <tr><td colSpan={5}>No reusable size charts have been saved yet. Add a chart above to start the library.</td></tr>}
          </tbody>
        </table>
      </div>
      {editingChart && <section className="admin-size-chart-editor-card">
        <div className="admin-panel-heading">
          <div><p className="eyebrow">EDIT CHART</p><h3>{editingChart.title}</h3></div>
          <button type="button" className="text-action" onClick={() => setEditingSlug(null)}>Close</button>
        </div>
        <SizeChartEditor
          key={editingChart.slug}
          chart={editingChart}
          categories={categories}
          allowSampleMeasurements={allowSampleMeasurements}
          onCancel={() => setEditingSlug(null)}
        />
      </section>}
      <p className="form-note">A chart cannot be removed while any product is assigned to it. Open the product and select a different chart first.</p>
    </section>
  );
}
