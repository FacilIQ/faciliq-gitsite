import type { TableColumn } from "./types";

export type { TableColumn };

function includesQuery(value: unknown, q: string): boolean {
  return value != null && String(value).toLowerCase().includes(q);
}

export function filterRows<T extends Record<string, unknown>>(
  rows: T[],
  term: string,
  columns: TableColumn<T>[],
  searchText?: (row: T) => unknown,
): T[] {
  const q = term.trim().toLowerCase();
  if (!q) return rows.slice();
  return rows.filter((row) => {
    if (columns.some((col) => includesQuery(row[col.key], q))) return true;
    return searchText ? includesQuery(searchText(row), q) : false;
  });
}

export function sortRows<T extends Record<string, unknown>>(
  rows: T[],
  key: (keyof T & string) | null,
  dir: number,
): T[] {
  if (!key) return rows;
  return rows.slice().sort((a, b) => compareValues(a[key], b[key], dir));
}

/** MM/dd/yyyy column text. parseFloat would keep only the month, so dates sort by calendar order. */
function slashDateSortKey(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return year * 10000 + month * 100 + day;
}

function compareValues(a: unknown, b: unknown, dir: number): number {
  const left = a ?? "";
  const right = b ?? "";
  const leftDate = slashDateSortKey(left);
  const rightDate = slashDateSortKey(right);
  if (leftDate != null && rightDate != null) return (leftDate - rightDate) * dir;
  const leftNum = parseFloat(String(left).replace(/,/g, ""));
  const rightNum = parseFloat(String(right).replace(/,/g, ""));
  if (!isNaN(leftNum) && !isNaN(rightNum)) return (leftNum - rightNum) * dir;
  return String(left).localeCompare(String(right)) * dir;
}

/** Page buttons: 1, current ± window, last, with ellipses between gaps. */
export function buildPageButtons(pages: number, current: number, window = 2): (number | "…")[] {
  const out: (number | "…")[] = [];
  for (let p = 1; p <= pages; p++) {
    if (p === 1 || p === pages || (p >= current - window && p <= current + window)) {
      out.push(p);
    } else if (out[out.length - 1] !== "…") {
      out.push("…");
    }
  }
  return out;
}

export function cellText(value: unknown): string {
  return value == null ? "" : String(value);
}
