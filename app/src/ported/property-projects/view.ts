import { keepKnown, matchesSearch, type CsvColumn } from "../table-preact/report";
import { STATUS_OPTIONS, samePicklist, sameStatus, statusSearchValue } from "../projects-search/lib/staticFilterOptions";
import { NO_SUB_STATUS } from "../projects-search/lib/projectFilters";
import type { ProjectGroup, PropertyProjectRow, PropertySource } from "./types";

type ColumnKey = keyof PropertyProjectRow & string;

/** A unit head title offered as a column (the CapEx report's reportTitles). */
export interface UnitHeadTitle {
  id: string;
  name: string;
}

/**
 * Columns named as on the CapEx project report, in the master column order the report uses.
 * Unit head title columns sit right after Unit, as on the report. No Sub status column for a
 * contractor, or on an org without sub statuses.
 */
export function propertyColumns(source: PropertySource, titles: readonly UnitHeadTitle[] = [], withSubStatus = true): Array<{ key: ColumnKey; label: string }> {
  return [
    { key: "ticketNumber", label: "Ticket #" },
    { key: "type", label: "Project type" },
    { key: "createdDate", label: "Creation Date" },
    { key: "createdBy", label: "Created by" },
    { key: "propertyName", label: "Property" },
    { key: "propertyNumber", label: "Property #" },
    { key: "unit", label: "Unit" },
    ...titles.map((title) => ({ key: `title:${title.id}` as ColumnKey, label: title.name })),
    { key: "supervisor", label: "Project Supervisor" },
    { key: "asset", label: "Asset" },
    { key: "description", label: "Description" },
    { key: "priority", label: "Priority" },
    { key: "status", label: "Status" },
    ...(withSubStatus ? [{ key: "subStatus" as const, label: "Sub status" }] : []),
    { key: "expectedDate", label: "Expected Date" },
    { key: "internalNoteCount", label: "Internal Notes" },
    ...(source === "capex" ? [{ key: "budget" as const, label: "Budget" }] : []),
    { key: "estimate", label: "Cost" },
    { key: "assignedContractor", label: "Assigned/Contracted Contractor" },
    { key: "contractedAmount", label: "Contracted Amount" },
    { key: "pendingWith", label: "Pending approval with" },
    { key: "finalCost", label: "Final" },
    { key: "completionDate", label: "Completed Date" },
    { key: "source", label: "Source" },
  ];
}

export const MONEY_KEYS = new Set<string>(["budget", "estimate", "contractedAmount", "finalCost"]);

/** Offered in the Columns menu but off until the user turns it on. */
export const HIDDEN_BY_DEFAULT = new Set<string>(["createdDate", "createdBy", "unit", "priority", "subStatus", "budget", "pendingWith"]);

/** Off by default too, as on the report: every unit head title column. */
export function hiddenByDefault(key: string): boolean {
  return HIDDEN_BY_DEFAULT.has(key) || key.startsWith("title:");
}

/** The Projects switch: All (the default, every status), then the workflow stages and Inactive. */
export const GROUPS: ReadonlyArray<{ value: ProjectGroup | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "preApproval", label: "Pre-Approval" },
  { value: "inProgress", label: "In Progress" },
  { value: "completion", label: "Completion" },
  { value: "inactive", label: "Inactive" },
];

/** The statuses in each stage, as STATUS_OPTIONS names them; sameStatus matches tenant spellings. */
const GROUP_STATUSES: Record<ProjectGroup, string[]> = {
  preApproval: ["Proposed not submitted", "Submitted for approval"],
  inProgress: ["Approved", "RFP requested", "Assignment sent", "Contract sent", "Assigned", "Contracted"],
  completion: ["Completed, pending verification", "Completed, pending invoice", "Completed, invoiced", "Completed, closed"],
  inactive: ["Cancelled", "Rejected", "Converted"],
};

/** The renamed completion labels (some orgs), by the status they rename. */
const RENAMED_STATUSES: Record<string, string> = {
  "Completed, pending verification": "Job Done, awaiting verification",
  "Completed, awaiting verification": "Job Done, awaiting verification",
  "Completed, pending invoice": "Completed",
  "Completed, invoiced": "Invoiced",
  "Completed, closed": "Paid",
};
const RENAMED_BY_KEY = new Map(Object.entries(RENAMED_STATUSES).map(([label, was]) => [label.toLowerCase().replace(/[^a-z]/g, ""), was]));

