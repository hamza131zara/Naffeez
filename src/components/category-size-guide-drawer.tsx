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
  const isBottoms = /bottom|trouser|pant/i.test(categoryLabel)
    || headers.some((header) => /waist|hip|inseam|outseam|thigh|rise/i.test(header));
  const fallbackInstructions = headers.slice(1).map((header) => {
    const label = header.replace(/\s*\([^)]*\)\s*/g, "").trim();
    const key = label.toLowerCase();
    if (/chest|bust/.test(key)) return label + ": Lay the garment flat and measure straight across just below the armholes.";
    if (/waist/.test(key)) return label + ": Measure across the waistband with the garment laid flat.";
    if (/hip|seat/.test(key)) return label + ": Measure straight across the widest part of the hip area.";
    if (/inseam/.test(key)) return label + ": Measure from the crotch seam down the inside leg to the hem.";
    if (/outseam|body length|length/.test(key)) return label + ": Measure from the top edge or shoulder point shown by the garment to the hem.";
    if (/thigh/.test(key)) return label + ": Measure across the upper leg at the point specified by the garment.";
    if (/rise/.test(key)) return label + ": Measure from the crotch seam to the top of the waistband.";
    if (/sleeve/.test(key)) return label + ": Measure from the shoulder seam to the sleeve opening.";
    if (/shoulder/.test(key)) return label + ": Measure straight across from one shoulder seam to the other.";
    return label + ": Measure the garment at this point while it is laid flat, then compare it with a similar garment that fits you.";
  });
  const displayedInstructions = instructions.length ? instructions : fallbackInstructions;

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
                  {isBottoms ? (
                    <svg viewBox="0 0 360 280" role="img" aria-label="Illustration of trouser measurement positions">
                      <path d="M112 28 H248 L238 102 L219 252 H179 L180 126 L181 252 H141 L122 102 Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/>
                      <path d="M112 52 H248 M112 28 L112 52 M248 28 L248 52" stroke="currentColor" strokeWidth="2"/>
                      <path d="M180 58 L180 245 M122 102 L238 102" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5"/>
                      <path d="M128 86 H232" stroke="currentColor" strokeWidth="2"/>
                      <text x="256" y="48" fontSize="12" fill="currentColor">WAIST</text>
                      <text x="190" y="172" fontSize="12" fill="currentColor">INSEAM</text>
                      <text x="22" y="99" fontSize="12" fill="currentColor">THIGH</text>
                    </svg>
                  ) : (
                    <svg viewBox="0 0 360 280" role="img" aria-label="Illustration of shirt measurement positions">
                      <path d="M112 48 L145 28 Q180 48 215 28 L248 48 L298 80 L270 126 L242 110 L242 250 L118 250 L118 110 L90 126 L62 80 Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/>
                      <path d="M145 28 Q180 72 215 28" fill="none" stroke="currentColor" strokeWidth="2"/>
                      <path d="M120 135 L240 135" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5"/>
                      <path d="M180 78 L180 244" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5"/>
                      <circle cx="180" cy="135" r="5" fill="currentColor"/>
                      <text x="249" y="130" fontSize="13" fill="currentColor">CHEST</text>
                      <text x="188" y="186" fontSize="11" fill="currentColor">LENGTH</text>
                      <text x="24" y="70" fontSize="12" fill="currentColor">SLEEVE</text>
                    </svg>
                  )}
                )}
                <p>GARMENT MEASUREMENT REFERENCE</p>
              </section>
            </div>
          ) : (
            <div className="size-guide-empty">
              <strong>Size measurements are unavailable for this product.</strong>
              <p>For help choosing a size, compare the garment with a similar item that fits you, or contact Naffeez before ordering.</p>
              <p className="size-guide-empty__support">Our team can help with product fit and measurements.</p>
            </div>
          )}

          <section className="size-guide-instructions">
            <h3>How to measure</h3>
            {displayedInstructions.length
              ? displayedInstructions.map((line, index) => <p key={index}>{line}</p>)
              : <p>Follow the measurement labels in the chart and compare them with a similar garment that fits you.</p>}
          </section>
          <p className="size-guide-drawer__footnote">Measurements refer to the garment, not the body. Small variations may occur between designs. If you are between sizes, use the product fit description and contact Naffeez for help.</p>
        </div>
      </aside>
    </div>
  );
}
