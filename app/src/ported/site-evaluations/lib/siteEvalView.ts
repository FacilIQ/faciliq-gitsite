import { keepKnown, matchesSearch, type CsvColumn } from "../../table-preact/report";
import { monthLabel, monthsNewestFirst } from "../../../lib/evalMonth";
import type { SiteEvalRow } from "../types";

type ColumnKey = keyof SiteEvalRow & string;

/** The native Site Evaluations list's columns, in its order and with its names, plus Month. */
export const COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: "date", label: "Date" },
  { key: "month", label: "Month" },
  { key: "evaluationType", label: "Evaluation Type" },
  { key: "createdBy", label: "Report created by" },
  { key: "propertyName", label: "Property" },
  { key: "propertyNumber", label: "Property #" },
  { key: "passFail", label: "Pass/Fail" },
  { key: "passFailTotals", label: "Pass fail totals" },
  { key: "additionalComments", label: "Additional comments" },
  { key: "submitted", label: "Submit" },
  { key: "completed", label: "Completed" },
];

/** Date always shows (it links to the evaluation); the rest can be hidden. */
export const TOGGLEABLE_KEYS: readonly string[] = COLUMNS.slice(1).map((column) => column.key);

export type YesNo = "" | "yes" | "no";

export interface SiteEvalFilters {
  months: string[];
  excludedMonths: string[];
  users: string[];
  excludedUsers: string[];
  ownership: string[];
  excludedOwnership: string[];
  categories: string[];
  excludedCategories: string[];
  submitted: YesNo;
  completed: YesNo;
}

export const EMPTY_FILTERS: SiteEvalFilters = {
  months: [],
  excludedMonths: [],
  users: [],
  excludedUsers: [],
  ownership: [],
  excludedOwnership: [],
  categories: [],
  excludedCategories: [],
  submitted: "",
  completed: "",
};

/** Remembered filters (Remember my filters): users, categories and ownership entities that no longer exist are dropped. */
export function restoreSiteEvalFilters(
  saved: unknown,
  options: { users: readonly string[] },
): SiteEvalFilters {
  if (!saved || typeof saved !== "object") return EMPTY_FILTERS;
  const record = saved as Partial<Record<keyof SiteEvalFilters, unknown>>;
  const yesNo = (value: unknown): YesNo => (value === "yes" || value === "no" ? value : "");
  // Month, category and ownership options come from the rows in today's date range, so a value with no rows
  // in range still exists: keep it as saved.
  const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  return {
    months: strings(record.months),
    excludedMonths: strings(record.excludedMonths),
    users: keepKnown(record.users as string[], options.users),
    excludedUsers: keepKnown(record.excludedUsers as string[], options.users),
    ownership: strings(record.ownership),
    excludedOwnership: strings(record.excludedOwnership),
    categories: strings(record.categories),
    excludedCategories: strings(record.excludedCategories),
    submitted: yesNo(record.submitted),
    completed: yesNo(record.completed),
  };
}

function passes(values: readonly string[], selected: readonly string[], excluded: readonly string[]): boolean {
  if (selected.length > 0 && !selected.some((value) => values.includes(value))) return false;
  return !excluded.some((value) => values.includes(value));
}

function signed(choice: YesNo, value: string): boolean {
  if (choice === "yes") return value !== "";
  if (choice === "no") return value === "";
  return true;
}

/** Rows that pass the filters and the search-all box (every column). */
export function filterSiteEvals(rows: readonly SiteEvalRow[], filters: SiteEvalFilters, search: string): SiteEvalRow[] {
  return rows.filter((row) => {
    // The header matched a user against the property's connected-users text (contains).
    const users = [...filters.users, ...filters.excludedUsers].filter((name) => row.connectedUsers.includes(name));
    if (!passes(users, filters.users, filters.excludedUsers)) return false;
    if (!passes([row.month], filters.months, filters.excludedMonths)) return false;
    if (!passes([row.ownershipEntity], filters.ownership, filters.excludedOwnership)) return false;
    if (!passes([row.propertyCategory], filters.categories, filters.excludedCategories)) return false;
    if (!signed(filters.submitted, row.submitted)) return false;
    if (!signed(filters.completed, row.completed)) return false;
    return matchesSearch(search, COLUMNS.map((column) => row[column.key]));
  });
}

/** Month filter choices: the months of these rows, newest first. */
export function monthOptions(rows: readonly SiteEvalRow[]): string[] {
  return monthsNewestFirst(rows.map((row) => row.monthKey)).map(monthLabel);
}

export interface Chip {
  id: string;
  label: string;
  clear: Partial<SiteEvalFilters>;
}

export function filterChips(filters: SiteEvalFilters): Chip[] {
  const chips: Chip[] = [];
  const add = (id: string, name: string, values: string[], clear: Partial<SiteEvalFilters>, not = false) => {
    if (values.length > 0) chips.push({ id, label: `${name}: ${not ? "not " : ""}${values.join(", ")}`, clear });
  };
  add("months", "Month", filters.months, { months: [] });
  add("months-x", "Month", filters.excludedMonths, { excludedMonths: [] }, true);
  add("users", "User", filters.users, { users: [] });
  add("users-x", "User", filters.excludedUsers, { excludedUsers: [] }, true);
  add("ownership", "Ownership", filters.ownership, { ownership: [] });
  add("ownership-x", "Ownership", filters.excludedOwnership, { excludedOwnership: [] }, true);
  add("categories", "Property category", filters.categories, { categories: [] });
  add("categories-x", "Property category", filters.excludedCategories, { excludedCategories: [] }, true);
  if (filters.submitted) chips.push({ id: "submitted", label: `Submitted: ${filters.submitted === "yes" ? "Yes" : "No"}`, clear: { submitted: "" } });
  if (filters.completed) chips.push({ id: "completed", label: `Completed: ${filters.completed === "yes" ? "Yes" : "No"}`, clear: { completed: "" } });
  return chips;
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });
const DATE_KEYS = new Set(["date", "submitted", "completed"]);

function dateKey(value: string): number | null {
  const match = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  return match ? Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]) : null;
}

/** Sort by one column: dates and signatures by date, text A–Z; blanks last both ways; ties keep order. */
export function sortSiteEvals(rows: SiteEvalRow[], key: string, dir: number): SiteEvalRow[] {
  return rows
    .map((row, index) => {
      const text = String(row[(key === "month" ? "monthKey" : key) as ColumnKey] ?? "").trim();
      return { row, index, text, date: DATE_KEYS.has(key) ? dateKey(text) : null };
    })
    .sort((a, b) => {
      if (!a.text || !b.text) return a.text === b.text ? a.index - b.index : a.text ? -1 : 1;
      const primary = a.date != null && b.date != null ? a.date - b.date : collator.compare(a.text, b.text);
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

export function csvColumns(visibleKeys: ReadonlySet<string>): CsvColumn<SiteEvalRow>[] {
  return COLUMNS.filter((column) => column.key === "date" || visibleKeys.has(column.key)).map((column) => ({
    label: column.label,
    value: (row: SiteEvalRow) => row[column.key],
  }));
}
