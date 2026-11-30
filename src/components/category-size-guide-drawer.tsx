"use client";

import { useEffect, useMemo } from "react";

export type CategorySizeGuide = {
  title: string;
  note: string;
  chart: string;
  isSample: boolean;
};

export function CategorySizeGuideDrawer({ open, onClose, guide, categoryLabel }: {
  open: boolean;
  onClose: () => void;
  guide: CategorySizeGuide | null;
  categoryLabel: string;
}) {
  const table = useMemo(() => {
    const lines = (guide?.chart ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return lines.map((line) => line.split("|").map((cell) => cell.trim()));
  }, [guide?.chart]);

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

  return (
    <div className="size-guide-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="size-guide-drawer" role="dialog" aria-modal="true" aria-labelledby="size-guide-title">
        <button type="button" className="size-guide-drawer__close" onClick={onClose} aria-label="Close size guide">×</button>
        <div className="size-guide-drawer__content">
          <p className="eyebrow">NAFFEEZ SIZE GUIDE · {categoryLabel.toUpperCase()}</p>
          <h2 id="size-guide-title">{guide?.title || (categoryLabel + " Size Guide")}</h2>
          {guide?.isSample && <span className="sample-content-badge">STAGING SAMPLE MEASUREMENTS · NOT FOR FITTING</span>}
          {guide?.note && <p className="size-guide-drawer__note">{guide.note}</p>}
          {table.length > 1 && table[0].length > 1 ? (
            <div className="size-guide-table-wrap">
              <table className="size-guide-table">
                <thead><tr>{table[0].map((cell, index) => <th key={index}>{cell}</th>)}</tr></thead>
                <tbody>{table.slice(1).map((row, rowIndex) => (
                  <tr key={rowIndex}>{table[0].map((_, cellIndex) => <td key={cellIndex}>{row[cellIndex] || "—"}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          ) : (
            <div className="size-guide-empty">
              <strong>Size chart preparation</strong>
              <p>The Naffeez team has not published a size chart for this category yet.</p>
              <p>When the chart is added in Admin → Store Settings, it will appear here automatically.</p>
            </div>
          )}
          <p className="size-guide-drawer__footnote">For the best fit, compare measurements using the unit shown in each column heading. Contact Naffeez if you need help.</p>
        </div>
      </aside>
    </div>
  );
}
