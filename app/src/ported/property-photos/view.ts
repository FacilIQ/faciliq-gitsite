import { dateInRange } from "../table-preact/report";
import type { PhotoRow, SourceKind } from "./types";

/** Source names (photoRows.ts; the rest of that file runs on the server). */
export const KIND_LABEL: Record<SourceKind, string> = {
  property: "Property",
  project: "Project",
  rm: "R&M",
  siteEvaluation: "Site Evaluation",
};

export type ColumnKey = "photo" | "sourceLabel" | "photoType" | "date";

export const COLUMNS: ReadonlyArray<{ key: ColumnKey; label: string }> = [
  { key: "photo", label: "Photo" },
  { key: "sourceLabel", label: "Source" },
  { key: "photoType", label: "Type" },
  { key: "date", label: "Date attached" },
];

/** The source type filter's choices, in the tab's order. */
export const KIND_CHOICES: string[] = (Object.keys(KIND_LABEL) as SourceKind[]).map((kind) => KIND_LABEL[kind]);

export interface PhotoFilters {
  /** Source type labels (KIND_CHOICES) to include / exclude. */
  kinds: string[];
  excludedKinds: string[];
  /** yyyy-mm-dd; "" for an open end. */
  from: string;
  to: string;
}

export const EMPTY_FILTERS: PhotoFilters = { kinds: [], excludedKinds: [], from: "", to: "" };

/** Rows that pass the source type and Date attached filters (both ends inclusive). */
export function filterPhotos(rows: readonly PhotoRow[], filters: PhotoFilters): PhotoRow[] {
  return rows.filter((row) => {
    const kind = KIND_LABEL[row.kind];
    if (filters.kinds.length > 0 && !filters.kinds.includes(kind)) return false;
    if (filters.excludedKinds.includes(kind)) return false;
    if ((filters.from || filters.to) && !dateInRange(row.date, filters.from, filters.to)) return false;
    return true;
  });
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

/** Sort by one column: Date attached by the moment it was attached, text A–Z; blanks last both ways; ties keep order. */
export function sortPhotos(rows: PhotoRow[], key: string, dir: number): PhotoRow[] {
  const value = (row: PhotoRow): string | number | null => {
    if (key === "date") return row.createdMs || null;
    const text = key === "sourceLabel" || key === "photoType" ? row[key].trim() : "";
    return text || null;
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
