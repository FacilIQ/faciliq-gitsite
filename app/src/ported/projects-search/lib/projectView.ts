import { filterRows, type TableColumn } from "../../table-preact/table";
import type { ProjectSource, ProjectTabId, ProjectTableRow } from "../types";
import { isIsoCalendarDate, toIsoDate } from "./projectDate";
import {
  applyProjectFilters,
  EMPTY_PROJECT_FILTERS,
  excludedValues,
  LIST_FILTER_KEYS,
  readExcluded,
  TEXT_FILTER_FIELDS,
  textFilterValue,
  type ProjectFilters,
} from "./projectFilters";
import { statusSearchValue } from "./staticFilterOptions";

/** Everything that decides which rows a report shows and in what order. Pages are slices of it. */
export interface ProjectView {
  source: ProjectTabId;
  sortKey: string | null;
  sortDir: number;
  filters: ProjectFilters;
  search: string;
  /** Column keys the search box matches, shown or hidden. */
  searchKeys: string[];
}

export const EMPTY_PROJECT_VIEW: ProjectView = {
  source: "all",
  sortKey: null,
  sortDir: 1,
  filters: EMPTY_PROJECT_FILTERS,
  search: "",
  searchKeys: [],
};

type SearchRow = ProjectTableRow & Record<string, unknown>;

const DATE_KEYS = new Set(["expectedDate", "createdDate", "completionDate"]);

/**
 * Fields the database can sort on, per source. Bare ids are on the project form; `form.field`
 * is on another form the query carries. Anything else sorts in memory. Dropdowns are left out:
 * the database takes about 10s to sort one and caches the result for well under a minute.
 */
export const DB_SORT_FIELDS: Record<ProjectSource, Record<string, string>> = {
  capex: {
    ticketNumber: "ticketNumber",
    propertyName: "propertyInformation.propertyName",
    expectedDate: "workDate",
    budget: "budget",
    contractedAmount: "contractedAmountNumField",
    finalCost: "finalCost",
    completionDate: "completionDate",
  },
  rm: {
    ticketNumber: "ticketNumber",
    propertyName: "propertyInformation.propertyName",
    expectedDate: "date",
    budget: "budget",
    estimate: "estimatedCost",
    contractedAmount: "contractedAmountNumField",
    finalCost: "finalCost",
    completionDate: "completionDate",
  },
};

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function stringMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, label] of Object.entries(value as Record<string, unknown>)) {
    if (typeof label === "string") out[key] = label;
  }
  return out;
}

function readFilters(value: unknown): ProjectFilters {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const days = raw.openOlderThanDays;
  return {
    statuses: stringList(raw.statuses),
    types: stringList(raw.types),
    properties: stringList(raw.properties),
    supervisors: stringList(raw.supervisors),
    priorities: stringList(raw.priorities),
    assets: stringList(raw.assets),
    unitIds: stringList(raw.unitIds),
    peopleIds: stringList(raw.peopleIds),
    ownershipEntities: stringList(raw.ownershipEntities),
    propertyTypes: stringList(raw.propertyTypes),
    previousOwnerships: stringList(raw.previousOwnerships),
    subStatuses: stringList(raw.subStatuses),
    unitLabels: stringMap(raw.unitLabels),
    peopleLabels: stringMap(raw.peopleLabels),
    expectedDateFrom: typeof raw.expectedDateFrom === "string" ? raw.expectedDateFrom : "",
    expectedDateTo: typeof raw.expectedDateTo === "string" ? raw.expectedDateTo : "",
    assignedContractor: textFilterValue(raw.assignedContractor),
    description: textFilterValue(raw.description),
    pendingWith: textFilterValue(raw.pendingWith),
    ticketNumber: textFilterValue(raw.ticketNumber),
    pendingApproval: raw.pendingApproval === true,
    openOlderThanDays: typeof days === "number" && Number.isFinite(days) ? days : null,
    contractorAssigned: raw.contractorAssigned === true,
    invoiceState: raw.invoiceState === "paid" || raw.invoiceState === "pending" ? raw.invoiceState : null,
    excluded: readExcluded(raw.excluded),
  };
}

export function parseProjectView(raw: string | null | undefined): ProjectView | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const value = parsed as Record<string, unknown>;
  const source = value.source === "capex" || value.source === "rm" ? value.source : "all";
  return {
    source,
    sortKey: typeof value.sortKey === "string" && value.sortKey ? value.sortKey : null,
    sortDir: value.sortDir === -1 ? -1 : 1,
    filters: readFilters(value.filters),
    search: typeof value.search === "string" ? value.search.trim() : "",
    searchKeys: stringList(value.searchKeys),
  };
}

/**
 * True when each expected-date bound is blank or a real yyyy-mm-dd day. The query cannot take
 * any other value as a date condition, and without one every row is built and filtered in memory.
 */
