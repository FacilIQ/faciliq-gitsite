import { keepKnown, matchesSearch, type CsvColumn } from "../../table-preact/report";
import { sortByStatusRank } from "./contractorStatusSort";
import { coversProperty } from "./vendorPropertyScope";
import type { ContractorRow } from "../types";

/** What the search box matches for a national vendor, since it has no properties listed. */
const NATIONAL_LABEL = "National vendor";

/** Columns in table order, named as on the native Contractors list. */
export const COLUMNS = [
  { key: "company", label: "Vendor/Contractor" },
  { key: "vendorCode", label: "Vendor code" },
  { key: "status", label: "Status" },
  { key: "phone", label: "Phone" },
  { key: "primaryContact", label: "Primary contact" },
  { key: "emails", label: "All Emails" },
  { key: "state", label: "State" },
  { key: "city", label: "City" },
  { key: "wcInsurance", label: "WC insurance expiration" },
] as const satisfies ReadonlyArray<{ key: keyof ContractorRow & string; label: string }>;

export type ColumnKey = (typeof COLUMNS)[number]["key"];

/** Vendor/Contractor always shows; the rest can be hidden from the Columns menu. */
export const TOGGLEABLE_KEYS: readonly string[] = COLUMNS.slice(1).map((column) => column.key);

/** The Status filter's choices. "Blank" is a contractor with no status yet. */
export const STATUS_OPTIONS = ["Approved", "Pending", "Not Approved", "Blank"] as const;

/** The Type filter's choices: contractors who do not log in, and everyone else. */
export const TYPE_OPTIONS = ["Records only", "Uses FacilIQ"] as const;

/** One include/exclude list per filter; an empty include list means any. */
export interface ContractorFilters {
  statuses: string[];
  excludedStatuses: string[];
  vendorCodes: string[];
  excludedVendorCodes: string[];
  cities: string[];
  excludedCities: string[];
  states: string[];
  excludedStates: string[];
  properties: string[];
  excludedProperties: string[];
  types: string[];
  excludedTypes: string[];
}

export const EMPTY_FILTERS: ContractorFilters = {
  statuses: [],
  excludedStatuses: [],
  vendorCodes: [],
  excludedVendorCodes: [],
  cities: [],
  excludedCities: [],
  states: [],
  excludedStates: [],
  properties: [],
  excludedProperties: [],
  types: [],
  excludedTypes: [],
};

/** A national vendor is attached to every property; any other contractor only to the ones picked. */
function passesProperties(row: ContractorRow, selected: readonly string[], excluded: readonly string[]): boolean {
  const covers = (property: string) => coversProperty(row.national, row.properties, property);
  if (selected.length > 0 && !selected.some(covers)) return false;
  return !excluded.some(covers);
}

function passes(values: readonly string[], selected: readonly string[], excluded: readonly string[]): boolean {
  if (selected.length > 0 && !selected.some((value) => values.includes(value))) return false;
  return !excluded.some((value) => values.includes(value));
}

/** Choices for a text filter: the distinct non-blank values on the rows, A–Z. */
export function distinctValues(rows: readonly ContractorRow[], read: (row: ContractorRow) => string | string[]): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    const value = read(row);
    for (const item of Array.isArray(value) ? value : [value]) if (item.trim()) values.add(item.trim());
  }
  return [...values].sort((a, b) => a.localeCompare(b, "en-US", { numeric: true, sensitivity: "base" }));
}

function statusChoice(row: ContractorRow): string {
  return row.status || "Blank";
}

function typeChoice(row: ContractorRow): string {
  return row.recordsOnly ? "Records only" : "Uses FacilIQ";
}

