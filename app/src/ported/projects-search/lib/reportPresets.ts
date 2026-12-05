import { DEFAULT_VISIBLE_COLUMN_KEYS, type ToggleableColumnKey } from "../components/ColumnVisibilityMenu";
import type { ProjectTabId } from "../types";
import {
  CALENDAR_BUDGET_YEAR,
  currentBudgetYearRange,
  currentCalendarYear,
  nextBudgetYearRange,
  todayIso,
  type BudgetYearSettings,
} from "./projectDate";
import {
  BUDGETED_CAPEX_TYPE,
  defaultForecastSettings,
  FIVE_YEAR_PRESET_ID,
  fiveYearSpanChip,
  FORECAST_COLUMNS,
  FORECAST_SORT_YEAR,
  forecastYears,
  withForecastWindow,
} from "./fiveYearForecast";
import { fiscalYearChip } from "./reportSummary";
import { EMPTY_PROJECT_FILTERS, type ProjectFilters } from "./projectFilters";
import type { SavedReportSnapshot } from "./savedReports";

export type PresetGroupId = "capex" | "rm" | "misc";

export const PRESET_GROUPS: Array<{ id: PresetGroupId; label: string }> = [
  { id: "capex", label: "CapEx" },
  { id: "rm", label: "R&M" },
  { id: "misc", label: "Other" },
];

export type PresetKind = "year" | "approval" | "forecast" | "aging" | "invoice";

/** Filled in when a preset is opened. Saved copies store the resulting dates and drop this. */
export type PresetDatePolicy = "budgetYear" | "nextBudgetYear" | "nextFiveBudgetYears";

export interface ReportPreset {
  id: string;
  group: PresetGroupId;
  kind: PresetKind;
  name: string;
  /** Label inside its group on the overview, where the group already names the source. */
  shortName: string;
  description: string;
  /** Present only on presets. A saved report keeps the concrete dates from open time. */
  datePolicy?: PresetDatePolicy;
  /** Replaces the date chip on the overview card. */
  chip?: string;
  snapshot: SavedReportSnapshot;
}

export interface PresetContext {
  year?: number;
  budgetYear?: BudgetYearSettings;
  today?: string;
}

export const PRESET_ID_PREFIX = "preset-";

const AGING_COLUMNS: ToggleableColumnKey[] = [
  "ticketNumber",
  "propertyName",
  "source",
  "description",
  "internalNoteCount",
  "status",
  "assignedContractor",
  "createdDate",
  "pendingWith",
  "estimate",
];

function snapshot(
  tab: ProjectTabId,
  filters: Partial<ProjectFilters>,
  columns: ToggleableColumnKey[] = DEFAULT_VISIBLE_COLUMN_KEYS,
): SavedReportSnapshot {
  return {
    tab,
    filters: {
      ...EMPTY_PROJECT_FILTERS,
      unitLabels: {},
      peopleLabels: {},
      ...filters,
    },
    columns: [...columns],
    sortKey: "ticketNumber",
    sortDir: 1,
  };
}

function presetContext(input?: number | PresetContext): {
  year: number;
  budgetYear: BudgetYearSettings;
  today: string;
} {
  if (typeof input === "number") {
    return {
      year: input,
      budgetYear: CALENDAR_BUDGET_YEAR,
      today: `${input}-06-15`,
    };
  }
  const year = input?.year ?? currentCalendarYear();
  return {
    year,
    budgetYear: input?.budgetYear ?? CALENDAR_BUDGET_YEAR,
    today: input?.today ?? (input?.year != null ? `${input.year}-06-15` : todayIso()),
  };
}

function withBudgetYear(preset: ReportPreset, budgetYear: BudgetYearSettings, today: string): ReportPreset {
  if (preset.datePolicy === "nextFiveBudgetYears") {
    return {
      ...preset,
      chip: fiveYearSpanChip(forecastYears(preset.snapshot.forecast ?? defaultForecastSettings(), today, budgetYear)),
      snapshot: withForecastWindow(preset.snapshot, today, budgetYear),
    };
  }
  if (preset.datePolicy !== "budgetYear" && preset.datePolicy !== "nextBudgetYear") return preset;
  const range =
    preset.datePolicy === "nextBudgetYear"
      ? nextBudgetYearRange(today, budgetYear)
      : currentBudgetYearRange(today, budgetYear);
  const label = fiscalYearChip(range.from, range.to);
  const forecastName = `CapEx Forecast ${label}`;
  return {
    ...preset,
    name: preset.datePolicy === "nextBudgetYear" ? forecastName : preset.name,
    shortName: preset.datePolicy === "nextBudgetYear" ? forecastName : preset.shortName,
    snapshot: {
      ...preset.snapshot,
      filters: {
        ...preset.snapshot.filters,
        expectedDateFrom: range.from,
        expectedDateTo: range.to,
      },
    },
  };
}

