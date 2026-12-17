// Copied from faciliq-relate-apps apps/merge-reports/vanilla/capex-work-date/static/workDatePolicy.ts
// (the classic Work date widget's rules). Do not edit by hand: change the classic file and copy again.
/** Calendar parts only — never `Date` / UTC constructors. */

export type CalendarDate = { month: number; day: number; year: number };

export type WorkDateSnapshot = {
  relate: string;
  native: string;
  typed: string;
  year: string;
  month: string;
  showHint: boolean;
};

/**
 * Where a chosen month is stored. `start` is the 1st (January uses the 2nd so
 * it does not look year-only). `end` is the last day of that month.
 * Omitted means `start`, so an org that has not opted in keeps the 1st.
 */
export type MonthDayAnchor = "start" | "end";

export type WorkDateContext = {
  projectType: string;
  budgetedMinIso: string;
  /**
   * Calendar year that non-Budgeted work is limited to. Omitted in contexts that
   * only care about the Budgeted minimum.
   */
  currentYear?: number;
  /** Property Settings choice. Omitted or unknown stays on the 1st. */
  monthDayAnchor?: MonthDayAnchor | string | null;
  /**
   * One-org setting (the server sends it). Revenue Add may be dated in a future year as well as the
   * working year. Omitted keeps every other org on the working year.
   */
  revenueFutureYears?: boolean;
};

export type WorkDateEvent =
  | { type: "load" }
  | { type: "projectTypeChange"; projectType: string }
  | { type: "userPick"; iso: string }
  | { type: "userParts"; year: string; month: string }
  | { type: "userType"; raw: string }
  | { type: "userTypeCommit"; raw: string };

export const BUDGETED_CAPEX = "Budgeted Capex";

export const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function isBudgetedCapex(projectType: string | null | undefined): boolean {
  return (projectType || "").trim() === BUDGETED_CAPEX;
}

const PROJECT_TYPE_LABELS: Record<string, string> = {
  futureCapexProject: "Budgeted Capex",
  offBudgetRequest: "Off Budget Request",
  lenderReq: "Lender Requirement",
  revenueAdd: "Revenue Add",
  insurance: "Insurance",
  solar: "Solar",
  pca: "PCA",
};

/** Label from a Relate option text or export value (`offBudgetRequest`, `solar`). */
export function projectTypeLabel(projectType: string | null | undefined): string {
  const raw = (projectType || "").trim();
  if (PROJECT_TYPE_LABELS[raw]) return PROJECT_TYPE_LABELS[raw];
  if (/^PCA\b/i.test(raw)) return "PCA";
  return raw;
}

/**
 * Revenue Add (`revenueAdd`) is planned ahead, so it may also take a future year.
 * Some orgs label the same option Value Add.
 */
export function isRevenueAdd(projectType: string | null | undefined): boolean {
  return /^(revenue|value) add\b/i.test(projectTypeLabel(projectType));
}

export function budgetedCapexHint(): string {
  return "* Budgeted Capex projects can only be scheduled for a future budget year.";
}

/** "* Solar projects can only be scheduled for this working year." */
export function workingYearHint(
  projectType: string | null | undefined,
  revenueFutureYears = false,
): string {
  const label = projectTypeLabel(projectType);
  if (!label) return "";
  if (revenueFutureYears && isRevenueAdd(label)) {
    return `* ${label} projects can be scheduled for this working year or a future year.`;
  }
  return `* ${label} projects can only be scheduled for this working year.`;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] || 0;
}

function normalize(month: number, day: number, year: number): CalendarDate | null {
  if (year < 100) year += 2000;
  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { month, day, year };
}

/**
 * Accept Relate `M/D/YYYY`, native `YYYY-MM-DD`, and typed forms
 * (`09 11 2026`, `09-11-2026`, `9.11.26`).
 */