/** A status in STATUS_OPTIONS' naming: a renamed completion label becomes the status it renames. */
function baseStatus(status: string): string {
  return RENAMED_BY_KEY.get(status.toLowerCase().replace(/[^a-z]/g, "")) ?? status;
}

/** The stage a status belongs to; null for a blank or unknown one. */
export function statusGroup(status: string): ProjectGroup | null {
  const base = baseStatus(status);
  for (const group of Object.keys(GROUP_STATUSES) as ProjectGroup[]) {
    if (GROUP_STATUSES[group].some((label) => sameStatus(base, label))) return group;
  }
  return null;
}

export interface PropertyFilters {
  group: ProjectGroup | "all";
  /** Project type pills that are on; none on means every type. */
  types: string[];
  statuses: string[];
  excludedStatuses: string[];
  subStatuses: string[];
  excludedSubStatuses: string[];
}

export const DEFAULT_FILTERS: PropertyFilters = { group: "all", types: [], statuses: [], excludedStatuses: [], subStatuses: [], excludedSubStatuses: [] };

/** Remembered filters (Remember my filters), with project types, statuses and sub statuses that no longer exist dropped. */
export function restoreFilters(saved: unknown, types: readonly string[], statuses: readonly string[], subStatuses: readonly string[] = []): PropertyFilters {
  if (!saved || typeof saved !== "object") return DEFAULT_FILTERS;
  const record = saved as Partial<Record<keyof PropertyFilters, unknown>>;
  const group = GROUPS.find((option) => option.value === record.group)?.value ?? "all";
  return {
    group,
    types: keepKnown(record.types as string[], types),
    statuses: keepKnown(record.statuses as string[], statuses),
    excludedStatuses: keepKnown(record.excludedStatuses as string[], statuses),
    subStatuses: keepKnown(record.subStatuses as string[], subStatuses),
    excludedSubStatuses: keepKnown(record.excludedSubStatuses as string[], subStatuses),
  };
}

/**
 * Status order for sorting: the stages' order, "Proposed not submitted" first and "Completed, closed"
 * (paid) last, with Cancelled, Rejected and Converted before it (the ticket's order).
 * Labels match by the CapEx report's export value, so "Proposed, not submitted" ranks the same.
 */
const STATUS_ORDER: string[] = [
  ...GROUP_STATUSES.preApproval,
  ...GROUP_STATUSES.inProgress,
  ...GROUP_STATUSES.completion.filter((label) => label !== "Completed, closed"),
  ...GROUP_STATUSES.inactive,
  ...STATUS_OPTIONS.filter((label) => !Object.values(GROUP_STATUSES).flat().includes(label)),
  "Completed, closed",
].map(statusSearchValue);

/** Rank in STATUS_ORDER; an unknown status sorts after the known ones, a blank one last. */
export function statusRank(status: string): number {
  if (!status.trim()) return STATUS_ORDER.length + 1;
  const at = STATUS_ORDER.indexOf(statusSearchValue(baseStatus(status)));
  return at >= 0 ? at : STATUS_ORDER.length;
}

/** Filter choices: the org's picklist, then any value stored on a row that no picklist entry matches. */
export function filterChoices(base: readonly string[], rowValues: readonly string[], same: (a: string, b: string) => boolean): string[] {
  const choices = [...base];
  for (const raw of rowValues) {
    const value = raw.trim();
    if (value && !choices.some((choice) => same(value, choice))) choices.push(value);
  }
  return choices;
}

/** Project type choices, A–Z: the org's picklist plus the rows' types, never a hidden (hidden, obsolete or disabled) type. */
export function typeChoices(base: readonly string[], rows: readonly PropertyProjectRow[], hidden: readonly string[] = []): string[] {
  const rowTypes = rows.map((row) => row.type).filter((type) => !hidden.some((h) => samePicklist(type, h)));
  return filterChoices(base, rowTypes, samePicklist).sort((a, b) => a.localeCompare(b));
}

