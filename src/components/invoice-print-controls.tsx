"use client";

import { useMemo, useState } from "react";

const PRESETS = [
  { value: "A4", label: "A4 · 210 × 297 mm" },
  { value: "A5", label: "A5 · 148 × 210 mm" },
  { value: "LETTER", label: "Letter · 8.5 × 11 in" },
  { value: "THERMAL80", label: "Thermal receipt · 80 mm" },
  { value: "THERMAL58", label: "Thermal receipt · 58 mm" },
  { value: "LABEL4X6", label: "Parcel label · 4 × 6 in" },
  { value: "CUSTOM", label: "Custom dimensions" }
];

export function InvoicePaperControls({
  basePath,
  documentLabel = "Invoice",
  defaultFormat = "A4",
  accessToken
}: {
  basePath: string;
  documentLabel?: string;
  defaultFormat?: string;
  accessToken?: string;
}) {
  const [format, setFormat] = useState(defaultFormat);
  const [width, setWidth] = useState(format === "LABEL4X6" ? "4" : "210");
  const [height, setHeight] = useState(format === "LABEL4X6" ? "6" : "297");
  const [unit, setUnit] = useState<"mm" | "in">(format === "LABEL4X6" ? "in" : "mm");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [margin, setMargin] = useState("10");
  const [scale, setScale] = useState("100");

  const query = useMemo(() => {
    const params = new URLSearchParams({
      format,
      orientation,
      margin,
      scale,
      download: "0"
    });
    if (accessToken) params.set("access", accessToken);
    if (format === "CUSTOM") {
      params.set("width", width);
      params.set("height", height);
      params.set("unit", unit);
    }
    return params.toString();
  }, [format, orientation, margin, scale, width, height, unit, accessToken]);

  const downloadQuery = useMemo(() => query.replace("download=0", "download=1"), [query]);
  const openHref = basePath + "/pdf?" + query;
  const downloadHref = basePath + "/pdf?" + downloadQuery;

  function changeFormat(next: string) {
    setFormat(next);
    if (next === "LABEL4X6") { setWidth("4"); setHeight("6"); setUnit("in"); }
    else if (next === "CUSTOM") { setWidth("210"); setHeight("297"); setUnit("mm"); }
    else { setWidth("210"); setHeight("297"); setUnit("mm"); }
  }

  return (
    <section className="invoice-print-controls" aria-label={documentLabel + " print settings"}>
      <div className="invoice-print-controls__heading">
        <div>
          <p className="eyebrow">PRINT & PDF SETTINGS</p>
          <h2>Choose paper size</h2>
          <p>Preview the selected layout in a PDF before printing. Browser and printer settings can still affect the physical output.</p>
        </div>
      </div>
      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Paper preset</span>
          <select value={format} onChange={(event) => changeFormat(event.target.value)}>
            {PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Orientation</span>
          <select value={orientation} onChange={(event) => setOrientation(event.target.value as "portrait" | "landscape")}>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>
        {format === "CUSTOM" && <>
          <label className="admin-field">
            <span>Width</span>
            <input type="number" min="40" max="450" step="1" value={width} onChange={(event) => setWidth(event.target.value)} required />
          </label>
          <label className="admin-field">
            <span>Height</span>
            <input type="number" min="40" max="1000" step="1" value={height} onChange={(event) => setHeight(event.target.value)} required />
          </label>
          <label className="admin-field">
            <span>Measurement unit</span>
            <select value={unit} onChange={(event) => setUnit(event.target.value as "mm" | "in")}>
              <option value="mm">Millimetres</option>
              <option value="in">Inches</option>
            </select>
          </label>
        </>}
        <label className="admin-field">
          <span>Margins (mm)</span>
          <input type="number" min="0" max="30" step="1" value={margin} onChange={(event) => setMargin(event.target.value)} />
        </label>
        <label className="admin-field">
          <span>Scale ({scale}%)</span>
          <input type="range" min="70" max="125" step="5" value={scale} onChange={(event) => setScale(event.target.value)} />
        </label>
      </div>
      <div className="invoice-print-controls__actions">
        <a className="button button--primary" href={openHref} target="_blank" rel="noreferrer">Open / Print PDF</a>
        <a className="button button--secondary" href={downloadHref}>Download PDF</a>
      </div>
      <p className="form-note">Invoice totals and order records are immutable. These settings change the document layout only.</p>
    </section>
  );
}
