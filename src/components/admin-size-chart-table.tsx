"use client";

import { useMemo, useState } from "react";

type SizeChartRow = string[];

const STANDARD_SIZES = ["S", "M", "L", "XL"];

function templateHeaders(categoryName: string): string[] {
  const name = categoryName.toLowerCase();
  if (/(trouser|pant|short|bottom|jean|legging)/.test(name)) {
    return ["Size", "Waist (cm)", "Hip (cm)", "Inseam (cm)", "Outseam (cm)"];
  }
  if (/(shirt|hoodie|sweat|tee|top|jacket|coat|polo)/.test(name)) {
    return ["Size", "Chest (cm)", "Shoulder (cm)", "Body length (cm)", "Sleeve length (cm)"];
  }
  return ["Size", "Width (cm)", "Length (cm)"];
}

function parseChart(value: string, categoryName: string): { headers: string[]; rows: SizeChartRow[] } {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) {
    const headers = templateHeaders(categoryName);
    return { headers, rows: STANDARD_SIZES.map((size) => [size, ...headers.slice(1).map(() => "")]) };
  }
  const parsed = lines.map((line) => line.split("|").map((cell) => cell.trim()));
  const width = Math.max(2, ...parsed.map((row) => row.length));
  const headers = Array.from({ length: width }, (_, index) => parsed[0][index] || (index === 0 ? "Size" : "Measurement " + String(index)));
  const rows = parsed.slice(1).map((row) => Array.from({ length: width }, (_, index) => row[index] || ""));
  return { headers, rows: rows.length ? rows : STANDARD_SIZES.map((size) => [size, ...headers.slice(1).map(() => "")]) };
}

function serializeChart(headers: string[], rows: SizeChartRow[]): string {
  return [headers, ...rows].map((row) => row.join(" | ")).join("\n");
}

export function AdminSizeChartTable({ name, defaultValue, categoryName, groupLabel }: {
  name: string;
  defaultValue: string;
  categoryName: string;
  groupLabel: string;
}) {
  const initial = useMemo(() => parseChart(defaultValue, categoryName), [defaultValue, categoryName]);
  const [headers, setHeaders] = useState(initial.headers);
  const [rows, setRows] = useState(initial.rows);
  const serialized = useMemo(() => serializeChart(headers, rows), [headers, rows]);

  function updateHeader(index: number, value: string) {
    setHeaders((current) => current.map((header, column) => column === index ? value : header));
  }

  function updateCell(rowIndex: number, columnIndex: number, value: string) {
    setRows((current) => current.map((row, index) => index === rowIndex
      ? row.map((cell, column) => column === columnIndex ? value : cell)
      : row));
  }

  function addColumn() {
    if (headers.length >= 8) return;
    setHeaders((current) => [...current, "Measurement " + String(current.length)]);
    setRows((current) => current.map((row) => [...row, ""]));
  }

  function removeColumn(index: number) {
    if (index === 0 || headers.length <= 2) return;
    setHeaders((current) => current.filter((_, column) => column !== index));
    setRows((current) => current.map((row) => row.filter((_, column) => column !== index)));
  }

  function addSizeRow() {
    if (rows.length >= 20) return;
    setRows((current) => [...current, headers.map(() => "")]);
  }

  function removeSizeRow(index: number) {
    setRows((current) => current.filter((_, row) => row !== index));
  }

  return (
    <div className="admin-size-chart-editor">
      <input type="hidden" name={name} value={serialized} />
      <div className="admin-size-chart-editor__intro">
        <div><strong>{categoryName} · {groupLabel}</strong><p>Enter the actual garment measurements for this category. Customers see this chart on every product assigned to this category.</p></div>
        <span className="admin-status-pill">Custom category chart</span>
      </div>
      <div className="admin-size-chart-editor__table-wrap" role="region" aria-label={categoryName + " size chart editor"} tabIndex={0}>
        <table className="admin-size-chart-table">
          <thead>
            <tr>
              {headers.map((header, index) => (
                <th key={index} scope="col">
                  <div className="admin-size-chart-table__heading">
                    <input value={header} aria-label={"Measurement column " + String(index + 1) + " name"} maxLength={60} onChange={(event) => updateHeader(index, event.target.value)} />
                    {index > 0 && <button type="button" onClick={() => removeColumn(index)} aria-label={"Remove " + header + " column"}>×</button>}
                  </div>
                </th>
              ))}
              <th className="admin-size-chart-table__action-heading">Row</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {headers.map((header, columnIndex) => (
                  <td key={columnIndex}>
                    <input
                      value={row[columnIndex] || ""}
                      aria-label={"Size row " + String(rowIndex + 1) + ", " + header}
                      maxLength={50}
                      placeholder={columnIndex === 0 ? "e.g. M" : "Enter measurement"}
                      onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                    />
                  </td>
                ))}
                <td className="admin-size-chart-table__row-action">
                  <button type="button" onClick={() => removeSizeRow(rowIndex)} disabled={rows.length <= 1}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="admin-size-chart-editor__actions">
        <button className="button button--secondary" type="button" onClick={addSizeRow} disabled={rows.length >= 20}>+ Add size row</button>
        <button className="button button--secondary" type="button" onClick={addColumn} disabled={headers.length >= 8}>+ Add measurement column</button>
        <span>{rows.length} sizes · {Math.max(0, headers.length - 1)} measurements</span>
      </div>
      <p className="admin-field-help">Suggested templates are provided for tops and bottoms. You can rename every heading, add or remove measurements, and create your own size labels. Do not enable the chart until the real measurements have been entered.</p>
    </div>
  );
}
