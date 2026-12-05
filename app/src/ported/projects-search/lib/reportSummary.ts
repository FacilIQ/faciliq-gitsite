import type { ProjectTabId } from "../types";
import { formatDateRangeLabel } from "./projectDate";
import { buildProjectFilterChips } from "./projectFilters";
import type { SavedReportSnapshot } from "./savedReports";

export const REPORT_SOURCE_LABELS: Record<ProjectTabId, string> = {
  all: "All sources",
  capex: "CapEx",
  rm: "R&M",
};

export function dateRangeSummary(from: string, to: string): string {
  if (!from && !to) return "All years";
  const year = from.match(/^(\d{4})-01-01$/)?.[1];
  if (year && to === `${year}-12-31`) return year;
  return formatDateRangeLabel(from, to);
}

/** Short label for a dynamic budget year, such as FY26 or FY26-27. */
export function fiscalYearChip(from: string, to: string): string {
  const start = Number(from.slice(0, 4));
  const end = Number(to.slice(0, 4));
  if (!start || !end) return dateRangeSummary(from, to);
  const startShort = String(start).slice(-2);
  if (start === end) return `FY${startShort}`;
  return `FY${startShort}-${String(end).slice(-2)}`;
}

export interface ReportSummary {
  source: ProjectTabId;
  sourceLabel: string;
  chips: string[];
  hiddenChipCount: number;
  columnCount: number;
}

export function summarizeReport(snapshot: SavedReportSnapshot, maxChips = 3): ReportSummary {
  const chips = [
    dateRangeSummary(snapshot.filters.expectedDateFrom, snapshot.filters.expectedDateTo),
    ...buildProjectFilterChips(snapshot.filters).map((chip) => chip.label),
  ];
  return {
    source: snapshot.tab,
    sourceLabel: REPORT_SOURCE_LABELS[snapshot.tab],
    chips: chips.slice(0, maxChips),
    hiddenChipCount: Math.max(0, chips.length - maxChips),
    columnCount: snapshot.columns.length,
  };
}
