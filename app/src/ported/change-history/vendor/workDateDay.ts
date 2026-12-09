// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/change-history-capex/static/workDateDay.ts.
// Only port edit: the org name in the editWorkDateBounds comment is removed (public repo).

export type CalendarDate = { year: number; month: number; day: number };
export type MonthDayAnchor = "start" | "end";

export const EDIT_YEARS_BACK = 10;
export const EDIT_YEARS_AHEAD = 10;

export function monthDayAnchor(raw: string | null | undefined): MonthDayAnchor {
  const value = String(raw ?? "").trim().toLowerCase();
  return value === "end" || value === "last" ? "end" : "start";
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] || 0;
}

const BUDGETED_CAPEX_TYPE = "futureCapexProject";

function shiftYears(date: CalendarDate, years: number): CalendarDate {
  const year = date.year + years;
  return { year, month: date.month, day: Math.min(date.day, daysInMonth(year, date.month)) };
}

export function dayBefore(date: CalendarDate): CalendarDate {
  if (date.day > 1) return { ...date, day: date.day - 1 };
  if (date.month > 1) {
    const month = date.month - 1;
    return { year: date.year, month, day: daysInMonth(date.year, month) };
  }
  return { year: date.year - 1, month: 12, day: 31 };
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function sameDate(a: CalendarDate | null, b: CalendarDate | null): boolean {
  return a != null && b != null && compareDates(a, b) === 0;
}

export function parseIsoDate(raw: string | null | undefined): CalendarDate | null {
  const match = String(raw ?? "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export type EditWorkDateBounds = { min: CalendarDate; max: CalendarDate };

/**
 * One org (`openWindow`, the host quirk) can move any project to any day from ten years back
 * through ten years ahead. Every other org keeps the create-form window:
 * Budgeted Capex in a future budget year, everything else in the working year.
 */
export function editWorkDateBounds(opts: {
  currentYear: number;
  projectType?: string | null;
  budgetedMinIso?: string | null;
  openWindow?: boolean;
}): EditWorkDateBounds {
  if (opts.openWindow) {
    return {
      min: { year: opts.currentYear - EDIT_YEARS_BACK, month: 1, day: 1 },
      max: { year: opts.currentYear + EDIT_YEARS_AHEAD, month: 12, day: 31 },
    };
  }
  const nextStart = parseIsoDate(opts.budgetedMinIso);
  if (opts.projectType === BUDGETED_CAPEX_TYPE) {
    const min = nextStart ?? { year: opts.currentYear + 1, month: 1, day: 1 };
    return { min, max: { year: min.year + 10, month: 12, day: 31 } };
  }
  if (!nextStart) {
    return {
      min: { year: opts.currentYear, month: 1, day: 1 },
      max: { year: opts.currentYear, month: 12, day: 31 },
    };
  }
  return { min: shiftYears(nextStart, -1), max: dayBefore(nextStart) };
}

export function dateInBounds(date: CalendarDate, bounds: EditWorkDateBounds): boolean {
  return compareDates(date, bounds.min) >= 0 && compareDates(date, bounds.max) <= 0;
}

/** January 1 is the year-only sentinel, so the day list never offers it. */
export function daySelectable(
  date: CalendarDate,
  bounds: EditWorkDateBounds,
  stored: CalendarDate | null,
): boolean {
  if (date.month === 1 && date.day === 1) return false;
  if (date.day < 1 || date.day > daysInMonth(date.year, date.month)) return false;
  if (sameDate(date, stored)) return true;
  return dateInBounds(date, bounds);
}

export function yearOnlySelectable(
  year: number,
  bounds: EditWorkDateBounds,
  stored: CalendarDate | null,
): boolean {
  const sentinel = { year, month: 1, day: 1 };
  if (sameDate(stored, sentinel)) return true;
  return dateInBounds(sentinel, bounds);
}

export function monthSelectable(
  year: number,
  month: number,
  bounds: EditWorkDateBounds,
  stored: CalendarDate | null,
): boolean {
  if (stored && stored.year === year && stored.month === month && !(stored.month === 1 && stored.day === 1)) {
    return true;
  }
  const last = daysInMonth(year, month);
  for (let day = 1; day <= last; day += 1) {
    if (daySelectable({ year, month, day }, bounds, null)) return true;
  }
  return false;
}

export function yearsForEdit(bounds: EditWorkDateBounds, committedYear: number | null): number[] {
  const years: number[] = [];
  for (let year = bounds.min.year; year <= bounds.max.year; year += 1) years.push(year);
  if (
    committedYear != null &&
    committedYear >= 1900 &&
    committedYear <= 2100 &&
    years.indexOf(committedYear) === -1
  ) {
    years.push(committedYear);
  }
  years.sort((a, b) => a - b);
  return years;
}

export function anchorDay(year: number, month: number, anchor: MonthDayAnchor): number {
  if (anchor === "end") return daysInMonth(year, month);
  return month === 1 ? 2 : 1;
}

export function chooseDay(
  year: number,
  month: number,
  preferred: number | null,
  anchor: MonthDayAnchor,
  bounds: EditWorkDateBounds,
  stored: CalendarDate | null,
): number | null {
  const picked =
    preferred != null && daySelectable({ year, month, day: preferred }, bounds, stored)
      ? preferred
      : anchorDay(year, month, anchor);
  if (daySelectable({ year, month, day: picked }, bounds, stored)) return picked;
  const last = daysInMonth(year, month);
  for (let day = 1; day <= last; day += 1) {
    if (daySelectable({ year, month, day }, bounds, stored)) return day;
  }
  return null;
}

export function storeEditedWorkDate(opts: {
  year: string;
  month: string;
  day: string;
  anchor: string | null | undefined;
  bounds: EditWorkDateBounds;
  stored: CalendarDate | null;
}): { ok: true; date: CalendarDate } | { ok: false; error: "year" | "day" } {
  const year = parseInt(opts.year, 10);
  if (!opts.year.trim() || Number.isNaN(year) || year < 1900 || year > 2100) {
    return { ok: false, error: "year" };
  }
  if (!opts.month.trim()) {
    const date = { year, month: 1, day: 1 };
    if (yearOnlySelectable(year, opts.bounds, opts.stored)) return { ok: true, date };
    return { ok: false, error: "day" };
  }
  const month = parseInt(opts.month, 10);
  if (Number.isNaN(month) || month < 1 || month > 12) return { ok: false, error: "day" };
  const parsedDay = opts.day.trim() ? parseInt(opts.day, 10) : null;
  const anchor = monthDayAnchor(opts.anchor);
  if (parsedDay != null && !Number.isNaN(parsedDay) && parsedDay >= 1 && parsedDay <= daysInMonth(year, month)) {
    const date = { year, month, day: parsedDay };
    if (!daySelectable(date, opts.bounds, opts.stored)) return { ok: false, error: "day" };
    return { ok: true, date };
  }
  const day = chooseDay(year, month, null, anchor, opts.bounds, opts.stored);
  if (day == null) return { ok: false, error: "day" };
  return { ok: true, date: { year, month, day } };
}

/**
 * Millis for Relate `dateVal`. That call stores the start of the user's local
 * day that contains the instant. UTC midnight on 1 January is still 31 December
 * in the US, so a year-only January 1 would save as the previous New Year's Eve.
 * Noon UTC is the same calendar day from Hawaii through the East Coast.
 */
export function workDateSaveMillis(date: CalendarDate): number {
  return Date.UTC(date.year, date.month - 1, date.day, 12, 0, 0);
}
