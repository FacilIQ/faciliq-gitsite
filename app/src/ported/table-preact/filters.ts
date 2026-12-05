import type { TableColumn } from "./types";

export type ColumnFilterOperator = "contains" | "equals" | "startsWith";

export interface ColumnFilter<T extends Record<string, unknown>> {
  id: string;
  columnKey: keyof T & string;
  operator: ColumnFilterOperator;
  value: string;
}

function matchesFilter<T extends Record<string, unknown>>(
  row: T,
  filter: ColumnFilter<T>,
): boolean {
  const raw = row[filter.columnKey];
  const cell = raw == null ? "" : String(raw).toLowerCase();
  const term = filter.value.trim().toLowerCase();
  if (!term) return true;

  switch (filter.operator) {
    case "equals":
      return cell === term;
    case "startsWith":
      return cell.startsWith(term);
    default:
      return cell.includes(term);
  }
}

export function applyColumnFilters<T extends Record<string, unknown>>(
  rows: T[],
  filters: ColumnFilter<T>[],
): T[] {
  const active = filters.filter((filter) => filter.value.trim() !== "");
  if (!active.length) return rows.slice();
  return rows.filter((row) => active.every((filter) => matchesFilter(row, filter)));
}

export function createFilterId(): string {
  return "f-" + Math.random().toString(36).slice(2, 10);
}

export const FILTER_OPERATORS: { value: ColumnFilterOperator; label: string }[] = [
  { value: "contains", label: "contains" },
  { value: "equals", label: "equals" },
  { value: "startsWith", label: "starts with" },
];

export type { TableColumn };
