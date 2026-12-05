import type { ActionItem, Filters, GroupBy, Sort, SortKey } from "../types";
import { AGING_OPTIONS, CATEGORY_OPTIONS, CLEARED_FILTERS, DATE_BASIS_OPTIONS, DEFAULT_FILTERS, RANGE_OPTIONS, STATUS_OPTIONS } from "./filterOptions";
import { keepKnown } from "../../table-preact/report";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Local YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Inclusive day range for the date filter; null ends are open. */
export function resolveRange(filters: Filters, today: Date): { from: string | null; to: string | null } {
  const to = dayKey(today);
  switch (filters.range) {
    case "last7":
      return { from: dayKey(addDays(today, -7)), to };
    case "last30":
      return { from: dayKey(addDays(today, -30)), to };
    case "thisMonth":
      return { from: dayKey(new Date(today.getFullYear(), today.getMonth(), 1)), to };
    case "prevMonth":
      return {
        from: dayKey(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
        to: dayKey(new Date(today.getFullYear(), today.getMonth(), 0)),
      };
    case "prevQuarter": {
      // Calendar quarters; month -3 on the Date constructor rolls back into the previous year in Q1.
      const start = Math.floor(today.getMonth() / 3) * 3 - 3;
      return {
        from: dayKey(new Date(today.getFullYear(), start, 1)),
        to: dayKey(new Date(today.getFullYear(), start + 3, 0)),
      };
    }
    case "custom":
      return { from: filters.customFrom || null, to: filters.customTo || null };
    default:
      return { from: null, to: null };
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sep 15 – Oct 15, 2026"; the year shows twice only when it differs. */
export function formatRange(from: string | null, to: string | null): string {
  const parts = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return { y, label: `${MONTHS[m - 1]} ${d}` };
  };
  if (!from && !to) return "All dates";
  if (!from) return `Through ${parts(to!).label}, ${parts(to!).y}`;
  if (!to) return `From ${parts(from).label}, ${parts(from).y}`;
  const a = parts(from);
  const b = parts(to);
  return a.y === b.y ? `${a.label} – ${b.label}, ${b.y}` : `${a.label}, ${a.y} – ${b.label}, ${b.y}`;
}

function isOpen(item: ActionItem): boolean {
  return item.status !== "completed";
}

function openMs(item: ActionItem, now: Date): number {
  return now.getTime() - new Date(item.createdAt).getTime();
}

function resolveMs(item: ActionItem): number | null {
  return item.completedAt ? new Date(item.completedAt).getTime() - new Date(item.createdAt).getTime() : null;
}

export function applyFilters(items: ActionItem[], filters: Filters, now: Date): ActionItem[] {
  const { from, to } = resolveRange(filters, now);
  const needle = filters.search.trim().toLowerCase();
  const people = filters.assignedTo;

  return items.filter((item) => {
    if (filters.status !== "all" && item.status !== filters.status) return false;

    if (from || to) {
      const stamp = filters.dateBasis === "completed" ? item.completedAt : item.createdAt;
      if (!stamp) return false;
      const key = dayKey(new Date(stamp));
      if (from && key < from) return false;
      if (to && key > to) return false;
    }

    if (people.length > 0 && !people.includes(item.assignedTo)) return false;

    if (filters.createdBy.length && !filters.createdBy.includes(item.createdBy)) return false;
    if (filters.property.length && !filters.property.includes(item.property)) return false;
    if (filters.category.length && !filters.category.includes(item.category)) return false;
    if (filters.agingOn && !(isOpen(item) && openMs(item, now) > filters.agingHours * HOUR)) return false;

    if (needle) {
      const text = [
        item.ticket,
        item.title,
        item.description,
        item.property,
        item.asset,
        item.assignedTo,
        item.createdBy,
        ...item.notes.map((note) => note.text),
      ]
        .join(" ")
        .toLowerCase();
      if (!text.includes(needle)) return false;
    }
    return true;
  });
}

export interface Summary {
  total: number;
  open: number;
  completed: number;
  /** Whole percent, 0 when there are no items. */
  completionRate: number;
  openOverAging: number;
  /** Completed items with a completion time; null when there are none. */
  avgResolveMs: number | null;
  /** Completed items that have a completion time (the base for resolve-time figures). */
  resolved: number;
  /** Longest time to resolve among those; null when there are none. */
  maxResolveMs: number | null;
  resolvedWithin: number;
  /** Whole percent of `resolved`; null when it is 0. */
  resolvedWithinPct: number | null;
}

export function summarize(items: ActionItem[], agingHours: number, now: Date): Summary {
  const limit = agingHours * HOUR;
  const durations = items.map(resolveMs).filter((ms): ms is number => ms !== null);
  const open = items.filter(isOpen);
  // Status decides completed, so Total = Open + Completed even when a completion stamp is missing.
  const completed = items.length - open.length;
  const resolvedWithin = durations.filter((ms) => ms <= limit).length;
  return {
    total: items.length,
    open: open.length,
    completed,
    completionRate: items.length ? Math.round((completed / items.length) * 100) : 0,
    openOverAging: open.filter((item) => openMs(item, now) > limit).length,
    avgResolveMs: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
    resolved: durations.length,
    // reduce, not Math.max(...): spreading a large array overflows the argument limit.
    maxResolveMs: durations.length ? durations.reduce((a, b) => (a > b ? a : b)) : null,
    resolvedWithin,
    resolvedWithinPct: durations.length ? Math.round((resolvedWithin / durations.length) * 100) : null,
  };
}

export interface RowGroup {
  key: string;
  label: string;
  items: ActionItem[];
}

const GROUP_FIELD: Record<Exclude<GroupBy, "none">, keyof ActionItem> = {
  employee: "assignedTo",
  property: "property",
  category: "category",
};

export function groupRows(items: ActionItem[], groupBy: GroupBy): RowGroup[] {
  if (groupBy === "none") return [{ key: "", label: "", items }];
  const field = GROUP_FIELD[groupBy];
  const groups = new Map<string, ActionItem[]>();
  for (const item of items) {
    const key = String(item[field] || "Unassigned");
    const rows = groups.get(key);
    if (rows) rows.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, rows]) => ({ key, label: key, items: rows }));
}

