import { matchesSearch, type CsvColumn } from "../../table-preact/report";
import type { SummaryRow } from "../types";

type ColumnKey = keyof SummaryRow & string;

/** The MIMO Graphs table's columns, with the names it had. Ticket # replaces the Select link. */
export const COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: "ticketNumber", label: "Ticket #" },
  { key: "propertyName", label: "Property" },
  { key: "propertyNumber", label: "Property #" },
  { key: "date", label: "Creation Date" },
  { key: "documents", label: "Link to Document" },
];



export const TOGGLEABLE_KEYS: readonly string[] = COLUMNS.slice(1).map((column) => column.key);

/** The plain text of a cell, for search, sort and export. */
export function cellText(row: SummaryRow, key: string): string {
  if (key === "documents") return row.documents.map((doc) => doc.name).join(", ");
  return String(row[key as ColumnKey] ?? "");
}

export function filterSummaries(rows: readonly SummaryRow[], search: string): SummaryRow[] {
  return rows.filter((row) => matchesSearch(search, COLUMNS.map((column) => cellText(row, column.key))));
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

function dateKey(value: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  return match ? Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]) : null;
}

/** Sort by one column: dates as numbers, text A–Z; blanks last both ways; ties keep order. */
export function sortSummaries(rows: SummaryRow[], key: string, dir: number): SummaryRow[] {
  const value = (row: SummaryRow): string | number | null => {
    const text = cellText(row, key).trim();
    if (!text) return null;
    return key === "date" ? dateKey(text) ?? text : text;
  };
  return rows
    .map((row, index) => ({ row, index, value: value(row) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1;
      const primary =
        typeof a.value === "number" && typeof b.value === "number" ? a.value - b.value : collator.compare(String(a.value), String(b.value));
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

/** Export: Ticket # plus the visible columns, documents as their URLs. */
export function csvColumns(visibleKeys: ReadonlySet<string>, origin = ""): CsvColumn<SummaryRow>[] {
  return COLUMNS.filter((column) => column.key === "ticketNumber" || visibleKeys.has(column.key)).map((column) => ({
    label: column.label,
    value: (row: SummaryRow) =>
      column.key === "documents" ? row.documents.map((doc) => (/^https?:/i.test(doc.url) ? doc.url : origin + doc.url)).join(" ") : cellText(row, column.key),
  }));
}