/** Built at call time so year-relative presets roll over. Budget-year presets resolve from org settings. */
export function buildReportPresets(yearOrContext: number | PresetContext = currentCalendarYear()): ReportPreset[] {
  const { budgetYear, today } = presetContext(yearOrContext);
  const presets: ReportPreset[] = [
    {
      id: "preset-capex-all",
      group: "capex",
      kind: "year",
      name: "Current CapEx Projects",
      shortName: "Current CapEx Projects",
      description: "CapEx projects expected in the current budget year.",
      datePolicy: "budgetYear",
      snapshot: snapshot("capex", {}),
    },
    {
      id: "preset-capex-forecast",
      group: "capex",
      kind: "forecast",
      name: "CapEx Forecast",
      shortName: "CapEx Forecast",
      description: "CapEx projects expected in the next budget year.",
      datePolicy: "nextBudgetYear",
      snapshot: snapshot("capex", {}),
    },
    {
      id: FIVE_YEAR_PRESET_ID,
      group: "capex",
      kind: "forecast",
      name: "Forecast CapEx Report",
      shortName: "Forecast CapEx Report",
      description: "Budgeted CapEx projects by property, with each project's dollars placed in the year they are planned to be spent.",
      datePolicy: "nextFiveBudgetYears",
      snapshot: {
        ...snapshot("capex", { types: [BUDGETED_CAPEX_TYPE] }, FORECAST_COLUMNS),
        sortKey: FORECAST_SORT_YEAR,
        forecast: defaultForecastSettings(),
      },
    },
    {
      id: "preset-capex-pending-approval",
      group: "capex",
      kind: "approval",
      name: "CapEx Projects Pending Approval",
      shortName: "Pending Approval",
      description: "Submitted and waiting on approval.",
      snapshot: snapshot("capex", { pendingApproval: true }),
    },
    {
      id: "preset-rm-all",
      group: "rm",
      kind: "year",
      name: "Current R&M Projects",
      shortName: "Current R&M Projects",
      description: "R&M projects expected in the current budget year.",
      datePolicy: "budgetYear",
      snapshot: snapshot("rm", {}),
    },
    {
      id: "preset-rm-aging-10",
      group: "rm",
      kind: "aging",
      name: "R&M Projects Aging Report (>10 Days)",
      shortName: "Aging > 10 Days",
      description: "Open projects created more than 10 days ago.",
      snapshot: snapshot("rm", { openOlderThanDays: 10 }, AGING_COLUMNS),
    },
    {
      id: "preset-rm-aging-30",
      group: "rm",
      kind: "aging",
      name: "R&M Projects Aging Report (>30 Days)",
      shortName: "Aging > 30 Days",
      description: "Open projects created more than 30 days ago.",
      snapshot: snapshot("rm", { openOlderThanDays: 30 }, AGING_COLUMNS),
    },
    {
      id: "preset-rm-pending-approval",
      group: "rm",
      kind: "approval",
      name: "R&M Projects Pending Approval",
      shortName: "Pending Approval",
      description: "Submitted and waiting on approval.",
      snapshot: snapshot("rm", { pendingApproval: true }),
    },
    {
      id: "preset-current-contracted",
      group: "misc",
      kind: "invoice",
      name: "Current Contracted Projects",
      shortName: "Current Contracted Projects",
      description:
        "CapEx and R&M projects with an invoice submitted or approved and not yet paid, expected in the current budget year.",
      datePolicy: "budgetYear",
      snapshot: snapshot("all", { invoiceState: "pending" }),
    },
    {
      id: "preset-contractor-aging-30",
      group: "misc",
      kind: "aging",
      name: "Contractor Projects Aging Report (>30 Days)",
      shortName: "Aging > 30 Days",
      description: "Open projects with an assigned contractor, created more than 30 days ago.",
      snapshot: snapshot("all", { contractorAssigned: true, openOlderThanDays: 30 }, AGING_COLUMNS),
    },
  ];
  return presets
    .map((preset) => withBudgetYear(preset, budgetYear, today));
}

export function findReportPreset(id: string, yearOrContext?: number | PresetContext): ReportPreset | null {
  if (!id.startsWith(PRESET_ID_PREFIX)) return null;
  return buildReportPresets(yearOrContext).find((preset) => preset.id === id) ?? null;
}