const sortCollator = new Intl.Collator("en-US", { numeric: true, sensitivity: "base" });

/** The value a column sorts by. Dates and durations sort as numbers; blank is null. */
function sortValue(item: ActionItem, key: SortKey, now: Date): string | number | null {
  switch (key) {
    case "created":
      return item.createdAt ? Date.parse(item.createdAt) : null;
    case "completed":
      return item.completedAt ? Date.parse(item.completedAt) : null;
    case "time":
      return resolveMs(item) ?? openMs(item, now);
    case "notes":
      return item.notesCount;
    default: {
      const text = String(item[key] ?? "").trim();
      return text || null;
    }
  }
}

/** Sort by one column, blanks last in either direction, then by ticket. */
export function sortRows(items: ActionItem[], sort: Sort, now = new Date()): ActionItem[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    const av = sortValue(a, sort.key, now);
    const bv = sortValue(b, sort.key, now);
    if (av === null || bv === null) {
      if (av !== bv) return av === null ? 1 : -1;
      return sortCollator.compare(a.ticket, b.ticket);
    }
    const primary =
      typeof av === "number" && typeof bv === "number" ? av - bv : sortCollator.compare(String(av), String(bv));
    return sign * primary || sortCollator.compare(a.ticket, b.ticket);
  });
}

/** "2d 10h", "5h", "40m". */
export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return `${hours}h`;
  return `${Math.max(0, Math.round(ms / 60_000))}m`;
}

/** "72 hours" -> "72h", "7 days" -> "7d", for the compact card and group labels. */
export function agingShort(hours: number): string {
  return hours % 24 === 0 && hours > 72 ? `${hours / 24}d` : `${hours}h`;
}

export interface FilterChip {
  id: string;
  label: string;
  clear: Partial<Filters>;
}

const lastName = (name: string) => name.split(",")[0].trim();
/** "A", "A, B", or "A +2 more" so long property names keep the chip short. */
const listLabel = (values: string[]) => (values.length > 2 ? `${values[0]} +${values.length - 1} more` : values.join(", "));
const labelOf = <T>(options: Array<{ value: T; label: string }>, value: T) =>
  options.find((option) => option.value === value)?.label ?? String(value);