/** Rows that pass the Status filter and the search-all box (every column). */
export function filterContractors(rows: readonly ContractorRow[], filters: ContractorFilters, search: string): ContractorRow[] {
  return rows.filter((row) => {
    if (!passes([statusChoice(row)], filters.statuses, filters.excludedStatuses)) return false;
    if (!passes([row.vendorCode.trim()], filters.vendorCodes, filters.excludedVendorCodes)) return false;
    if (!passes([row.city.trim()], filters.cities, filters.excludedCities)) return false;
    if (!passes([row.state.trim()], filters.states, filters.excludedStates)) return false;
    if (!passesProperties(row, filters.properties, filters.excludedProperties)) return false;
    if (!passes([typeChoice(row)], filters.types, filters.excludedTypes)) return false;
    return matchesSearch(search, [...COLUMNS.map((column) => row[column.key]), ...row.properties, ...(row.national ? [NATIONAL_LABEL] : [])]);
  });
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

/** MM/DD/YYYY as a sortable number; null when blank or not a date. */
function dateKey(value: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  return Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]);
}

/**
 * Sort by one column. Status follows the list's order (Not Approved, Pending, Approved);
 * every column keeps blanks last in both directions. Ties keep the incoming order.
 */
export function sortContractors(rows: ContractorRow[], key: string, dir: number): ContractorRow[] {
  if (key === "status") return sortByStatusRank(rows, (row) => row.status, dir < 0 ? "desc" : "asc");
  const value = (row: ContractorRow) => String(row[key as keyof ContractorRow] ?? "").trim();
  return rows
    .map((row, index) => ({ row, index, text: value(row) }))
    .sort((a, b) => {
      if (!a.text || !b.text) return a.text === b.text ? a.index - b.index : a.text ? -1 : 1;
      const ad = key === "wcInsurance" ? dateKey(a.text) : null;
      const bd = key === "wcInsurance" ? dateKey(b.text) : null;
      const primary = ad != null && bd != null ? ad - bd : collator.compare(a.text, b.text);
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

export interface Chip {
  id: string;
  label: string;
  clear: Partial<ContractorFilters>;
}

/** The include/exclude pairs, with the name each chip shows. */
export const FILTER_FIELDS = [
  { include: "statuses", exclude: "excludedStatuses", name: "Status" },
  { include: "vendorCodes", exclude: "excludedVendorCodes", name: "Vendor code" },
  { include: "cities", exclude: "excludedCities", name: "City" },
  { include: "states", exclude: "excludedStates", name: "State" },
  { include: "properties", exclude: "excludedProperties", name: "Property" },
  { include: "types", exclude: "excludedTypes", name: "Type" },
] as const satisfies ReadonlyArray<{ include: keyof ContractorFilters; exclude: keyof ContractorFilters; name: string }>;

/** Remembered filters (Remember my filters): each list keeps only values its filter still offers. */
export function restoreContractorFilters(
  saved: unknown,
  options: Record<(typeof FILTER_FIELDS)[number]["include"], readonly string[]>,
): ContractorFilters {
  if (!saved || typeof saved !== "object") return EMPTY_FILTERS;
  const record = saved as Partial<Record<keyof ContractorFilters, unknown>>;
  const restored = { ...EMPTY_FILTERS };
  for (const field of FILTER_FIELDS) {
    restored[field.include] = keepKnown(record[field.include] as string[], options[field.include]);
    restored[field.exclude] = keepKnown(record[field.exclude] as string[], options[field.include]);
  }
  return restored;
}

/** One chip per filter's included values and one per its excluded values. */
export function filterChips(filters: ContractorFilters): Chip[] {
  const chips: Chip[] = [];
  for (const field of FILTER_FIELDS) {
    const included = filters[field.include];
    const excluded = filters[field.exclude];
    if (included.length > 0) chips.push({ id: field.include, label: `${field.name}: ${included.join(", ")}`, clear: { [field.include]: [] } });
    if (excluded.length > 0) chips.push({ id: field.exclude, label: `${field.name}: not ${excluded.join(", ")}`, clear: { [field.exclude]: [] } });
  }
  return chips;
}

/** Export columns: the visible columns, as plain text. */
export function csvColumns(visibleKeys: ReadonlySet<string>): CsvColumn<ContractorRow>[] {
  return COLUMNS.filter((column) => column.key === "company" || visibleKeys.has(column.key)).map((column) => ({
    label: column.label,
    value: (row: ContractorRow) => row[column.key],
  }));
}
