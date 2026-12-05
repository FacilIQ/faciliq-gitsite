import { matchesSearch, type CsvColumn } from "../../table-preact/report";
import type { DepositRow } from "../types";

type ColumnKey = keyof DepositRow & string;

/** The Deposits table's columns, with the names it had. Ticket # replaces the Select link. */
export const COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: "ticketNumber", label: "Ticket #" },
  { key: "propertyName", label: "Property" },
  { key: "propertyNumber", label: "Property #" },
  { key: "date", label: "Creation Date" },
  { key: "cashTotal", label: "Cash Total" },
  { key: "checkTotal", label: "Check Total" },
  { key: "depositTotal", label: "Deposit Total" },
  { key: "documents", label: "Link to Document(s)" },
];

export const MONEY_KEYS = new Set<string>(["cashTotal", "checkTotal", "depositTotal"]);

export const TOGGLEABLE_KEYS: readonly string[] = COLUMNS.slice(1).map((column) => column.key);

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function moneyText(value: number | null): string {
  return value == null ? "" : usd.format(value);
}

/** The plain text of a cell, for search, sort and export. */
export function cellText(row: DepositRow, key: string): string {
  if (MONEY_KEYS.has(key)) return moneyText(row[key as "cashTotal"]);
  if (key === "documents") return row.documents.map((doc) => doc.name).join(", ");
  return String(row[key as ColumnKey] ?? "");
}

export function filterDeposits(rows: readonly DepositRow[], search: string): DepositRow[] {
  return rows.filter((row) => matchesSearch(search, COLUMNS.map((column) => cellText(row, column.key))));
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

function dateKey(value: string): number | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  return match ? Number(match[3]) * 10000 + Number(match[1]) * 100 + Number(match[2]) : null;
}

/** Sort by one column: amounts and dates as numbers, text A–Z; blanks last both ways; ties keep order. */
export function sortDeposits(rows: DepositRow[], key: string, dir: number): DepositRow[] {
  const value = (row: DepositRow): string | number | null => {
    if (MONEY_KEYS.has(key)) return row[key as "cashTotal"];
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
export function csvColumns(visibleKeys: ReadonlySet<string>, origin = ""): CsvColumn<DepositRow>[] {
  return COLUMNS.filter((column) => column.key === "ticketNumber" || visibleKeys.has(column.key)).map((column) => ({
    label: column.label,
    value: (row: DepositRow) =>
      column.key === "documents" ? row.documents.map((doc) => (/^https?:/i.test(doc.url) ? doc.url : origin + doc.url)).join(" ") : cellText(row, column.key),
  }));
}
