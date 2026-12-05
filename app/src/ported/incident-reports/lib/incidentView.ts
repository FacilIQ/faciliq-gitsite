import { keepKnown, matchesSearch, type CsvColumn } from "../../table-preact/report";
import type { IrView } from "./irViews";
import type { IncidentRow } from "../types";
import { INCIDENT_STATUSES, INCIDENT_TYPES } from "./incidentTypes";

type ColumnKey = keyof IncidentRow & string;

const LABELS: Partial<Record<ColumnKey, string>> = {
  ticketNumber: "Ticket #",
  date: "Date of incident",
  propertyName: "Property name",
  propertyNumber: "Property number",
  types: "Type of incident",
  description: "Description of incident",
  status: "Status",
  pendingApprovalFrom: "Pending approval from",
  completed: "Completed",
  notifiedUsers: "Notified Users",
  statusTimeline: "Status timeline",
  pendingWith: "Pending with",
  pendingDate: "Pending date",
};

/** Each page's columns, in the order and with the names its native list had. */
const VIEW_COLUMNS: Record<IrView, ColumnKey[]> = {
  incidentReportsAll: ["ticketNumber", "date", "propertyName", "propertyNumber", "types", "description", "status", "pendingApprovalFrom", "completed", "notifiedUsers", "statusTimeline"],
  incidentReportsHighPriority: ["ticketNumber", "date", "propertyName", "propertyNumber", "types", "description", "status", "pendingApprovalFrom", "completed", "notifiedUsers"],
  incidentReportsInsurance: ["ticketNumber", "date", "propertyName", "propertyNumber", "types", "description", "status", "pendingApprovalFrom", "completed"],
  incidentReportsPending: ["ticketNumber", "propertyName", "propertyNumber", "date", "types", "description", "pendingWith", "pendingDate"],
};

export function viewColumns(view: IrView): Array<{ key: ColumnKey; label: string }> {
  return VIEW_COLUMNS[view].map((key) => ({ key, label: LABELS[key] ?? key }));
}

export interface IncidentFilters {
  types: string[];
  excludedTypes: string[];
  statuses: string[];
  excludedStatuses: string[];
  users: string[];
  excludedUsers: string[];
  ownership: string[];
  excludedOwnership: string[];
}

export const EMPTY_FILTERS: IncidentFilters = {
  types: [],
  excludedTypes: [],
  statuses: [],
  excludedStatuses: [],
  users: [],
  excludedUsers: [],
  ownership: [],
  excludedOwnership: [],
};

/** Remembered filters (Remember my filters): types, statuses and users that no longer exist are dropped. */
export function restoreIncidentFilters(saved: unknown, options: { users: readonly string[] }): IncidentFilters {
  if (!saved || typeof saved !== "object") return EMPTY_FILTERS;
  const record = saved as Partial<Record<keyof IncidentFilters, unknown>>;
  const types = INCIDENT_TYPES.map((type) => type.value as string);
  const keep = (key: keyof IncidentFilters, allowed: readonly string[]) => keepKnown(record[key] as string[], allowed);
  const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  return {
    types: keep("types", types),
    excludedTypes: keep("excludedTypes", types),
    statuses: keep("statuses", INCIDENT_STATUSES),
    excludedStatuses: keep("excludedStatuses", INCIDENT_STATUSES),
    users: keep("users", options.users),
    excludedUsers: keep("excludedUsers", options.users),
    // Ownership options come from the rows in today's date range; a value with no rows in range still exists.
    ownership: strings(record.ownership),
    excludedOwnership: strings(record.excludedOwnership),
  };
}

/** Include/exclude on one value list: some included value must match, no excluded one may. */
function passes(values: readonly string[], selected: readonly string[], excluded: readonly string[]): boolean {
  if (selected.length > 0 && !selected.some((value) => values.includes(value))) return false;
  return !excluded.some((value) => values.includes(value));
}

/** Rows that pass the filters and the search-all box (the page's columns). */
export function filterIncidents(
  rows: readonly IncidentRow[],
  filters: IncidentFilters,
  search: string,
  columns: ReadonlyArray<{ key: ColumnKey }>,
): IncidentRow[] {
  return rows.filter((row) => {
    if (!passes(row.typeValues, filters.types, filters.excludedTypes)) return false;
    if (!passes([row.status], filters.statuses, filters.excludedStatuses)) return false;
    // The header matched a user against the property's connected-users text (contains).
    const users = [...filters.users, ...filters.excludedUsers].filter((name) => row.connectedUsers.includes(name));
    if (!passes(users, filters.users, filters.excludedUsers)) return false;
    if (!passes([row.ownershipEntity], filters.ownership, filters.excludedOwnership)) return false;
    return matchesSearch(search, columns.map((column) => row[column.key]));
  });
}

function labelOfType(value: string): string {
  return INCIDENT_TYPES.find((type) => type.value === value)?.label ?? value;
}

export interface Chip {
  id: string;
  label: string;
  clear: Partial<IncidentFilters>;
}

/** One chip per included list and one per excluded list, as on the CapEx report. */
export function filterChips(filters: IncidentFilters): Chip[] {
  const chips: Chip[] = [];
  const add = (id: string, name: string, values: string[], clear: Partial<IncidentFilters>, not = false) => {
    if (values.length > 0) chips.push({ id, label: `${name}: ${not ? "not " : ""}${values.join(", ")}`, clear });
  };
  add("types", "Type", filters.types.map(labelOfType), { types: [] });
  add("types-x", "Type", filters.excludedTypes.map(labelOfType), { excludedTypes: [] }, true);
  add("statuses", "Status", filters.statuses, { statuses: [] });
  add("statuses-x", "Status", filters.excludedStatuses, { excludedStatuses: [] }, true);
  add("users", "User", filters.users, { users: [] });
  add("users-x", "User", filters.excludedUsers, { excludedUsers: [] }, true);
  add("ownership", "Ownership", filters.ownership, { ownership: [] });
  add("ownership-x", "Ownership", filters.excludedOwnership, { excludedOwnership: [] }, true);
  return chips;
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

function dateKey(value: string): number | null {
  const match = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  return match ? Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]) : null;
}

const DATE_KEYS = new Set(["date", "pendingDate", "completed"]);

/** Sort by one column: dates by calendar, text A–Z; blanks last both ways; ties keep order. */
export function sortIncidents(rows: IncidentRow[], key: string, dir: number): IncidentRow[] {
  return rows
    .map((row, index) => {
      const text = String(row[key as ColumnKey] ?? "").trim();
      return { row, index, text, date: DATE_KEYS.has(key) ? dateKey(text) : null };
    })
    .sort((a, b) => {
      if (!a.text || !b.text) return a.text === b.text ? a.index - b.index : a.text ? -1 : 1;
      const primary = a.date != null && b.date != null ? a.date - b.date : collator.compare(a.text, b.text);
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

/** Export columns: Ticket # plus the visible columns. */
export function csvColumns(columns: ReadonlyArray<{ key: ColumnKey; label: string }>, visibleKeys: ReadonlySet<string>): CsvColumn<IncidentRow>[] {
  return columns
    .filter((column) => column.key === "ticketNumber" || visibleKeys.has(column.key))
    .map((column) => ({ label: column.label, value: (row: IncidentRow) => row[column.key] as string }));
}