export function filterChips(filters: Filters, today: Date): FilterChip[] {
  const chips: FilterChip[] = [];
  const { from, to } = resolveRange(filters, today);
  if (filters.range !== "all" && (from || to)) {
    const basis = filters.dateBasis === "completed" ? "Completed" : "Created";
    const dates = formatRange(from, to);
    const name = filters.range === "custom" ? "Custom" : labelOf(RANGE_OPTIONS, filters.range);
    const label = `${basis}: ${name} (${dates})`;
    chips.push({ id: "date", label, clear: { range: "all" } });
  }
  if (filters.status !== "all") {
    chips.push({ id: "status", label: `Status: ${labelOf(STATUS_OPTIONS, filters.status)}`, clear: { status: "all" } });
  }
  if (filters.assignedTo.length > 0) {
    const names = filters.assignedTo.map(lastName).join(", ");
    chips.push({
      id: "assignedTo",
      label: `Assigned to: ${names}`,
      clear: { assignedTo: [] },
    });
  }
  if (filters.createdBy.length) {
    chips.push({ id: "createdBy", label: `Created by: ${listLabel(filters.createdBy.map(lastName))}`, clear: { createdBy: [] } });
  }
  if (filters.property.length) {
    chips.push({ id: "property", label: `Property: ${listLabel(filters.property)}`, clear: { property: [] } });
  }
  if (filters.category.length) {
    chips.push({ id: "category", label: `Category: ${listLabel(filters.category)}`, clear: { category: [] } });
  }
  if (filters.agingOn) {
    chips.push({
      id: "aging",
      label: `Open longer than ${labelOf(AGING_OPTIONS, filters.agingHours)}`,
      clear: { agingOn: false },
    });
  }
  return chips;
}

/** What Remember my filters stores: a preset date range as its fixed dates today, and no search text. */
export function filtersToRemember(filters: Filters, today: Date): Filters {
  if (filters.range === "all" || filters.range === "custom") return { ...filters, search: "" };
  const { from, to } = resolveRange(filters, today);
  return { ...filters, range: "custom", customFrom: from ?? "", customTo: to ?? "", search: "" };
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Remembered filters, with options that no longer exist (people, properties, categories, picklist values) dropped. */
export function restoreActionItemFilters(
  saved: unknown,
  choices: { people: readonly string[]; creators: readonly string[]; properties: readonly string[] },
): Filters {
  if (!saved || typeof saved !== "object") return DEFAULT_FILTERS;
  const record = saved as Partial<Record<keyof Filters, unknown>>;
  const pick = <T>(value: unknown, options: ReadonlyArray<{ value: T }>, fallback: T): T =>
    options.some((option) => option.value === value) ? (value as T) : fallback;
  const day = (value: unknown) => (typeof value === "string" && DAY_KEY.test(value) ? value : "");
  return {
    status: pick(record.status, STATUS_OPTIONS, DEFAULT_FILTERS.status),
    dateBasis: pick(record.dateBasis, DATE_BASIS_OPTIONS, DEFAULT_FILTERS.dateBasis),
    range: pick(record.range, RANGE_OPTIONS, DEFAULT_FILTERS.range),
    customFrom: day(record.customFrom),
    customTo: day(record.customTo),
    assignedTo: keepKnown(record.assignedTo as string[], choices.people),
    createdBy: keepKnown(record.createdBy as string[], choices.creators),
    property: keepKnown(record.property as string[], choices.properties),
    category: keepKnown(record.category as string[], CATEGORY_OPTIONS),
    agingOn: record.agingOn === true,
    agingHours: pick(record.agingHours, AGING_OPTIONS, DEFAULT_FILTERS.agingHours),
    search: "",
  };
}

/** Clear all keeps the free-text search the user typed; the chips reset. */
export function clearAll(filters: Filters): Filters {
  return { ...CLEARED_FILTERS, search: filters.search };
}

/** Sorted unique non-empty values from the rows plus `extra`, for building dropdown options. */
export function distinct(items: ActionItem[], pick: (item: ActionItem) => string | string[], extra: string[] = []): string[] {
  const values = new Set<string>(extra.filter(Boolean));
  for (const item of items) {
    const value = pick(item);
    for (const v of Array.isArray(value) ? value : [value]) if (v) values.add(v);
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

/** "10/12/2026 8:30 AM" in local time; "—" when there is no stamp. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const hours = d.getHours() % 12 || 12;
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const day = `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
  return `${day} ${hours}:${minutes} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

/**
 * Time open (open items, now − created) or time to resolve (completed − created).
 * `flag` is set past the aging threshold: "72h+" while open, "Late (>72h)" once completed.
 */
export function itemTime(item: ActionItem, agingHours: number, now: Date): { label: string; flag: string | null } {
  const ms = resolveMs(item) ?? openMs(item, now);
  if (ms <= agingHours * HOUR) return { label: formatDuration(ms), flag: null };
  const limit = agingShort(agingHours);
  return { label: formatDuration(ms), flag: item.completedAt ? `Late (>${limit})` : `${limit}+` };
}
