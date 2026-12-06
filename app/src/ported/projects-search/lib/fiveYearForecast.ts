import {
  CALENDAR_BUDGET_YEAR,
  currentBudgetYearRange,
  dateInRange,
  formatDateRangeLabel,
  nextBudgetYearRange,
  type BudgetYearSettings,
} from "./projectDate";
import { EMPTY_PROJECT_FILTERS, readExcluded, type ProjectFilters } from "./projectFilters";
import { fiscalYearChip } from "./reportSummary";
import type { ToggleableColumnKey } from "../components/ColumnVisibilityMenu";
import type { ProjectView } from "./projectView";
import type { ForecastSettings, SavedReportSnapshot } from "./savedReports";
import { samePicklist } from "./staticFilterOptions";

export const FIVE_YEAR_PRESET_ID = "preset-capex-five-year";
export const BUDGETED_CAPEX_TYPE = "Budgeted Capex";
export const FIVE_YEAR_COUNT = 5;
export const FORECAST_YEAR_OPTIONS = [1, 2, 3, 4, 5];
/** Guards a mistyped year: each budget year is a table column and a chart bar. */
export const MAX_CUSTOM_BUDGET_YEARS = 25;
/** `sortKey` values on a forecast snapshot. */
export const FORECAST_SORT_YEAR = "forecastYear";
export const FORECAST_SORT_TICKET = "ticketNumber";
/** Always shown. Supervisor, Type, Priority and Status are optional. */
export const FORECAST_COLUMNS: ToggleableColumnKey[] = ["ticketNumber", "asset", "description"];

export interface ForecastYear {
  from: string;
  to: string;
  label: string;
}

/** Calendar years read 2027. A budget year that crosses January reads FY27-28. */
export function yearColumnLabel(from: string, to: string): string {
  const start = Number(from.slice(0, 4));
  const end = Number(to.slice(0, 4));
  if (!start || !end) return from || to;
  if (start === end) return String(start);
  return fiscalYearChip(from, to);
}

/** The next `count` budget years after the one that contains `today`. */
export function upcomingBudgetYears(
  today: string,
  settings: BudgetYearSettings = CALENDAR_BUDGET_YEAR,
  count = FIVE_YEAR_COUNT,
): ForecastYear[] {
  const years: ForecastYear[] = [];
  let cursor = today;
  for (let index = 0; index < count; index += 1) {
    const range = nextBudgetYearRange(cursor, settings);
    years.push({ from: range.from, to: range.to, label: yearColumnLabel(range.from, range.to) });
    cursor = range.from;
  }
  return years;
}

export function fiveYearSpanChip(years: ForecastYear[]): string {
  const first = years[0];
  const last = years[years.length - 1];
  if (!first || !last) return "";
  if (first.label === last.label) return first.label;
  return `${first.label}–${last.label}`;
}

export interface ForecastPropertyPage {
  name: string;
  viewUrl: string;
}

/** Fields the report reads from a project row. */
export interface ForecastSourceRow {
  source?: string;
  type?: string;
  propertyId?: string;
  propertyName?: string;
  propertyNumber?: string;
  ownershipEntity?: string;
  supervisor?: string;
  ticketNumber?: string;
  expectedDate?: string;
  capexAmount?: number | null;
}

export interface ForecastProject<T extends ForecastSourceRow = ForecastSourceRow> {
  row: T;
  yearIndex: number;
  amount: number;
}

export interface ForecastProperty<T extends ForecastSourceRow = ForecastSourceRow> {
  key: string;
  propertyId: string;
  propertyName: string;
  propertyNumber: string;
  ownership: string;
  supervisors: string[];
  viewUrl: string;
  amounts: number[];
  total: number;
  projects: ForecastProject<T>[];
}

export interface ForecastReport<T extends ForecastSourceRow = ForecastSourceRow> {
  years: ForecastYear[];
  properties: ForecastProperty<T>[];
  totals: number[];
  /** Running total through each year. */
  cumulative: number[];
  grandTotal: number;
  projectCount: number;
  /** Properties with at least one project in the report. */
  propertyCount: number;
  firstYear: { label: string; amount: number; sharePercent: number } | null;
  peakYear: { label: string; amount: number } | null;
}

