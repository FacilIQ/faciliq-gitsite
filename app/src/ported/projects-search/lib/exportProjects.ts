import type { TableColumn } from "../../table-preact/table";
import type { ProjectTableRow } from "../types";
import type { ForecastReport } from "./fiveYearForecast";
import { applyProjectView, type ProjectView } from "./projectView";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const MONEY_KEYS = new Set<keyof ProjectTableRow>(["budget", "estimate", "contractedAmount", "finalCost"]);

/** First column when the export includes project links. The URL can be long; it stays one cell. */
export const PROJECT_LINK_HEADER = "Project link";

export interface ProjectsCsvInput {
  /** The whole tab. */
  rows: ProjectTableRow[];
  /** The report as the table shows it: its search covers hidden columns and notes too. */
  view: ProjectView;
  /** What goes in the file. The project link, when included, is written before these. */
  columns: TableColumn<ProjectTableRow>[];
  /** When true, the file starts with a column of absolute project URLs. */
  includeProjectLink?: boolean;
  /**
   * Page origin, such as `https://your-org.example`. `viewUrl` is relative, so the
   * export joins it to this so the cell opens the project from a spreadsheet.
   */
  origin?: string;
}

/** Rows the table is showing, in its order. */
export function rowsForExport(input: Pick<ProjectsCsvInput, "rows" | "view">): ProjectTableRow[] {
  return applyProjectView(input.rows, input.view);
}

/** Absolute project URL for the export. A blank `viewUrl` stays blank. */
export function projectExportLink(viewUrl: string | null | undefined, origin = ""): string {
  const url = viewUrl?.trim() ?? "";
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  const base = origin.trim().replace(/\/$/, "");
  if (!base) return url;
  return base + (url.startsWith("/") ? url : `/${url}`);
}

export function buildProjectsCsv(input: ProjectsCsvInput): string {
  const rows = rowsForExport(input);
  const includeLink = input.includeProjectLink === true;
  const header = [...(includeLink ? [PROJECT_LINK_HEADER] : []), ...input.columns.map((column) => column.label)]
    .map(csvField)
    .join(",");
  const body = rows.map((row) =>
    [
      ...(includeLink ? [projectExportLink(row.viewUrl, input.origin)] : []),
      ...input.columns.map((column) => exportCell(row, column.key)),
    ]
      .map(csvField)
      .join(","),
  );
  return [header, ...body].join("\r\n");
}

/** One row per project, with its amount under its year. Properties at $0 have no row. */
export function buildForecastCsv(input: {
  report: ForecastReport<ProjectTableRow>;
  /** Column keys and headers shown in the report, in order. */
  columns: Array<{ key: keyof ProjectTableRow & string; label: string }>;
  includeProjectLink?: boolean;
  origin?: string;
}): string {
  const { report, columns } = input;
  const includeLink = input.includeProjectLink === true;
  const rows = [
    [
      ...(includeLink ? [PROJECT_LINK_HEADER] : []),
      "Property",
      "Property #",
      "Ownership",
      ...columns.map((column) => column.label),
      ...report.years.map((year) => year.label),
      "Total",
    ],
  ];
  for (const property of report.properties) {
    for (const project of property.projects) {
      rows.push([
        ...(includeLink ? [projectExportLink(project.row.viewUrl, input.origin)] : []),
        neutralizeFormula(property.propertyName),
        neutralizeFormula(property.propertyNumber),
        neutralizeFormula(property.ownership),
        ...columns.map((column) => exportCell(project.row, column.key)),
        ...report.years.map((_, index) => (index === project.yearIndex ? currency.format(project.amount) : "")),
        currency.format(project.amount),
      ]);
    }
  }
  return rows.map((row) => row.map(csvField).join(",")).join("\r\n");
}

export function exportFilename(reportName: string, now = new Date()): string {
  const slug = reportName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const date = now.toISOString().slice(0, 10);
  return `${slug || "projects"}-${date}.csv`;
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Every note body in one cell. A line break inside a note becomes a space. */
export function formatInternalNotesCell(texts: readonly string[] | null | undefined): string {
  return (texts ?? [])
    .map((text) => text.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(";");
}

/** Spreadsheets run a cell that starts with one of these as a formula. */
function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function exportCell(row: ProjectTableRow, key: keyof ProjectTableRow & string): string {
  if (key === "source") return row.source === "rm" ? "R&M" : "Capex";
  if (key === "internalNoteCount") return neutralizeFormula(formatInternalNotesCell(row.internalNoteTexts));
  const value = row[key];
  if (MONEY_KEYS.has(key)) {
    if (typeof value !== "number" || !isFinite(value)) return "";
    return currency.format(value);
  }
  if (typeof value === "string") return neutralizeFormula(value.trim());
  return "";
}

function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
