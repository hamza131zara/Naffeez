"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

export type CategorySizeGuide = {
  title: string;
  note: string;
  chart: string;
  isSample: boolean;
  diagramUrl?: string;
  measurementGuide?: string;
};

export function CategorySizeGuideDrawer({ open, onClose, guide, categoryLabel, selectedSize = "", onSelectSize }: {
  open: boolean;
  onClose: () => void;
  guide: CategorySizeGuide | null;
  categoryLabel: string;
  selectedSize?: string;
  onSelectSize: (size: string) => void;
}) {
  const table = useMemo(() => {
    const lines = (guide?.chart ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return lines.map((line) => line.split("|").map((cell) => cell.trim()));
  }, [guide?.chart]);
  const sizes = table.slice(1).map((row) => row[0]).filter(Boolean);
  const activeSize = selectedSize && sizes.includes(selectedSize) ? selectedSize : (sizes[0] ?? "");
  const [unit, setUnit] = useState<"cm" | "inch">("cm");

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const headers = table[0] ?? [];
  const displayHeader = (header: string) => {
    if (unit === "cm") return header.replace(/\(in(?:ches?)?\)/i, "(cm)");
    return header.replace(/\(cm\)/i, "(in)");
  };
  const displayValue = (header: string, value: string) => {
    if (!value.trim()) return "—";
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return value || "—";
    const isInches = /\(in(?:ches?)?\)|\bin\b/i.test(header);
    const isCm = /\(cm\)|\bcm\b/i.test(header);
    let converted = numeric;
    if (unit === "cm" && isInches) converted = numeric * 2.54;
    if (unit === "inch" && isCm) converted = numeric / 2.54;
    return Number(converted.toFixed(1)).toString();
  };
  const instructions = (guide?.measurementGuide ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  return (
    <div className="size-guide-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="size-guide-drawer" role="dialog" aria-modal="true" aria-labelledby="size-guide-title">
        <button type="button" className="size-guide-drawer__close" onClick={onClose} aria-label="Close size guide">×</button>
        <div className="size-guide-drawer__content">
          <header className="size-guide-drawer__header">
            <p className="eyebrow">NAFFEEZ SIZE GUIDE · {categoryLabel.toUpperCase()}</p>
            <h2 id="size-guide-title">{guide?.title || (categoryLabel + " Size Guide")}</h2>
            {guide?.isSample && <span className="sample-content-badge">STAGING SAMPLE MEASUREMENTS · NOT FOR FITTING</span>}
            {guide?.note && <p className="size-guide-drawer__note">{guide.note}</p>}
          </header>

          {headers.length > 1 && table.length > 1 ? (
            <div className="size-guide-drawer__main">
              <section className="size-guide-measurements">
                <div className="size-guide-section-heading">
                  <div>
                    <p className="eyebrow">GARMENT MEASUREMENTS</p>
                    <small>Choose a size row to apply it to the product.</small>
                  </div>
                  <div className="size-guide-units" aria-label="Measurement unit">
                    <button type="button" aria-pressed={unit === "cm"} onClick={() => setUnit("cm")}>CM</button>
                    <button type="button" aria-pressed={unit === "inch"} onClick={() => setUnit("inch")}>INCH</button>
                  </div>
                </div>
                <div className="size-guide-table-wrap" role="region" aria-label={categoryLabel + " measurements"} tabIndex={0}>
                  <table className="size-guide-table">
                    <thead><tr>{headers.map((header, index) => <th key={index} scope="col">{displayHeader(header)}</th>)}</tr></thead>
                    <tbody>
                      {table.slice(1).map((row, rowIndex) => (
                        <tr key={rowIndex} className={row[0] === activeSize ? "is-selected" : ""}>
                          <td><button className="size-guide-table__size" type="button" aria-pressed={row[0] === activeSize} onClick={() => onSelectSize(row[0] || "")}>{row[0] || "—"}</button></td>
                          {headers.slice(1).map((header, index) => <td key={index}>{displayValue(header, row[index + 1] ?? "")}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="size-guide-diagram">
                {guide?.diagramUrl ? (
                  <Image src={guide.diagramUrl} alt={categoryLabel + " garment measurement diagram"} width={720} height={560} unoptimized />
                ) : (
                  <svg viewBox="0 0 360 280" role="img" aria-label="Illustration of garment measurement positions">
                    <path d="M112 48 L145 28 Q180 48 215 28 L248 48 L298 80 L270 126 L242 110 L242 250 L118 250 L118 110 L90 126 L62 80 Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/>
                    <path d="M145 28 Q180 72 215 28" fill="none" stroke="currentColor" strokeWidth="2"/>
                    <path d="M120 135 L240 135" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5"/>
                    <path d="M180 78 L180 244" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5"/>
                    <path d="M120 135 L240 135 M180 78 L180 244" stroke="currentColor" strokeWidth="2"/>
                    <circle cx="180" cy="135" r="5" fill="currentColor"/>
                    <text x="249" y="130" fontSize="13" fill="currentColor">A · CHEST</text>
                    <text x="188" y="170" fontSize="13" fill="currentColor">B</text>
                    <text x="188" y="186" fontSize="11" fill="currentColor">LENGTH</text>
                    <text x="24" y="70" fontSize="12" fill="currentColor">C · SLEEVE</text>
                    <path d="M78 76 L98 100" stroke="currentColor" strokeWidth="1.5"/>
                  </svg>
                )}
                <p>GARMENT MEASUREMENT REFERENCE</p>
              </section>
            </div>
          ) : (
            <div className="size-guide-empty">
              <strong>Size chart preparation</strong>
              <p>The Naffeez team has not published measurements for this category yet.</p>
              <p>When a chart is added in Admin → Store Settings, it will appear here automatically.</p>
            </div>
          )}

          <section className="size-guide-instructions">
            <h3>How to measure</h3>
            {instructions.length ? instructions.map((line, index) => <p key={index}>{line}</p>) : (
              <>
                <p><strong>Chest:</strong> Measure straight across the garment below the armhole.</p>
                <p><strong>Body length:</strong> Measure from the highest shoulder point to the bottom hem.</p>
                <p><strong>Sleeve:</strong> Measure from the shoulder seam to the sleeve opening.</p>
              </>
            )}
          </section>
          <p className="size-guide-drawer__footnote">Measurements refer to the garment, not the body. Small variations may occur between designs. If you are between sizes, use the product fit description and contact Naffeez for help.</p>
        </div>
      </aside>
    </div>
  );
}