export function parseDateInput(raw: string | null | undefined): CalendarDate | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    return normalize(Number(iso[2]), Number(iso[3]), Number(iso[1]));
  }

  const parts = trimmed.split(/[/\s.\-]+/).filter(Boolean);
  if (parts.length !== 3) return null;
  const month = parseInt(parts[0], 10);
  const day = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);
  if (Number.isNaN(month) || Number.isNaN(day) || Number.isNaN(year)) return null;
  return normalize(month, day, year);
}

/** Year, or month+year. Day is ignored — UI never collects it. */
export function parseYearMonth(
  raw: string | null | undefined,
): { year: number; month: number | null } | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  if (/^\d{4}$/.test(trimmed)) return { year: Number(trimmed), month: null };
  if (/^\d{2}$/.test(trimmed)) return { year: Number(trimmed) + 2000, month: null };

  const monthYear = trimmed.match(/^(\d{1,2})[/\s.\-]+(\d{2,4})$/);
  if (monthYear) {
    const month = Number(monthYear[1]);
    let year = Number(monthYear[2]);
    if (year < 100) year += 2000;
    if (month < 1 || month > 12 || year < 1900 || year > 2100) return null;
    return { year, month };
  }

  const full = parseDateInput(trimmed);
  if (!full) return null;
  // 1/1 is how year-only is stored — do not treat it as January.
  const yearOnly = full.month === 1 && full.day === 1;
  return { year: full.year, month: yearOnly ? null : full.month };
}

/**
 * Year-only is stored as 1/1 so load can leave the month blank.
 * `start` stores the 1st, except explicit January which stores the 2nd — 1/1
 * would look year-only after save. `end` stores the last day of the month;
 * January 31 does not collide with year-only 1/1.
 */
export const YEAR_ONLY_DAY = 1;
export const EXPLICIT_JANUARY_DAY = 2;

/** Missing or unknown values stay on the 1st so existing orgs do not move. */
export function monthDayAnchor(raw: string | null | undefined): MonthDayAnchor {
  const value = String(raw ?? "").trim().toLowerCase();
  return value === "end" || value === "last" ? "end" : "start";
}

export function storeFromParts(
  year: string,
  month: string,
  anchor: MonthDayAnchor | string | null = "start",
): CalendarDate | null {
  const y = parseInt(year, 10);
  if (!year.trim() || Number.isNaN(y) || y < 1900 || y > 2100) return null;
  if (!month.trim()) return { month: 1, day: YEAR_ONLY_DAY, year: y };
  const m = parseInt(month, 10);
  if (Number.isNaN(m) || m < 1 || m > 12) return null;
  if (monthDayAnchor(anchor) === "end") return { month: m, day: daysInMonth(y, m), year: y };
  return { month: m, day: m === 1 ? EXPLICIT_JANUARY_DAY : 1, year: y };
}

export function partsFromDate(parts: CalendarDate): { year: string; month: string } {
  const yearOnly = parts.month === 1 && parts.day === 1;
  return { year: String(parts.year), month: yearOnly ? "" : String(parts.month) };
}

export function displayFromParts(year: string, month: string): string {
  if (!year) return "";
  return month ? `${month}/${year}` : year;
}

export function toIso(parts: CalendarDate): string {
  const mm = String(parts.month).padStart(2, "0");
  const dd = String(parts.day).padStart(2, "0");
  return `${parts.year}-${mm}-${dd}`;
}

export function toRelate(parts: CalendarDate): string {
  return `${parts.month}/${parts.day}/${parts.year}`;
}

export function relateToNative(value: string | null | undefined): string {
  const parsed = parseDateInput(value);
  return parsed ? toIso(parsed) : "";
}

export function nativeToRelate(value: string | null | undefined): string {
  const parsed = parseDateInput(value);
  return parsed ? toRelate(parsed) : "";
}

export function nextCalendarJan1Iso(currentYear: number): string {
  return `${currentYear + 1}-01-01`;
}

