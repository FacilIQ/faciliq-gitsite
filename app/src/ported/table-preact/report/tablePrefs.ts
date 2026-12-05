// Remembered table state per user and table, stored by the /b/tablePrefs endpoint
// (apps/endpoints/table-prefs). Pure helpers plus the fetch/post client.

export const TABLE_PREFS_ENDPOINT = "/b/tablePrefs";

/** Visible toggleable columns, plus every toggleable key the table offered when they were saved. */
export interface SavedColumns {
  visible: string[];
  known: string[];
}

export interface TablePrefs {
  columns: SavedColumns | null;
  rememberFilters: boolean;
  /** The table's own filter shape; null while the toggle is off. */
  filters: unknown;
}

export const EMPTY_TABLE_PREFS: TablePrefs = { columns: null, rememberFilters: false, filters: null };

/**
 * Visible columns for a table: the defaults when nothing is saved, else exactly the saved
 * visible keys. A column the user never turned on starts off, so a column added later does
 * not change a saved layout. A saved key the table does not offer (yet) is harmless: only
 * offered columns render.
 */
export function restoreVisibleKeys(saved: SavedColumns | null, defaults: Iterable<string>): Set<string> {
  return new Set(saved ? saved.visible : defaults);
}

/**
 * What to store after a column change. Keys the table does not offer right now (an org's
 * unit-head column whose list has not loaded yet) keep their saved state.
 */
export function mergeSavedColumns(
  previous: SavedColumns | null,
  toggleable: readonly string[],
  visible: ReadonlySet<string>,
): SavedColumns {
  const offered = new Set(toggleable);
  const known = [...new Set([...(previous?.known ?? []), ...toggleable])];
  const keepVisible = (previous?.visible ?? []).filter((key) => !offered.has(key));
  return { visible: [...toggleable.filter((key) => visible.has(key)), ...keepVisible], known };
}

/** Restored filter values that still exist; the rest are dropped silently. */
export function keepKnown<T>(values: readonly T[] | null | undefined, options: Iterable<T>): T[] {
  if (!Array.isArray(values)) return [];
  const allowed = new Set(options);
  return values.filter((value) => allowed.has(value));
}

function stringList(value: unknown): string[] | null {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : null;
}

export function parseTablePrefs(raw: unknown): TablePrefs {
  if (!raw || typeof raw !== "object") return { ...EMPTY_TABLE_PREFS };
  const record = raw as Record<string, unknown>;
  const rawColumns = record.columns as Record<string, unknown> | null | undefined;
  const visible = rawColumns && typeof rawColumns === "object" ? stringList(rawColumns.visible) : null;
  const known = rawColumns && typeof rawColumns === "object" ? stringList(rawColumns.known) : null;
  const rememberFilters = record.rememberFilters === true;
  return {
    columns: visible && known ? { visible, known } : null,
    rememberFilters,
    filters: rememberFilters && record.filters !== undefined ? record.filters : null,
  };
}

function prefsUrl(endpoint: string, action: string, tableId: string): string {
  const separator = endpoint.includes("?") ? "&" : "?";
  return `${endpoint}${separator}action=${action}&table=${encodeURIComponent(tableId)}`;
}

export async function fetchTablePrefs(
  tableId: string,
  signal?: AbortSignal,
  endpoint = TABLE_PREFS_ENDPOINT,
): Promise<TablePrefs> {
  const response = await fetch(prefsUrl(endpoint, "get", tableId), {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error(`Table prefs HTTP ${response.status}`);
  const payload = (await response.json()) as { prefs?: unknown };
  return parseTablePrefs(payload?.prefs);
}

export async function postTablePrefs(tableId: string, prefs: TablePrefs, endpoint = TABLE_PREFS_ENDPOINT): Promise<void> {
  const response = await fetch(prefsUrl(endpoint, "save", tableId), {
    method: "POST",
    credentials: "same-origin",
    // Lets a save started as the page closes finish.
    keepalive: true,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
    },
    body: new URLSearchParams({ prefs: JSON.stringify(prefs) }).toString(),
  });
  if (!response.ok) throw new Error(`Table prefs save HTTP ${response.status}`);
}
