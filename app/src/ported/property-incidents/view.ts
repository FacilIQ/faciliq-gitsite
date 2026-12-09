import { matchesSearch, type CsvColumn } from "../table-preact/report";
import type { IncidentRow } from "./types";

type RowKey = keyof IncidentRow & string;
/** The row's own columns plus Edit, which has no value of its own. */
export type ColumnKey = RowKey | "actions";

/** The tab's columns, in the ticket's order. Ticket # always shows; the rest are in the Columns menu. */
export const COLUMNS: ReadonlyArray<{ key: ColumnKey; label: string }> = [
  { key: "ticketNumber", label: "Ticket #" },
  { key: "date", label: "Date of incident" },
  { key: "propertyName", label: "Property name" },
  { key: "propertyNumber", label: "Property number" },
  { key: "types", label: "Type of incident" },
  { key: "tenantName", label: "Tenant name" },
  { key: "description", label: "Description" },
  { key: "status", label: "Status" },
  { key: "pendingWith", label: "Pending with" },
  { key: "dateCompleted", label: "Date completed" },
  { key: "actions", label: "Edit" },
];

export interface IncidentFilters {
  types: string[];
  excludedTypes: string[];
  statuses: string[];
  excludedStatuses: string[];
  pendingWith: string[];
  excludedPendingWith: string[];
}

export const EMPTY_FILTERS: IncidentFilters = {
  types: [],
  excludedTypes: [],
  statuses: [],
  excludedStatuses: [],
  pendingWith: [],
  excludedPendingWith: [],
};

/** Include/exclude on one value list: some included value must match, no excluded one may. */
function passes(values: readonly string[], selected: readonly string[], excluded: readonly string[]): boolean {
  if (selected.length > 0 && !selected.some((value) => values.includes(value))) return false;
  return !excluded.some((value) => values.includes(value));
}

export function cellText(row: IncidentRow, key: ColumnKey): string {
  return key === "actions" ? "" : String(row[key] ?? "");
}

/** Rows that pass the filters and the search box (every column's text). */
export function filterIncidents(rows: readonly IncidentRow[], filters: IncidentFilters, search: string): IncidentRow[] {
  return rows.filter((row) => {
    if (!passes(row.typeList, filters.types, filters.excludedTypes)) return false;
    if (!passes([row.status], filters.statuses, filters.excludedStatuses)) return false;
    if (!passes([row.pendingWith], filters.pendingWith, filters.excludedPendingWith)) return false;
    return matchesSearch(search, COLUMNS.map((column) => cellText(row, column.key)));
  });
}

/** The distinct non-blank values on this tab, A–Z, for a filter's choices. */
export function choices(values: Iterable<string>): string[] {
  return [...new Set([...values].map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });
const DATE_KEYS = new Set<string>(["date", "dateCompleted"]);

function dateKey(value: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  return match ? Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]) : null;
}

/** Sort by one column: dates as dates, text A–Z with numbers in order; blanks last both ways; ties keep order. */
export function sortIncidents(rows: IncidentRow[], key: string, dir: number): IncidentRow[] {
  const value = (row: IncidentRow): string | number | null => {
    const text = cellText(row, key as ColumnKey).trim();
    if (!text) return null;
    return DATE_KEYS.has(key) ? dateKey(text) ?? text : text;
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

/** CSV columns: Ticket # and the shown columns, without Edit. */
export function csvColumns(visibleKeys: ReadonlySet<string>): CsvColumn<IncidentRow>[] {
  return COLUMNS.filter((column) => column.key !== "actions" && (column.key === "ticketNumber" || visibleKeys.has(column.key))).map((column) => ({
    label: column.label,
    value: (row: IncidentRow) => cellText(row, column.key),
  }));
}

/**
 * Row actions: Edit only, never for view-only users. No Delete: the platform's delete from this tab
 * only ever said the report could not be deleted here (wdxg9fk0d2). Incident reports are deleted in the backend.
 */
export function rowActions(row: IncidentRow, viewOnly: boolean): { edit: boolean } {
  return { edit: !viewOnly && row.editUrl !== "" };
}