export function hasValidDateFilters(view: ProjectView): boolean {
  const { expectedDateFrom, expectedDateTo } = view.filters;
  return [expectedDateFrom, expectedDateTo].every((value) => value === "" || isIsoCalendarDate(value));
}

/** Labels only name chips; they never change which rows match. */
export function serializeProjectView(view: ProjectView): string {
  const { unitLabels: _units, peopleLabels: _people, ...filters } = view.filters;
  return JSON.stringify({ ...view, filters, search: view.search.trim() });
}

export interface DatabaseFilters {
  from: string;
  to: string;
  status: string | null;
  /** Status export values to leave out, one `<>` condition each (the conditions AND together). */
  notStatuses: string[];
  /** One supervisor name, matched with `=` on the supervisor text field. */
  supervisor: string | null;
  /** One property name, matched with `=` on propertyInformation.propertyName. */
  property: string | null;
}

/**
 * The one supervisor a view asks for, or null. Rows compare the trimmed field to the name as
 * given, so a name with outer spaces matches nothing there and is left to row filtering.
 */
function singleSupervisor(filters: ProjectFilters): string | null {
  if (filters.supervisors.length !== 1) return null;
  const name = filters.supervisors[0];
  return name && name === name.trim() ? name : null;
}

/** One property name the query can match with `=`. Several names, or outer spaces, stay on the row walk. */
function singleProperty(filters: ProjectFilters): string | null {
  if (filters.properties.length !== 1) return null;
  const name = filters.properties[0];
  return name && name === name.trim() ? name : null;
}

/**
 * Filters the database applies: the expected-date range, a single status, excluded
 * statuses, a single supervisor, and a single property. Anything else is checked against built rows.
 */
export function databaseFilters(view: ProjectView): DatabaseFilters {
  const { filters } = view;
  const notStatuses = Array.from(new Set(excludedValues(filters, "statuses").map(statusSearchValue).filter(Boolean)));
  return {
    from: filters.expectedDateFrom || "",
    to: filters.expectedDateTo || "",
    status: filters.statuses.length === 1 ? statusSearchValue(filters.statuses[0]) : null,
    notStatuses,
    supervisor: singleSupervisor(filters),
    property: singleProperty(filters),
  };
}

/** True when a list key other than statuses has exclusions, which only built rows can check. */
function hasRowOnlyExclusions(filters: ProjectFilters): boolean {
  return LIST_FILTER_KEYS.some((key) => key !== "statuses" && excludedValues(filters, key).length > 0);
}

/** True when some condition has to be checked against built rows rather than in the query. */
export function needsRowFiltering(view: ProjectView): boolean {
  const { filters } = view;
  return (
    view.search.length > 0 ||
    filters.statuses.length > 1 ||
    filters.types.length > 0 ||
    (filters.properties.length > 0 && singleProperty(filters) == null) ||
    (filters.supervisors.length > 0 && singleSupervisor(filters) == null) ||
    filters.priorities.length > 0 ||
    (filters.assets ?? []).length > 0 ||
    filters.unitIds.length > 0 ||
    filters.peopleIds.length > 0 ||
    filters.ownershipEntities.length > 0 ||
    (filters.propertyTypes ?? []).length > 0 ||
    (filters.previousOwnerships ?? []).length > 0 ||
    (filters.subStatuses ?? []).length > 0 ||
    hasRowOnlyExclusions(filters) ||
    filters.pendingApproval === true ||
    filters.openOlderThanDays != null ||
    filters.contractorAssigned === true ||
    filters.invoiceState != null ||
    TEXT_FILTER_FIELDS.some((field) => textFilterValue(filters[field.key]).length > 0)
  );
}

export function databaseSortField(source: ProjectSource, sortKey: string | null): string | null {
  if (!sortKey) return null;
  return DB_SORT_FIELDS[source][sortKey] ?? null;
}

/**
 * Whether a page can come straight from the query's own order and count. Otherwise the
 * server builds light rows for every match, then filters, sorts, and slices them.
 */
export function canPageInDatabase(view: ProjectView, scoped: boolean): boolean {
  if (scoped || needsRowFiltering(view)) return false;
  if (!view.sortKey) return true;
  const sources: ProjectSource[] = view.source === "all" ? ["capex", "rm"] : [view.source];
  return sources.every((source) => databaseSortField(source, view.sortKey) != null);
}

function sortValue(row: ProjectTableRow, key: string): unknown {
  const value = (row as unknown as Record<string, unknown>)[key];
  if (DATE_KEYS.has(key)) return toIsoDate(String(value ?? "")) || null;
  return value;
}

function isBlank(value: unknown): boolean {
  return value == null || (typeof value === "string" && value.trim() === "");
}

