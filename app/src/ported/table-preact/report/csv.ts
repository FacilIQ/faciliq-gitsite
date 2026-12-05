export interface CsvColumn<T> {
  label: string;
  /** Plain text for the cell. Blank stays blank in the file. */
  value: (row: T) => string | number | null | undefined;
}

export interface CsvInput<T> {
  rows: readonly T[];
  columns: readonly CsvColumn<T>[];
  /** When set, the file starts with this column of absolute record URLs. */
  link?: { label: string; url: (row: T) => string | null | undefined; origin?: string };
}

/** Absolute record URL. A relative `viewUrl` is joined to the page origin; blank stays blank. */
export function absoluteLink(viewUrl: string | null | undefined, origin = ""): string {
  const url = viewUrl?.trim() ?? "";
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  const base = origin.trim().replace(/\/$/, "");
  if (!base) return url;
  return base + (url.startsWith("/") ? url : `/${url}`);
}

export function buildCsv<T>({ rows, columns, link }: CsvInput<T>): string {
  const header = [...(link ? [link.label] : []), ...columns.map((column) => column.label)].map(csvField).join(",");
  const body = rows.map((row) =>
    [
      ...(link ? [absoluteLink(link.url(row), link.origin)] : []),
      ...columns.map((column) => cellText(column.value(row))),
    ]
      .map(csvField)
      .join(","),
  );
  return [header, ...body].join("\r\n");
}

export function exportFilename(reportName: string, fallback = "report", now = new Date()): string {
  const slug = reportName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || fallback}-${now.toISOString().slice(0, 10)}.csv`;
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function cellText(value: string | number | null | undefined): string {
  if (value == null) return "";
  if (typeof value === "number") return isFinite(value) ? String(value) : "";
  return neutralizeFormula(value.trim());
}

/** Spreadsheets run a cell that starts with one of these as a formula. */
function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
