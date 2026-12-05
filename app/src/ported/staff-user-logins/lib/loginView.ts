import { matchesSearch, type CsvColumn } from "../../table-preact/report";
import type { LoginRow } from "../types";

export const COLUMNS = [
  { key: "name", label: "User" },
  { key: "email", label: "Email" },
  { key: "title", label: "Title" },
  { key: "lastLogin", label: "Last login" },
  { key: "logins", label: "Logins, last 30 days" },
] as const satisfies ReadonlyArray<{ key: keyof LoginRow & string; label: string }>;

/** The viewer's local day of an ISO instant, like the Last login column. */
export function formatDay(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone });
}

/** Heading of the logins column. Until counting has run 30 days the count covers less, so it names the day counting started. */
export function loginsLabel(trackingSince: string | null | undefined, timeZone?: string): string {
  const day = trackingSince ? formatDay(trackingSince, timeZone) : "";
  return day ? `Logins since ${day}` : "Logins, last 30 days";
}

/** A column's heading, with this payload's logins heading. */
export function columnLabel(key: string, label: string, logins: string): string {
  return key === "logins" ? logins : label;
}

/** User always shows; the rest can be hidden from the Columns menu. */
export const TOGGLEABLE_KEYS: readonly string[] = COLUMNS.slice(1).map((column) => column.key);

/** "11/12/2026 3:04 PM" in the viewer's time zone (or `timeZone`); "" for a user who never logged in. */
export function formatLogin(iso: string, timeZone?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    timeZone,
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).replace(",", "");
}

export interface LoginFilters {
  titles: string[];
  excludedTitles: string[];
}

export const EMPTY_FILTERS: LoginFilters = { titles: [], excludedTitles: [] };

/** "No title" stands for a user whose profiles carry none. */
export const NO_TITLE = "No title";

function titlesOf(row: LoginRow): string[] {
  const titles = row.title
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return titles.length ? titles : [NO_TITLE];
}

export function titleOptions(rows: readonly LoginRow[]): string[] {
  const values = new Set<string>();
  for (const row of rows) for (const title of titlesOf(row)) values.add(title);
  return [...values].sort((a, b) => a.localeCompare(b, "en-US", { sensitivity: "base" }));
}

/** Rows that pass the Title filter and the search-all box (every column, dates as shown). */
export function filterLogins(rows: readonly LoginRow[], filters: LoginFilters, search: string, timeZone?: string): LoginRow[] {
  return rows.filter((row) => {
    const titles = titlesOf(row);
    if (filters.titles.length && !filters.titles.some((t) => titles.includes(t))) return false;
    if (filters.excludedTitles.some((t) => titles.includes(t))) return false;
    return matchesSearch(search, [row.name, row.email, row.title, formatLogin(row.lastLogin, timeZone), String(row.logins)]);
  });
}

const collator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

/** Sort by one column. Last login sorts by time, the count as a number; blanks last both ways. */
export function sortLogins(rows: LoginRow[], key: string, dir: number): LoginRow[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      if (key === "logins") return (a.row.logins - b.row.logins) * dir || a.index - b.index;
      const av = String(a.row[key as keyof LoginRow] ?? "").trim();
      const bv = String(b.row[key as keyof LoginRow] ?? "").trim();
      if (!av || !bv) return av === bv ? a.index - b.index : av ? -1 : 1;
      const primary = key === "lastLogin" ? Date.parse(av) - Date.parse(bv) : collator.compare(av, bv);
      return primary * dir || a.index - b.index;
    })
    .map((entry) => entry.row);
}

export interface Chip {
  id: string;
  label: string;
  clear: Partial<LoginFilters>;
}

export function filterChips(filters: LoginFilters): Chip[] {
  const chips: Chip[] = [];
  if (filters.titles.length) chips.push({ id: "titles", label: `Title: ${filters.titles.join(", ")}`, clear: { titles: [] } });
  if (filters.excludedTitles.length)
    chips.push({ id: "excludedTitles", label: `Title: not ${filters.excludedTitles.join(", ")}`, clear: { excludedTitles: [] } });
  return chips;
}

/** Export columns: the visible columns, as shown on screen ("—", the blank dash, for a user who never logged in; a leading "-" would be escaped as a formula). */
export function csvColumns(visibleKeys: ReadonlySet<string>, timeZone?: string, logins = loginsLabel(null)): CsvColumn<LoginRow>[] {
  return COLUMNS.filter((column) => column.key === "name" || visibleKeys.has(column.key)).map((column) => ({
    label: columnLabel(column.key, column.label, logins),
    value: (row: LoginRow) =>
      column.key === "lastLogin" ? formatLogin(row.lastLogin, timeZone) || "—" : column.key === "logins" ? String(row.logins) : row[column.key],
  }));
}
