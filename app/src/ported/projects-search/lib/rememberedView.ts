// Remembered columns and filters (/b/tablePrefs) for the built-in reports. Each preset is its
// own table: `projects:<preset id>`. A named saved report, a new report, and a URL that carries
// report state use none of this, so an open saved report always wins.
import { keepKnown, restoreVisibleKeys, type TablePrefs } from "../../table-preact/report";
import { isToggleableColumnKey, orderedColumnKeys, type ToggleableColumnKey } from "../components/ColumnVisibilityMenu";
import { LIST_FILTER_KEYS, type ExcludedFilters, type ListFilterKey, type ProjectFilters } from "./projectFilters";
import { parseSavedReport, type SavedReportSnapshot } from "./savedReports";
import type { ProjectTabId } from "../types";

export function reportTableId(doc: { kind: string; id: string }): string | null {
  return doc.kind === "preset" ? `projects:${doc.id}` : null;
}

/** What Remember my filters stores: the Source switch and the filters. */
export interface RememberedFilters {
  tab: ProjectTabId;
  filters: ProjectFilters;
}

/** Stored filters with the saved-report parser's shape checks, or null. */
export function readRememberedFilters(raw: unknown): RememberedFilters | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const parsed = parseSavedReport({ id: "remembered", name: "remembered", snapshot: { tab: record.tab, filters: record.filters, columns: ["ticketNumber"] } });
  return parsed ? { tab: parsed.snapshot.tab, filters: parsed.snapshot.filters } : null;
}

/** The report as it opens: the preset, then the user's remembered columns and (when on) filters. */
export function applyRemembered(base: SavedReportSnapshot, prefs: TablePrefs): SavedReportSnapshot {
  let next = base;
  if (prefs.columns) {
    const visible = [...restoreVisibleKeys(prefs.columns, base.columns)].filter(isToggleableColumnKey);
    if (visible.length > 0) next = { ...next, columns: orderedColumnKeys(new Set<ToggleableColumnKey>(visible)) };
  }
  const remembered = prefs.rememberFilters ? readRememberedFilters(prefs.filters) : null;
  if (remembered) next = { ...next, tab: remembered.tab, filters: remembered.filters };
  return next;
}

export type FilterChoices = Record<ListFilterKey, readonly string[]>;

/**
 * Remembered list values that no longer exist (a deactivated supervisor, a removed project type),
 * dropped silently. Null when nothing was dropped.
 */
export function dropStaleFilters(filters: ProjectFilters, choices: FilterChoices): ProjectFilters | null {
  let changed = false;
  const next: ProjectFilters = { ...filters };
  for (const key of LIST_FILTER_KEYS) {
    const kept = keepKnown(filters[key], choices[key]);
    if (kept.length !== filters[key].length) {
      next[key] = kept;
      changed = true;
    }
  }
  const excluded: ExcludedFilters = {};
  for (const [key, values] of Object.entries(filters.excluded ?? {}) as Array<[ListFilterKey, string[]]>) {
    const kept = keepKnown(values, choices[key] ?? []);
    if (kept.length !== values.length) changed = true;
    if (kept.length > 0) excluded[key] = kept;
  }
  if (!changed) return null;
  next.excluded = excluded;
  return next;
}