function propertyKey(name: string, id: string): string {
  return (name.trim() || id.trim()).toLocaleLowerCase();
}

/** Platform record ids are digits, three underscores, digits. A bare name is not one. */
export function propertySummaryUrl(propertyId: string): string {
  const id = propertyId.trim();
  if (!id.includes("___")) return "";
  return `/shared/relate/recordsummary.jsp?_event=view&_id=${encodeURIComponent(id)}`;
}

function ensureProperty<T extends ForecastSourceRow>(
  byProperty: Map<string, ForecastProperty<T>>,
  name: string,
  id: string,
  yearCount: number,
  viewUrl = "",
): ForecastProperty<T> | null {
  const propertyName = name.trim();
  const propertyId = id.trim();
  const key = propertyKey(propertyName, propertyId);
  if (!key) return null;
  const summaryUrl = viewUrl.trim() || propertySummaryUrl(propertyId);
  const existing = byProperty.get(key);
  if (existing) {
    if (!existing.propertyId.includes("___") && propertyId) existing.propertyId = propertyId;
    if (!existing.viewUrl && summaryUrl) existing.viewUrl = summaryUrl;
    if (!existing.viewUrl) existing.viewUrl = propertySummaryUrl(existing.propertyId);
    return existing;
  }
  const property: ForecastProperty<T> = {
    key,
    propertyId: propertyId || propertyName,
    propertyName: propertyName || propertyId,
    propertyNumber: "",
    ownership: "",
    supervisors: [],
    viewUrl: summaryUrl,
    amounts: Array.from({ length: yearCount }, () => 0),
    total: 0,
    projects: [],
  };
  byProperty.set(key, property);
  return property;
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Capex $ for Budgeted Capex projects, in the budget year of the Expected date. Each project's
 * whole amount sits in one year; phased projects are not split. Named properties stay at $0.
 */
export function buildForecastReport<T extends ForecastSourceRow>(
  rows: readonly T[],
  years: ForecastYear[],
  options: {
    sort?: string | null;
    propertyNames?: readonly string[];
    propertyPages?: readonly ForecastPropertyPage[];
  } = {},
): ForecastReport<T> {
  const byProperty = new Map<string, ForecastProperty<T>>();
  const pageByName = new Map(
    (options.propertyPages ?? []).map((page) => [page.name.trim().toLocaleLowerCase(), page.viewUrl.trim()]),
  );
  for (const name of options.propertyNames ?? []) {
    ensureProperty(byProperty, name, "", years.length, pageByName.get(name.trim().toLocaleLowerCase()) ?? "");
  }
  for (const row of rows) {
    if (row.source && row.source !== "capex") continue;
    if (!samePicklist(row.type ?? "", BUDGETED_CAPEX_TYPE)) continue;
    const amount = row.capexAmount;
    if (amount == null || !Number.isFinite(amount)) continue;
    const yearIndex = years.findIndex((year) => dateInRange(row.expectedDate ?? "", year.from, year.to));
    if (yearIndex < 0) continue;
    const propertyName = row.propertyName ?? "";
    const property = ensureProperty(
      byProperty,
      propertyName,
      row.propertyId ?? "",
      years.length,
      pageByName.get(propertyName.trim().toLocaleLowerCase()) ?? "",
    );
    if (!property) continue;
    property.amounts[yearIndex] += amount;
    property.total += amount;
    property.projects.push({ row, yearIndex, amount });
    if (!property.propertyNumber) property.propertyNumber = row.propertyNumber?.trim() ?? "";
    if (!property.ownership) property.ownership = row.ownershipEntity?.trim() ?? "";
    const supervisor = row.supervisor?.trim();
    if (supervisor && !property.supervisors.includes(supervisor)) property.supervisors.push(supervisor);
  }

  const byTicket = (left: ForecastProject<T>, right: ForecastProject<T>) =>
    compareText(left.row.ticketNumber ?? "", right.row.ticketNumber ?? "");
  const compareProjects =
    options.sort === FORECAST_SORT_TICKET
      ? byTicket
      : (left: ForecastProject<T>, right: ForecastProject<T>) =>
          left.yearIndex - right.yearIndex || byTicket(left, right);
  const properties = [...byProperty.values()]
    .map((property) => {
      property.projects.sort(compareProjects);
      return property;
    })
    .sort((left, right) => compareText(left.propertyName, right.propertyName));
  const totals = years.map((_, index) => properties.reduce((sum, property) => sum + property.amounts[index], 0));
  let running = 0;
  const cumulative = totals.map((total) => (running += total));
  const grandTotal = running;
  const projectCount = properties.reduce((sum, property) => sum + property.projects.length, 0);
  const peakIndex = totals.reduce((best, total, index) => (total > totals[best] ? index : best), 0);
  return {
    years,
    properties,
    totals,
    cumulative,
    grandTotal,
    projectCount,
    propertyCount: properties.filter((property) => property.projects.length > 0).length,
    firstYear: years[0]
      ? {
          label: years[0].label,
          amount: totals[0],
          sharePercent: grandTotal > 0 ? Math.round((totals[0] / grandTotal) * 100) : 0,
        }
      : null,
    peakYear: projectCount > 0 && years[peakIndex] && totals[peakIndex] > 0 ? { label: years[peakIndex].label, amount: totals[peakIndex] } : null,
  };
}

export interface WaterfallStep {
  label: string;
  amount: number;
  /** Percent of the chart height above the bar. */
  topPercent: number;
  heightPercent: number;
  isTotal: boolean;
}

/** The least of the chart height a year with dollars gets, so a small year still shows as a step. */
const MIN_STEP_PERCENT = 6;

/**
 * One bar per year, each starting where the last one ended, then the total as a full bar.
 * Each year with dollars gets a fixed share plus a share of the rest by its dollars: a larger year
 * is always taller, but the bars are not to scale. The labels carry the exact amounts.
 */
export function waterfallSteps(report: Pick<ForecastReport, "years" | "totals" | "grandTotal">): WaterfallStep[] {
  const { years, totals, grandTotal } = report;
  const scale = totals.reduce((sum, total) => sum + Math.max(0, total), 0);
  const percent = (value: number) => (scale > 0 ? (Math.max(0, value) / scale) * 100 : 0);
  const spendingYears = totals.filter((total) => total > 0).length;
  const stepFloor = spendingYears > 0 ? Math.min(MIN_STEP_PERCENT, 100 / spendingYears) : 0;
  const stepHeight = (total: number) =>
    total > 0 ? stepFloor + (total / scale) * (100 - stepFloor * spendingYears) : 0;
  let top = 0;
  const steps = years.map((year, index) => {
    const step = {
      label: year.label,
      amount: totals[index],
      topPercent: top,
      heightPercent: stepHeight(totals[index]),
      isTotal: false,
    };
    top += step.heightPercent;
    return step;
  });
  return [...steps, { label: "Total", amount: grandTotal, topPercent: 0, heightPercent: percent(grandTotal), isTotal: true }];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function defaultForecastSettings(): ForecastSettings {
  return { years: FIVE_YEAR_COUNT, from: "", to: "", cumulative: true, hideEmpty: true, yearBasis: "calendar" };
}

/** Why a custom range cannot be shown. Null for a usable range and for a year-count forecast. */
export function forecastRangeProblem(settings: ForecastSettings): string | null {
  if (settings.years != null) return null;
  if (!ISO_DATE.test(settings.from) || !ISO_DATE.test(settings.to)) return "Choose a start and end date.";
  if (settings.from > settings.to) return "The start date must be on or before the end date.";
  const span = Number(settings.to.slice(0, 4)) - Number(settings.from.slice(0, 4));
  if (span >= MAX_CUSTOM_BUDGET_YEARS) return `Choose a range of ${MAX_CUSTOM_BUDGET_YEARS} years or fewer.`;
  return null;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "Fiscal (Oct–Sep)", from the org's budget year. A year that starts mid-month shows its days.
 * Null when the org's budget year is the calendar year, because the choice would change nothing.
 */
export function fiscalBasisLabel(budgetYear: BudgetYearSettings): string | null {
  const { from, to } = currentBudgetYearRange("2001-06-15", budgetYear);
  if (from.slice(5) === "01-01") return null;
  const month = (iso: string) => MONTH_NAMES[Number(iso.slice(5, 7)) - 1];
  const day = (iso: string) => String(Number(iso.slice(8, 10)));
  const span = from.endsWith("-01")
    ? `${month(from)}–${month(to)}`
    : `${month(from)} ${day(from)}–${month(to)} ${day(to)}`;
  return `Fiscal (${span})`;
}

/** The year columns: the next N years, or every year a custom range touches, on the chosen basis. */
export function forecastYears(
  settings: ForecastSettings,
  today: string,
  budgetYear: BudgetYearSettings = CALENDAR_BUDGET_YEAR,
): ForecastYear[] {
  const basis = settings.yearBasis === "fiscal" ? budgetYear : CALENDAR_BUDGET_YEAR;
  if (settings.years != null) return upcomingBudgetYears(today, basis, settings.years);
  if (forecastRangeProblem(settings)) return [];
  const years: ForecastYear[] = [];
  let range = currentBudgetYearRange(settings.from, basis);
  while (range.from <= settings.to) {
    years.push({ from: range.from, to: range.to, label: yearColumnLabel(range.from, range.to) });
    range = nextBudgetYearRange(range.from, basis);
  }
  return years;
}

/** The dates a forecast counts. A custom range can end mid budget year. */
export function forecastDateRange(settings: ForecastSettings, years: ForecastYear[]): { from: string; to: string } {
  if (settings.years == null) return { from: settings.from, to: settings.to };
  return { from: years[0]?.from ?? "", to: years[years.length - 1]?.to ?? "" };
}

/** Only Budgeted Capex counts, so the Type filter can neither widen nor exclude it. */
export function lockForecastFilters(filters: ProjectFilters): ProjectFilters {
  const excluded = { ...readExcluded(filters.excluded) };
  delete excluded.types;
  return { ...filters, types: [BUDGETED_CAPEX_TYPE], excluded };
}

/**
 * A forecast's dates follow its window. A saved 5 Year report moves forward with today, and the
 * dates stay on the snapshot so anything reading it as a plain report sees the same projects.
 */
export function withForecastWindow(
  snapshot: SavedReportSnapshot,
  today: string,
  budgetYear: BudgetYearSettings = CALENDAR_BUDGET_YEAR,
): SavedReportSnapshot {
  const forecast = snapshot.forecast ?? defaultForecastSettings();
  const range = forecastDateRange(forecast, forecastYears(forecast, today, budgetYear));
  return {
    ...snapshot,
    tab: "capex",
    forecast,
    filters: { ...lockForecastFilters(snapshot.filters), expectedDateFrom: range.from, expectedDateTo: range.to },
  };
}

/** "5 Year (2027 – 2031)" or "Custom (Jan 1, 2027 – Mar 31, 2028)". */
export function forecastWindowLabel(settings: ForecastSettings, years: ForecastYear[]): string {
  if (settings.years == null) return `Custom (${formatDateRangeLabel(settings.from, settings.to)})`;
  return `${settings.years} Year (${fiveYearSpanChip(years)})`;
}

/** CapEx projects in the five-year window, limited to Budgeted Capex. */
export function fiveYearProjectView(years: ForecastYear[]): ProjectView {
  const first = years[0];
  const last = years[years.length - 1];
  return {
    source: "capex",
    sortKey: "propertyName",
    sortDir: 1,
    search: "",
    searchKeys: [],
    filters: {
      ...EMPTY_PROJECT_FILTERS,
      types: [BUDGETED_CAPEX_TYPE],
      expectedDateFrom: first?.from ?? "",
      expectedDateTo: last?.to ?? "",
    },
  };
}

export function forecastMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}