/** How many rows have each type, matched as the filter matches (samePicklist). */
export function typeCounts(types: readonly string[], rows: readonly PropertyProjectRow[]): Record<string, number> {
  return Object.fromEntries(types.map((type) => [type, rows.filter((row) => samePicklist(row.type, type)).length]));
}

/** Status filter choices in workflow order: the org's picklist plus the rows' statuses. */
export function statusOptions(base: readonly string[], rows: readonly PropertyProjectRow[]): string[] {
  return filterChoices(base, rows.map((row) => row.status), sameStatus).sort((a, b) => statusRank(a) - statusRank(b) || a.localeCompare(b));
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function moneyText(value: number | null): string {
  return value == null || !isFinite(value) ? "" : usd.format(value);
}

export function cellText(row: PropertyProjectRow, key: string): string {
  if (MONEY_KEYS.has(key)) return moneyText(row[key as "estimate"]);
  if (key === "source") return row.source === "rm" ? "R&M" : "CapEx";
  if (key === "internalNoteCount") return row.internalNoteCount == null ? "" : String(row.internalNoteCount);
  return String(row[key as ColumnKey] ?? "");
}

export function filterProjects(
  rows: readonly PropertyProjectRow[],
  filters: PropertyFilters,
  search: string,
  columns: ReadonlyArray<{ key: string }>,
): PropertyProjectRow[] {
  return rows.filter((row) => {
    if (filters.group !== "all" && statusGroup(row.status) !== filters.group) return false;
    if (filters.types.length > 0 && !filters.types.some((type) => samePicklist(row.type, type))) return false;
    if (filters.statuses.length > 0 && !filters.statuses.some((status) => sameStatus(row.status, status))) return false;
    if (filters.excludedStatuses.some((status) => sameStatus(row.status, status))) return false;
    const subStatus = row.subStatus.trim() || NO_SUB_STATUS;
    if (filters.subStatuses.length > 0 && !filters.subStatuses.includes(subStatus)) return false;
    if (filters.excludedSubStatuses.includes(subStatus)) return false;
    return matchesSearch(search, columns.map((column) => cellText(row, column.key)));
  });
}

export function groupLabel(group: PropertyFilters["group"]): string {
  return GROUPS.find((option) => option.value === group)?.label ?? "All";
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });
const DATE_KEYS = new Set(["createdDate", "expectedDate", "completionDate"]);

function dateKey(value: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  return match ? Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]) : null;
}

/** Same order as the CapEx report's Ticket # sort (`ticketSortKey` in projects-search-preact `projectView.ts`). */
function compareTicket(left: string, right: string): number {
  const a = left.toLowerCase().replace(/['-]/g, "");
  const b = right.toLowerCase().replace(/['-]/g, "");
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sort by one column: amounts and dates as numbers, text A–Z; blanks last both ways; ties keep order. */
export function sortProjects(rows: PropertyProjectRow[], key: string, dir: number): PropertyProjectRow[] {
  const value = (row: PropertyProjectRow): string | number | null => {
    if (key === "status") return row.status.trim() ? statusRank(row.status) : null;
    if (MONEY_KEYS.has(key)) return row[key as "estimate"];
    const text = cellText(row, key).trim();
    if (!text) return null;
    return DATE_KEYS.has(key) ? dateKey(text) ?? text : text;
  };
  return rows
    .map((row, index) => ({ row, index, value: value(row) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1;
      const primary =
        typeof a.value === "number" && typeof b.value === "number"
          ? a.value - b.value
          : key === "ticketNumber"
            ? compareTicket(String(a.value), String(b.value))
            : collator.compare(String(a.value), String(b.value));
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

export function csvColumns(columns: ReadonlyArray<{ key: ColumnKey; label: string }>, visibleKeys: ReadonlySet<string>): CsvColumn<PropertyProjectRow>[] {
  return columns
    .filter((column) => column.key === "ticketNumber" || visibleKeys.has(column.key))
    .map((column) => ({ label: column.label, value: (row: PropertyProjectRow) => cellText(row, column.key) }));
}