/** The database orders tickets ignoring case, hyphens, and apostrophes, with digits as plain text. */
function ticketSortKey(value: unknown): string {
  return String(value).toLowerCase().replace(/['-]/g, "");
}

/**
 * The database orders property names ignoring case, accents, spaces, and punctuation, with
 * digits as plain text ("Lancaster - 10th" before "Lancaster - 3rd").
 */
function propertyNameSortKey(value: unknown): string {
  return String(value)
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9\u00df-\u024f]/g, "");
}

function compareValues(left: unknown, right: unknown, dir: number, key: string): number {
  const leftBlank = isBlank(left);
  const rightBlank = isBlank(right);
  if (leftBlank || rightBlank) return leftBlank === rightBlank ? 0 : leftBlank ? 1 : -1;
  if (typeof left === "number" && typeof right === "number") return (left - right) * dir;
  if (key === "ticketNumber" || key === "propertyName") {
    const toKey = key === "ticketNumber" ? ticketSortKey : propertyNameSortKey;
    const a = toKey(left);
    const b = toKey(right);
    return (a < b ? -1 : a > b ? 1 : 0) * dir;
  }
  return compareText(String(left), String(right)) * dir;
}

let textCollator: Intl.Collator | null | undefined;

/** `localeCompare` with options builds a collator on every call; sorting thousands of rows needs one. */
function compareText(left: string, right: string): number {
  if (textCollator === undefined) {
    try {
      textCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    } catch (_error) {
      textCollator = null;
    }
  }
  return textCollator
    ? textCollator.compare(left, right)
    : left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Blanks sort last in both directions, matching the database's NULLS_LAST. Ties fall back to
 * ticket then id, so the server and the browser order the same rows the same way.
 */
export function compareProjectRows(key: string, dir: number) {
  const byKey = compareSortKeys(key, dir);
  return (a: ProjectTableRow, b: ProjectTableRow): number => byKey(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function compareSortKeys(key: string, dir: number) {
  return (a: ProjectTableRow, b: ProjectTableRow): number =>
    compareValues(sortValue(a, key), sortValue(b, key), dir, key) ||
    compareValues(a.ticketNumber, b.ticketNumber, 1, "ticketNumber");
}

/**
 * Rows the database may order any way among themselves. It orders duplicate tickets
 * arbitrarily, and an unsorted view has no order to reproduce at all.
 */
export function sortTieGroups(view: ProjectView): (a: ProjectTableRow, b: ProjectTableRow) => boolean {
  if (!view.sortKey) return () => true;
  const byKey = compareSortKeys(view.sortKey, view.sortDir);
  return (a, b) => byKey(a, b) === 0;
}

/**
 * `rows` reordered so every row already placed in `slots` keeps its index, or null when that
 * is impossible. Only rows that tie on the sort are moved, so the result is still in order.
 */
export function alignRowsToSlots<T extends ProjectTableRow>(
  rows: T[],
  slots: ReadonlyArray<{ id: string } | null | undefined>,
  total: number | null,
  sameGroup: (a: T, b: T) => boolean,
): T[] | null {
  if (total != null && total !== rows.length) return null;
  if (slots.length > rows.length) return null;
  const out = rows.slice();
  for (let start = 0; start < rows.length; ) {
    let end = start + 1;
    while (end < rows.length && sameGroup(rows[start], rows[end])) end += 1;
    const pinned = new Map<number, T>();
    if (start < slots.length) {
      const members = new Map(rows.slice(start, end).map((row) => [row.id, row]));
      for (let index = start; index < end && index < slots.length; index += 1) {
        const slot = slots[index];
        if (slot == null) continue;
        const member = members.get(slot.id);
        if (!member) return null;
        pinned.set(index, member);
      }
    }
    if (pinned.size > 0) {
      const placed = new Set([...pinned.values()].map((row) => row.id));
      if (placed.size !== pinned.size) return null;
      const rest = rows.slice(start, end).filter((row) => !placed.has(row.id));
      let next = 0;
      for (let index = start; index < end; index += 1) out[index] = pinned.get(index) ?? rest[next++];
    }
    start = end;
  }
  return out;
}

/** Filter, search, and sort built rows the way the report defines them. */
export function applyProjectView(
  rows: ProjectTableRow[],
  view: ProjectView,
  options: { today?: Date; sort?: boolean } = {},
): ProjectTableRow[] {
  const filtered = applyProjectFilters(rows, view.filters, options.today ?? new Date());
  const columns = view.searchKeys.map((key) => ({ key }) as unknown as TableColumn<SearchRow>);
  const searched = view.search
    ? (filterRows(filtered as SearchRow[], view.search, columns, (row) => row.internalNoteSearch ?? "") as ProjectTableRow[])
    : filtered;
  if (options.sort === false || !view.sortKey) return searched;
  return searched.slice().sort(compareProjectRows(view.sortKey, view.sortDir));
}
