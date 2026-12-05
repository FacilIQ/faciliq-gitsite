import type { ComponentChildren } from "preact";

export interface TableColumn<T extends Record<string, unknown>> {
  key: keyof T & string;
  label: string;
  /** Fixed column width (e.g. "7.5rem") for aligned split header/body tables. */
  width?: string;
  /** Minimum column width; defaults to `width` when set. */
  minWidth?: string;
  /** Custom cell renderer; defaults to stringifying the row value. */
  render?: (row: T, index: number) => ComponentChildren;
  /** When false, the column header is not sortable. Defaults to true. */
  sortable?: boolean;
  /** Read a number for the sticky totals footer. Blank values are skipped. */
  sum?: (row: T) => number | null | undefined;
  /** Format that column's total. Defaults to a grouped number. */
  formatTotal?: (total: number) => ComponentChildren;
}
