import { matchesSearch, type CsvColumn } from "../../table-preact/report";
import type { ContractorProjectRow } from "../types";

/** Columns in table order, named as on the Projects tab before. */
export const COLUMNS = [
  { key: "project", label: "Project" },
  { key: "ticketNumber", label: "Ticket #" },
  { key: "asset", label: "Asset" },
  { key: "propertyName", label: "Property name" },
  { key: "propertyAddress", label: "Property address" },
  { key: "description", label: "Description of Work" },
  { key: "contractAmount", label: "Contract amount" },
  { key: "expectedCompletion", label: "Expected Completion Date" },
  { key: "jobComplete", label: "Job complete" },
  { key: "invoiceSent", label: "Invoice sent" },
  { key: "invoiceNums", label: "Invoice #" },
  { key: "status", label: "Status" },
  { key: "nextAction", label: "Next action" },
] as const satisfies ReadonlyArray<{ key: keyof ContractorProjectRow & string; label: string }>;

/** Project always shows; the rest can be hidden from the Columns menu. */
export const TOGGLEABLE_KEYS: readonly string[] = COLUMNS.slice(1).map((column) => column.key);

/** Columns shown when the tab opens; the rest (Asset, Job complete, Invoice sent, Invoice #, Status) start hidden in the Columns menu. */
export const DEFAULT_VISIBLE_KEYS: readonly string[] = [
  "ticketNumber",
  "propertyName",
  "propertyAddress",
  "description",
  "contractAmount",
  "expectedCompletion",
  "nextAction",
];

/** Which jobs the table shows. "open" is the default, as the tab opened before. */
export type JobsView = "open" | "closed" | "all";

export const JOBS_VIEWS: ReadonlyArray<{ value: JobsView; label: string }> = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Complete and closed" },
  { value: "all", label: "All" },
];

export function jobsViewLabel(view: JobsView): string {
  return JOBS_VIEWS.find((option) => option.value === view)?.label ?? "All";
}

/** Phase 2 filters. Each list is include/exclude; an empty include list means any. */
export interface ProjectFilters {
  /** Expected Completion Date range, yyyy-mm-dd; "" leaves that end open. */
  dateFrom: string;
  dateTo: string;
  statuses: string[];
  excludedStatuses: string[];
  invoiceNums: string[];
  excludedInvoiceNums: string[];
  /** Contract amount range; null leaves that end open. */
  amountMin: number | null;
  amountMax: number | null;
  properties: string[];
  excludedProperties: string[];
  tickets: string[];
  excludedTickets: string[];
}

export const EMPTY_FILTERS: ProjectFilters = {
  dateFrom: "",
  dateTo: "",
  statuses: [],
  excludedStatuses: [],
  invoiceNums: [],
  excludedInvoiceNums: [],
  amountMin: null,
  amountMax: null,
  properties: [],
  excludedProperties: [],
  tickets: [],
  excludedTickets: [],
};

function passes(values: readonly string[], selected: readonly string[], excluded: readonly string[]): boolean {
  if (selected.length > 0 && !selected.some((value) => values.includes(value))) return false;
  return !excluded.some((value) => values.includes(value));
}

/** The invoice numbers on a row ("A, B" holds two). */
export function invoiceList(row: ContractorProjectRow): string[] {
  return row.invoiceNums.split(",").map((value) => value.trim()).filter(Boolean);
}

function isoOf(usDate: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(usDate.trim());
  return match ? `${match[3]}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}` : "";
}

/** True when the row passes every Phase 2 filter. A blank date or amount fails a set range. */
export function passesFilters(row: ContractorProjectRow, filters: ProjectFilters): boolean {
  if (filters.dateFrom || filters.dateTo) {
    const iso = isoOf(row.expectedCompletion);
    if (!iso || (filters.dateFrom && iso < filters.dateFrom) || (filters.dateTo && iso > filters.dateTo)) return false;
  }
  if (filters.amountMin != null || filters.amountMax != null) {
    const amount = row.contractAmount;
    if (amount == null) return false;
    if (filters.amountMin != null && amount < filters.amountMin) return false;
    if (filters.amountMax != null && amount > filters.amountMax) return false;
  }
  return (
    passes([row.status], filters.statuses, filters.excludedStatuses) &&
    passes(invoiceList(row), filters.invoiceNums, filters.excludedInvoiceNums) &&
    passes([row.propertyName], filters.properties, filters.excludedProperties) &&
    passes([row.ticketNumber], filters.tickets, filters.excludedTickets)
  );
}

/** Choices for a list filter: the distinct non-blank values on the rows, A–Z. */
export function distinctValues(rows: readonly ContractorProjectRow[], read: (row: ContractorProjectRow) => string | string[]): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    const value = read(row);
    for (const item of Array.isArray(value) ? value : [value]) if (item.trim()) values.add(item.trim());
  }
  return [...values].sort((a, b) => a.localeCompare(b, "en-US", { numeric: true, sensitivity: "base" }));
}

/** Rows in the chosen view that pass the filters and match the search-all box (every column). */
export function filterProjects(
  rows: readonly ContractorProjectRow[],
  view: JobsView,
  search: string,
  filters: ProjectFilters = EMPTY_FILTERS,
): ContractorProjectRow[] {
  return rows.filter((row) => {
    if (view === "open" && row.closed) return false;
    if (view === "closed" && !row.closed) return false;
    if (!passesFilters(row, filters)) return false;
    return matchesSearch(
      search,
      // Former ticket numbers too, so a converted project is found by its old number.
      [...COLUMNS.map((column) => (column.key === "contractAmount" ? moneyText(row.contractAmount) : row[column.key])), row.formerTicketNumbers || ""],
    );
  });
}

// Cents kept, as the tab showed them before: contract amounts are exact.
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function moneyText(value: number | null): string {
  return value == null ? "" : usd.format(value);
}

const DATE_KEYS = new Set(["expectedCompletion", "jobComplete", "invoiceSent"]);
const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

/** The first MM/DD/YYYY in the text as a sortable number (signatures start with the signer's name). */
function dateKey(value: string): number | null {
  const match = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  if (!match) return null;
  return Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]);
}

function sortValue(row: ContractorProjectRow, key: string): string | number | null {
  if (key === "contractAmount") return row.contractAmount;
  const text = String(row[key as keyof ContractorProjectRow] ?? "").trim();
  if (!text) return null;
  if (DATE_KEYS.has(key)) return dateKey(text) ?? text;
  return text;
}

/** Sort by one column: money and dates as numbers, text A–Z; blanks last both ways; ties keep order. */
export function sortProjects(rows: ContractorProjectRow[], key: string, dir: number): ContractorProjectRow[] {
  return rows
    .map((row, index) => ({ row, index, value: sortValue(row, key) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1;
      const primary =
        typeof a.value === "number" && typeof b.value === "number"
          ? a.value - b.value
          : collator.compare(String(a.value), String(b.value));
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

/** Export columns: Project plus the visible columns, as plain text. */
export function csvColumns(visibleKeys: ReadonlySet<string>): CsvColumn<ContractorProjectRow>[] {
  return COLUMNS.filter((column) => column.key === "project" || visibleKeys.has(column.key)).map((column) => ({
    label: column.label,
    value: (row: ContractorProjectRow) =>
      column.key === "contractAmount" ? moneyText(row.contractAmount) : row[column.key],
  }));
}