/**
 * The old Budgeted default: `setUTCFullYear(next, 0, 1)` then `toLocaleDateString()`.
 * In US timezones that is Dec 31 of the current year — the 2026→2025 flip.
 */
export function utcFullYearTrapToLocale(
  now: Date,
  locale = "en-US",
  timeZone = "America/Denver",
): string {
  const shifted = new Date(new Date(now).setUTCFullYear(now.getFullYear() + 1, 0, 1));
  return shifted.toLocaleDateString(locale, { timeZone });
}

/**
 * Start of the budget year after the one today falls in. Calendar orgs get next
 * Jan 1. Custom-year orgs get their Month/Day: this year when it is still ahead,
 * otherwise next year — the current budget year is already under way.
 */
export function budgetedMinFromSettings(opts: {
  todayIso: string;
  isCustomYear: boolean;
  yearStartMonthDay?: string;
}): string {
  const year = Number(opts.todayIso.slice(0, 4));
  if (!opts.isCustomYear) return nextCalendarJan1Iso(year);

  const parts = String(opts.yearStartMonthDay || "01/01").split("/");
  const month = parseInt(parts[0], 10) || 1;
  const day = parseInt(parts[1], 10) || 1;
  const mmdd = `-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const anchor = `${year}${mmdd}`;
  return anchor > opts.todayIso ? anchor : `${year + 1}${mmdd}`;
}

export const YEARS_AHEAD = 10;

export type WorkDateLimits = {
  /** Values offered by the year select, in display order. */
  years: number[];
  /** Only one year is selectable — the select is fixed. */
  locked: boolean;
  /** Earliest selectable year. */
  minYear: number;
  /** In `minYear`, months before this cannot be stored (budget year start). */
  minMonth: number;
  /** Latest selectable year in the working / offered window. */
  maxYear: number;
  /** In `maxYear`, months after this belong to the next budget year. */
  maxMonth: number;
};

function dayBefore(date: CalendarDate): CalendarDate {
  if (date.day > 1) return { ...date, day: date.day - 1 };
  if (date.month > 1) {
    const month = date.month - 1;
    return { year: date.year, month, day: daysInMonth(date.year, month) };
  }
  return { year: date.year - 1, month: 12, day: 31 };
}

/**
 * Months whose stored day still belongs to the current working year.
 * Calendar Jan 1 → all of this calendar year. Mini Mall Oct 1 → last October
 * through this September.
 *
 * A mid-month budget start depends on the anchor. The 1st of that month is
 * still in the previous year, so `start` begins the next month. The last day
 * is already in the new year, so `end` includes the start month and stops
 * before the month the next year begins.
 */
export function workingYearLimits(
  budgetedMinIso: string,
  currentYear: number,
  anchor: MonthDayAnchor | string | null = "start",
): WorkDateLimits {
  const nextStart = parseDateInput(budgetedMinIso);
  if (!nextStart) {
    return {
      years: [currentYear],
      locked: true,
      minYear: currentYear,
      minMonth: 1,
      maxYear: currentYear,
      maxMonth: 12,
    };
  }
  const monthEnd = monthDayAnchor(anchor) === "end";
  let minYear = nextStart.year - 1;
  let minMonth = nextStart.month;
  let maxYear: number;
  let maxMonth: number;
  if (monthEnd) {
    maxYear = nextStart.year;
    maxMonth = nextStart.month - 1;
    if (maxMonth < 1) {
      maxYear -= 1;
      maxMonth = 12;
    }
  } else {
    if (nextStart.day > 1) minMonth += 1;
    if (minMonth > 12) {
      minYear += 1;
      minMonth = 1;
    }
    const end = dayBefore(nextStart);
    maxYear = end.year;
    maxMonth = end.month;
  }
  const years: number[] = [];
  for (let year = minYear; year <= maxYear; year += 1) years.push(year);
  return {
    years: years.length ? years : [maxYear],
    locked: years.length <= 1,
    minYear,
    minMonth,
    maxYear,
    maxMonth,
  };
}

/**
 * Budgeted Capex can only be dated in a future budget year, so the year select
 * starts at the next one. With revenueFutureYears, Revenue Add starts at the current
 * working year and runs into the future years too. Everything else is the
 * current working year —
 * on a calendar org that is this calendar year; on a custom-year org the months
 * after the next budget start belong to next year. A committed year outside
 * the allowed set is kept as an option so historical projects still load.
 */
export function workDateLimits(opts: {
  projectType: string;
  budgetedMinIso: string;
  currentYear: number;
  committedYear?: string | number | null;
  yearsAhead?: number;
  monthDayAnchor?: MonthDayAnchor | string | null;
  revenueFutureYears?: boolean;
}): WorkDateLimits {
  const committed = parseInt(String(opts.committedYear ?? ""), 10);
  const hasCommitted = !Number.isNaN(committed) && committed >= 1900 && committed <= 2100;

  let years: number[];
  let minYear: number;
  let minMonth = 1;
  let maxYear: number;
  let maxMonth = 12;

  if (isBudgetedCapex(opts.projectType)) {
    const min = parseDateInput(opts.budgetedMinIso);
    const monthEnd = monthDayAnchor(opts.monthDayAnchor) === "end";
    minYear = min ? min.year : opts.currentYear + 1;
    minMonth = min ? min.month : 1;
    // The 1st of a month that starts mid-budget is still before the year, so
    // that month cannot be stored. The last day is already inside the year.
    if (!monthEnd && min && min.day > 1) {
      minMonth = min.month + 1;
      if (minMonth > 12) {
        minYear += 1;
        minMonth = 1;
      }
    }
    const span = opts.yearsAhead ?? YEARS_AHEAD;
    years = Array.from({ length: span + 1 }, (_, i) => minYear + i);
    maxYear = years[years.length - 1];
    maxMonth = 12;
  } else {
    const working = workingYearLimits(opts.budgetedMinIso, opts.currentYear, opts.monthDayAnchor);
    years = working.years;
    minYear = working.minYear;
    minMonth = working.minMonth;
    maxYear = working.maxYear;
    maxMonth = working.maxMonth;
    if (opts.revenueFutureYears && isRevenueAdd(opts.projectType)) {
      maxYear = working.maxYear + (opts.yearsAhead ?? YEARS_AHEAD);
      maxMonth = 12;
      years = [];
      for (let year = minYear; year <= maxYear; year += 1) years.push(year);
    }
  }

  if (hasCommitted && years.indexOf(committed) === -1) {
    years = [...years, committed].sort((a, b) => a - b);
  }

  return { years, locked: years.length === 1, minYear, minMonth, maxYear, maxMonth };
}

/** The page's month list. Uses the same anchor the save uses. */
export function limitsForContext(
  ctx: WorkDateContext,
  committedYear?: string | number | null,
): WorkDateLimits {
  return workDateLimits({
    projectType: ctx.projectType,
    budgetedMinIso: ctx.budgetedMinIso,
    currentYear: ctx.currentYear ?? new Date().getFullYear(),
    committedYear,
    monthDayAnchor: ctx.monthDayAnchor,
    revenueFutureYears: ctx.revenueFutureYears,
  });
}

/** Blank month stores 1/1, so it is a January pick as far as the minimum goes. */
export function monthBlocked(
  limits: WorkDateLimits,
  year: string,
  month: number | null,
): boolean {
  const y = parseInt(year, 10);
  if (Number.isNaN(y)) return false;
  // Historical extra years stay fully open; only the working / first-budget window
  // disables months.
  if (y < limits.minYear || y > limits.maxYear) return false;
  const effectiveMonth = month ?? 1;
  if (y === limits.minYear && effectiveMonth < limits.minMonth) return true;
  if (y === limits.maxYear && month !== null && month > limits.maxMonth) return true;
  if (y === limits.maxYear && month === null && 1 > limits.maxMonth) return true;
  return false;
}

/** Snap a blocked month to the nearest allowed month in that year. */
export function coerceMonth(limits: WorkDateLimits, year: string, month: string): string {
  if (!monthBlocked(limits, year, month.trim() ? parseInt(month, 10) : null)) return month;
  const y = parseInt(year, 10);
  if (y === limits.maxYear && month.trim() && parseInt(month, 10) > limits.maxMonth) {
    return String(limits.maxMonth);
  }
  return String(limits.minMonth);
}

/** Do not set HTML `min` — it blocks typing and hides committed past dates. */
export function htmlMinAttribute(_budgetedMinIso: string): string {
  return "";
}

export function emptySnapshot(showHint: boolean): WorkDateSnapshot {
  return { relate: "", native: "", typed: "", year: "", month: "", showHint };
}

export function snapshotFromCommitted(
  relate: string,
  native: string,
  projectType: string,
  budgetedMinIso: string,
): WorkDateSnapshot {
  const parsed = parseDateInput(relate) || parseDateInput(native);
  if (!parsed) return emptySnapshot(hintVisible(projectType, "", budgetedMinIso));
  const iso = toIso(parsed);
  const parts = partsFromDate(parsed);
  return {
    relate: toRelate(parsed),
    native: iso,
    typed: displayFromParts(parts.year, parts.month),
    year: parts.year,
    month: parts.month,
    showHint: hintVisible(projectType, iso, budgetedMinIso),
  };
}

export function hintVisible(
  projectType: string,
  iso: string,
  _budgetedMinIso: string,
): boolean {
  if (!isBudgetedCapex(projectType)) return false;
  // A stored this-year/past date on an already-Budgeted project is grandfathered.
  // Hint only when there is no date (new project, or type-change cleared it).
  return !iso;
}

function commitStored(
  stored: CalendarDate,
  current: WorkDateSnapshot,
  projectType: string,
  min: string,
  typed = "",
): WorkDateSnapshot {
  const iso = toIso(stored);
  if (isBudgetedCapex(projectType) && min && iso < min) {
    return { ...snapshotFromCommitted(current.relate, current.native, projectType, min), showHint: true };
  }
  const parts = partsFromDate(stored);
  return {
    relate: toRelate(stored),
    native: iso,
    typed: typed || displayFromParts(parts.year, parts.month),
    year: parts.year,
    month: parts.month,
    showHint: hintVisible(projectType, iso, min),
  };
}

/** Keep the dropdowns the user just chose even when we cannot write a Relate date yet. */
function snapshotFromUserParts(
  year: string,
  month: string,
  current: WorkDateSnapshot,
  projectType: string,
  min: string,
  anchor: MonthDayAnchor,
): WorkDateSnapshot {
  if (!year.trim()) {
    return {
      relate: "",
      native: "",
      typed: "",
      year: "",
      month,
      showHint: hintVisible(projectType, "", min),
    };
  }

  const stored = storeFromParts(year, month, anchor);
  if (!stored) {
    return {
      relate: current.relate,
      native: current.native,
      typed: displayFromParts(year, month),
      year,
      month,
      showHint: true,
    };
  }

  const iso = toIso(stored);
  if (isBudgetedCapex(projectType) && min && iso < min) {
    return {
      relate: current.relate,
      native: current.native,
      typed: displayFromParts(year, month),
      year,
      month,
      showHint: true,
    };
  }

  const committed = commitStored(stored, current, projectType, min);
  const shownMonth = month.trim();
  return {
    ...committed,
    month: shownMonth,
    typed: displayFromParts(committed.year, shownMonth),
  };
}

export function applyWorkDateEvent(
  current: WorkDateSnapshot,
  ctx: WorkDateContext,
  event: WorkDateEvent,
): WorkDateSnapshot {
  const projectType = event.type === "projectTypeChange" ? event.projectType : ctx.projectType;
  const min = ctx.budgetedMinIso;
  const anchor = monthDayAnchor(ctx.monthDayAnchor);

  if (event.type === "load" || event.type === "projectTypeChange") {
    const seeded = snapshotFromCommitted(current.relate, current.native, projectType, min);
    if (isBudgetedCapex(projectType)) {
      // Switching onto Budgeted with this-year/past date must not stay saveable —
      // that is how Off Budget → Budgeted leaked a current-year date past the hint.
      // Opening an already-Budgeted project still keeps the stored date.
      if (
        event.type === "projectTypeChange" &&
        seeded.native &&
        min &&
        seeded.native < min
      ) {
        return { relate: "", native: "", typed: "", year: "", month: seeded.month, showHint: true };
      }
      return seeded;
    }
    if (!ctx.currentYear) return seeded;
    // Non-Budgeted work is dated in the current working year (Revenue Add may
    // also use a future year). Opening an existing project never rewrites its
    // year. Type-change and empty load land inside that window (and snap a
    // too-late month down).
    const limits = workDateLimits({
      projectType,
      budgetedMinIso: min,
      currentYear: ctx.currentYear,
      committedYear: seeded.year,
      monthDayAnchor: anchor,
      revenueFutureYears: ctx.revenueFutureYears,
    });
    if (event.type === "load" && seeded.year) return seeded;
    const y = parseInt(seeded.year, 10);
    const inWindow = !Number.isNaN(y) && y >= limits.minYear && y <= limits.maxYear;
    const year = inWindow
      ? seeded.year
      : limits.years.indexOf(ctx.currentYear) !== -1
        ? String(ctx.currentYear)
        : String(limits.maxYear);
    const month = coerceMonth(limits, year, seeded.month);
    return snapshotFromUserParts(year, month, seeded, projectType, min, anchor);
  }

  if (event.type === "userParts") {
    if (!isBudgetedCapex(projectType) && ctx.currentYear) {
      const limits = workDateLimits({
        projectType,
        budgetedMinIso: min,
        currentYear: ctx.currentYear,
        monthDayAnchor: anchor,
        revenueFutureYears: ctx.revenueFutureYears,
      });
      const y = parseInt(event.year, 10);
      if (!Number.isNaN(y) && y >= limits.minYear && y <= limits.maxYear) {
        return snapshotFromUserParts(
          event.year,
          coerceMonth(limits, event.year, event.month),
          current,
          projectType,
          min,
          anchor,
        );
      }
    }
    return snapshotFromUserParts(event.year, event.month, current, projectType, min, anchor);
  }

  if (event.type === "userPick") {
    if (!event.iso) return emptySnapshot(hintVisible(projectType, "", min));
    const ym = parseYearMonth(event.iso);
    if (!ym) return snapshotFromCommitted(current.relate, current.native, projectType, min);
    const stored = storeFromParts(String(ym.year), ym.month ? String(ym.month) : "", anchor);
    if (!stored) return snapshotFromCommitted(current.relate, current.native, projectType, min);
    return commitStored(stored, current, projectType, min);
  }

  if (event.type === "userType") {
    const raw = event.raw;
    if (!String(raw).trim()) return emptySnapshot(hintVisible(projectType, "", min));
    const ym = parseYearMonth(raw);
    if (!ym) {
      return { ...current, typed: raw, showHint: hintVisible(projectType, current.native, min) };
    }
    const next = snapshotFromUserParts(
      String(ym.year),
      ym.month ? String(ym.month) : "",
      current,
      projectType,
      min,
      anchor,
    );
    return { ...next, typed: raw };
  }

  const raw = event.raw;
  if (!String(raw).trim()) return emptySnapshot(hintVisible(projectType, "", min));
  const ym = parseYearMonth(raw);
  if (!ym) return snapshotFromCommitted(current.relate, current.native, projectType, min);
  return snapshotFromUserParts(
    String(ym.year),
    ym.month ? String(ym.month) : "",
    current,
    projectType,
    min,
    anchor,
  );
}
