const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Convert a project date (MM/DD/YYYY or ISO) to yyyy-mm-dd for range compares. */
export function toIsoDate(value: string | null | undefined): string | null {
  const raw = value?.trim() ?? "";
  if (!raw) return null;

  const us = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  }

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  return null;
}

export function formatShortDate(iso: string): string {
  const [year, month, day] = iso.split("-").map((part) => Number(part));
  if (!year || !month || !day || month < 1 || month > 12) return iso;
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function formatDateRangeLabel(from: string, to: string): string {
  if (from && to) return `${formatShortDate(from)} – ${formatShortDate(to)}`;
  if (from) return `From ${formatShortDate(from)}`;
  if (to) return `Through ${formatShortDate(to)}`;
  return "Expected date";
}

export function calendarYearRange(year: number): { from: string; to: string } {
  return {
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  };
}

export function currentCalendarYear(): number {
  return new Date().getFullYear();
}

/** Local calendar date as yyyy-mm-dd. Budget-year math stays on calendar parts, not UTC. */
export function todayIso(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Org budget year. `custom: false` is January 1 through December 31. */
export interface BudgetYearSettings {
  custom: boolean;
  /** Month/day the custom budget year starts, such as "08/01". */
  startMonthDay: string;
}

export const CALENDAR_BUDGET_YEAR: BudgetYearSettings = {
  custom: false,
  startMonthDay: "01/01",
};

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] || 0;
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseMonthDay(value: string): { month: number; day: number } {
  const [monthRaw, dayRaw] = value.split("/");
  const month = parseInt(monthRaw ?? "", 10);
  const day = parseInt(dayRaw ?? "", 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return { month: 1, day: 1 };
  return { month, day: Math.min(day, daysInMonth(2000, month)) };
}

function dayBeforeIso(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  if (day > 1) return isoDate(year, month, day - 1);
  if (month > 1) return isoDate(year, month - 1, daysInMonth(year, month - 1));
  return isoDate(year - 1, 12, 31);
}

function shiftYear(iso: string, delta: number): string {
  const year = Number(iso.slice(0, 4)) + delta;
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return isoDate(year, month, Math.min(day, daysInMonth(year, month)));
}

function dayAfterIso(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  if (day < daysInMonth(year, month)) return isoDate(year, month, day + 1);
  if (month < 12) return isoDate(year, month + 1, 1);
  return isoDate(year + 1, 1, 1);
}

/**
 * The budget year that contains `todayIso`.
 * Calendar orgs are Jan 1–Dec 31. A custom start of Aug 1 on Sep 29 is
 * Aug 1 this year through Jul 31 next year; before that start, it is last year's.
 */
export function currentBudgetYearRange(
  today: string,
  settings: BudgetYearSettings = CALENDAR_BUDGET_YEAR,
): { from: string; to: string } {
  const year = Number(today.slice(0, 4));
  if (!settings.custom || !Number.isFinite(year)) return calendarYearRange(year || currentCalendarYear());

  const { month, day } = parseMonthDay(settings.startMonthDay || "01/01");
  const anchor = isoDate(year, month, day);
  const nextStart = anchor > today ? anchor : isoDate(year + 1, month, day);
  return { from: shiftYear(nextStart, -1), to: dayBeforeIso(nextStart) };
}

/** The budget year after the one that contains `today`. */
export function nextBudgetYearRange(
  today: string,
  settings: BudgetYearSettings = CALENDAR_BUDGET_YEAR,
): { from: string; to: string } {
  const current = currentBudgetYearRange(today, settings);
  const from = dayAfterIso(current.to);
  return { from, to: dayBeforeIso(shiftYear(from, 1)) };
}

/** Default toolbar filter: Jan 1 – Dec 31 of the current calendar year. */
export function defaultExpectedDateRange(): { from: string; to: string } {
  return calendarYearRange(currentCalendarYear());
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day written yyyy-mm-dd. `2026-02-30` and `20023-01-01` are not. */
export function isIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** A stored or linked expected date, or "" when it is not a real day the server would accept. */
export function readExpectedDate(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  return isIsoCalendarDate(text) ? text : "";
}

/** A date input reports years such as 0002 and 0202 while someone types 2025. */
const EARLIEST_RANGE_YEAR = 1900;

/** "" or a finished date: what the range picker may send. */
export function isSettledRangeDate(value: string): boolean {
  if (value === "") return true;
  return isIsoCalendarDate(value) && Number(value.slice(0, 4)) >= EARLIEST_RANGE_YEAR;
}

/** The draft range once both ends are finished and it differs from the applied one; otherwise null. */
export function settledDateRange(
  draft: { from: string; to: string },
  applied: { from: string; to: string },
): { from: string; to: string } | null {
  if (!isSettledRangeDate(draft.from) || !isSettledRangeDate(draft.to)) return null;
  if (draft.from === applied.from && draft.to === applied.to) return null;
  return { from: draft.from, to: draft.to };
}

export function dateInRange(value: string, from: string, to: string): boolean {
  const iso = toIsoDate(value);
  if (!iso) return false;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}
