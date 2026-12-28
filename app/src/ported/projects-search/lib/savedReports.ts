import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  isToggleableColumnKey,
  type ToggleableColumnKey,
} from "../components/ColumnVisibilityMenu";
import {
  defaultExpectedDateFilters,
  readExcluded,
  readInvoiceState,
  textFilterValue,
  type ProjectFilters,
} from "./projectFilters";
import { readExpectedDate } from "./projectDate";
import type { ProjectTabId } from "../types";

export type ReportSource = "private" | "org" | "default";

export type ForecastYearBasis = "calendar" | "fiscal";

/** Present on a Forecast CapEx report. */
export type ForecastSettings = {
  /** 1 to 5 upcoming budget years, or null for the custom range. */
  years: number | null;
  /** Custom range only. A year count is resolved from today each time the report opens. */
  from: string;
  to: string;
  cumulative: boolean;
  hideEmpty: boolean;
  /** Which years the columns follow. "fiscal" is the org's budget year. */
  yearBasis: ForecastYearBasis;
};

export type SavedReportSnapshot = {
  tab: ProjectTabId;
  filters: ProjectFilters;
  columns: ToggleableColumnKey[];
  sortKey: string | null;
  sortDir: number;
  forecast?: ForecastSettings;
};

function readForecastSettings(raw: unknown): ForecastSettings | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const record = raw as Record<string, unknown>;
  // null means a custom range; a corrupt year count falls back to the default 5.
  const years =
    record.years == null
      ? null
      : Number.isInteger(record.years) && (record.years as number) >= 1 && (record.years as number) <= 5
        ? (record.years as number)
        : 5;
  return {
    years,
    from: typeof record.from === "string" ? record.from : "",
    to: typeof record.to === "string" ? record.to : "",
    cumulative: record.cumulative !== false,
    hideEmpty: record.hideEmpty !== false,
    yearBasis: record.yearBasis === "fiscal" ? "fiscal" : "calendar",
  };
}

export type SavedReport = {
  id: string;
  name: string;
  snapshot: SavedReportSnapshot;
  source: ReportSource;
  canEdit: boolean;
  ownerId?: string;
};

export const SAVED_REPORTS_STORAGE_KEY = "projects-search-saved-reports";
const LEGACY_STORAGE_KEY = "prototype-projects-saved-reports-wipe-me";
const SEED_IDS = new Set(["seed-capex-progress", "seed-rm-high"]);
export const SAVED_REPORTS_CAP = 25;

const TABS: ProjectTabId[] = ["all", "capex", "rm"];

function emptyFilters(): ProjectFilters {
  return {
    statuses: [],
    types: [],
    properties: [],
    supervisors: [],
    priorities: [],
    assets: [],
    unitIds: [],
    peopleIds: [],
    ownershipEntities: [],
    propertyTypes: [],
    previousOwnerships: [],
    subStatuses: [],
    unitLabels: {},
    peopleLabels: {},
    expectedDateFrom: "",
    expectedDateTo: "",
    assignedContractor: "",
    description: "",
    pendingWith: "",
    ticketNumber: "",
  };
}

export function emptySnapshot(): SavedReportSnapshot {
  return {
    tab: "all",
    filters: { ...emptyFilters(), ...defaultExpectedDateFilters() },
    columns: [...DEFAULT_VISIBLE_COLUMN_KEYS],
    sortKey: "ticketNumber",
    sortDir: 1,
  };
}

export function cloneSnapshot(snapshot: SavedReportSnapshot): SavedReportSnapshot {
  return {
    tab: snapshot.tab,
    filters: {
      statuses: [...snapshot.filters.statuses],
      types: [...snapshot.filters.types],
      properties: [...snapshot.filters.properties],
      supervisors: [...snapshot.filters.supervisors],
      priorities: [...snapshot.filters.priorities],
      assets: [...(snapshot.filters.assets ?? [])],
      unitIds: [...(snapshot.filters.unitIds ?? [])],
      peopleIds: [...(snapshot.filters.peopleIds ?? [])],
      ownershipEntities: [...(snapshot.filters.ownershipEntities ?? [])],
      propertyTypes: [...(snapshot.filters.propertyTypes ?? [])],
      previousOwnerships: [...(snapshot.filters.previousOwnerships ?? [])],
      subStatuses: [...(snapshot.filters.subStatuses ?? [])],
      unitLabels: { ...(snapshot.filters.unitLabels ?? {}) },
      peopleLabels: { ...(snapshot.filters.peopleLabels ?? {}) },
      expectedDateFrom: snapshot.filters.expectedDateFrom ?? "",
      expectedDateTo: snapshot.filters.expectedDateTo ?? "",
      assignedContractor: textFilterValue(snapshot.filters.assignedContractor),
      description: textFilterValue(snapshot.filters.description),
      pendingWith: textFilterValue(snapshot.filters.pendingWith),
      ticketNumber: textFilterValue(snapshot.filters.ticketNumber),
      pendingApproval: snapshot.filters.pendingApproval === true,
      openOlderThanDays: snapshot.filters.openOlderThanDays ?? null,
      contractorAssigned: snapshot.filters.contractorAssigned === true,
      invoiceState: readInvoiceState(snapshot.filters.invoiceState),
      excluded: readExcluded(snapshot.filters.excluded),
    },
    columns: [...snapshot.columns],
    sortKey: snapshot.sortKey,
    sortDir: snapshot.sortDir,
    ...(snapshot.forecast ? { forecast: { ...snapshot.forecast } } : {}),
  };
}

export function fingerprint(snapshot: SavedReportSnapshot): string {
  return JSON.stringify({
    tab: snapshot.tab,
    filters: {
      pendingApproval: snapshot.filters.pendingApproval === true,
      openOlderThanDays: snapshot.filters.openOlderThanDays ?? null,
      contractorAssigned: snapshot.filters.contractorAssigned === true,
      invoiceState: readInvoiceState(snapshot.filters.invoiceState),
      statuses: [...snapshot.filters.statuses].sort(),
      types: [...snapshot.filters.types].sort(),
      properties: [...snapshot.filters.properties].sort(),
      supervisors: [...snapshot.filters.supervisors].sort(),
      priorities: [...snapshot.filters.priorities].sort(),
      assets: [...(snapshot.filters.assets ?? [])].sort(),
      unitIds: [...(snapshot.filters.unitIds ?? [])].sort(),
      peopleIds: [...(snapshot.filters.peopleIds ?? [])].sort(),
      ownershipEntities: [...(snapshot.filters.ownershipEntities ?? [])].sort(),
      propertyTypes: [...(snapshot.filters.propertyTypes ?? [])].sort(),
      previousOwnerships: [...(snapshot.filters.previousOwnerships ?? [])].sort(),
      subStatuses: [...(snapshot.filters.subStatuses ?? [])].sort(),
      expectedDateFrom: snapshot.filters.expectedDateFrom ?? "",
      expectedDateTo: snapshot.filters.expectedDateTo ?? "",
      assignedContractor: textFilterValue(snapshot.filters.assignedContractor),
      description: textFilterValue(snapshot.filters.description),
      pendingWith: textFilterValue(snapshot.filters.pendingWith),
      ticketNumber: textFilterValue(snapshot.filters.ticketNumber),
      excluded: Object.fromEntries(
        Object.entries(readExcluded(snapshot.filters.excluded))
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, values]) => [key, [...values].sort()]),
      ),
    },
    columns: [...snapshot.columns].sort(),
    sortKey: snapshot.sortKey,
    sortDir: snapshot.sortDir,
    forecast: snapshot.forecast,
  });
}

export function snapshotsEqual(left: SavedReportSnapshot, right: SavedReportSnapshot): boolean {
  return fingerprint(left) === fingerprint(right);
}

export function isReportDirty(open: SavedReport | null, current: SavedReportSnapshot): boolean {
  if (!open) return false;
  return !snapshotsEqual(open.snapshot, current);
}

export function newReportId(): string {
  return `prv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isTab(value: unknown): value is ProjectTabId {
  return typeof value === "string" && (TABS as string[]).includes(value);
}


function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function asStringMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const next: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "string" && item.trim()) next[key] = item.trim();
  }
  return next;
}

function resolveSource(record: Record<string, unknown>): ReportSource {
  if (record.source === "org" || record.source === "default" || record.source === "private") {
    return record.source;
  }
  if (typeof record.id === "string") {
    if (record.id.startsWith("org-")) return "org";
    if (record.id.startsWith("def-")) return "default";
  }
  // Existing private reports with no source field still parse as private.
  return "private";
}

export function parseSavedReport(raw: unknown): SavedReport | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id.trim()) return null;
  if (typeof record.name !== "string" || !record.name.trim()) return null;
  const snapshotRaw = record.snapshot;
  if (!snapshotRaw || typeof snapshotRaw !== "object") return null;
  const snapshot = snapshotRaw as Record<string, unknown>;
  const tab = isTab(snapshot.tab) ? snapshot.tab : "all";
  const filtersRaw = snapshot.filters;
  const filtersObj =
    filtersRaw && typeof filtersRaw === "object" ? (filtersRaw as Record<string, unknown>) : {};
  const columns = Array.isArray(snapshot.columns)
    ? snapshot.columns.filter(isToggleableColumnKey)
    : [...DEFAULT_VISIBLE_COLUMN_KEYS];
  if (columns.length === 0) return null;
  const sortDir = snapshot.sortDir === -1 ? -1 : 1;
  const source = resolveSource(record);
  const canEdit =
    typeof record.canEdit === "boolean"
      ? record.canEdit
      : source === "private";
  const ownerId = typeof record.ownerId === "string" && record.ownerId.trim() ? record.ownerId : undefined;
  return {
    id: record.id,
    name: record.name.trim(),
    source,
    canEdit,
    ownerId,
    snapshot: {
      tab,
      filters: {
        statuses: asStringList(filtersObj.statuses),
        types: asStringList(filtersObj.types),
        properties: asStringList(filtersObj.properties),
        supervisors: asStringList(filtersObj.supervisors),
        priorities: asStringList(filtersObj.priorities),
        assets: asStringList(filtersObj.assets),
        unitIds: asStringList(filtersObj.unitIds),
        peopleIds: asStringList(filtersObj.peopleIds),
        ownershipEntities: asStringList(filtersObj.ownershipEntities),
        propertyTypes: asStringList(filtersObj.propertyTypes),
        previousOwnerships: asStringList(filtersObj.previousOwnerships),
        subStatuses: asStringList(filtersObj.subStatuses),
        unitLabels: asStringMap(filtersObj.unitLabels),
        peopleLabels: asStringMap(filtersObj.peopleLabels),
        expectedDateFrom: readExpectedDate(filtersObj.expectedDateFrom),
        expectedDateTo: readExpectedDate(filtersObj.expectedDateTo),
        assignedContractor: textFilterValue(filtersObj.assignedContractor),
        description: textFilterValue(filtersObj.description),
        pendingWith: textFilterValue(filtersObj.pendingWith),
        ticketNumber: textFilterValue(filtersObj.ticketNumber),
        pendingApproval: filtersObj.pendingApproval === true,
        openOlderThanDays:
          typeof filtersObj.openOlderThanDays === "number" && filtersObj.openOlderThanDays > 0
            ? filtersObj.openOlderThanDays
            : null,
        contractorAssigned: filtersObj.contractorAssigned === true,
        invoiceState: readInvoiceState(filtersObj.invoiceState),
        excluded: readExcluded(filtersObj.excluded),
      },
      columns,
      sortKey: typeof snapshot.sortKey === "string" ? snapshot.sortKey : null,
      sortDir,
      ...(snapshot.forecast ? { forecast: readForecastSettings(snapshot.forecast) } : {}),
    },
  };
}

export function parseSavedReports(raw: unknown): SavedReport[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseSavedReport).filter((report): report is SavedReport => report !== null);
}

export function isPrivateReport(report: SavedReport): boolean {
  return report.source === "private";
}

/** Org-wide reports are replaced by static presets for now; owners can still make theirs private. */
export const PUBLIC_SHARING_ENABLED = false;

/** Share is offered only for a private report the viewer can edit. */
export function canOfferShare(
  report: SavedReport | null | undefined,
  sharingEnabled = PUBLIC_SHARING_ENABLED,
): boolean {
  if (!sharingEnabled) return false;
  return report != null && report.source === "private" && report.canEdit === true;
}

/** Toggles public ↔ private for reports the viewer owns. */
export function canOfferVisibilityToggle(
  report: SavedReport | null | undefined,
  sharingEnabled = PUBLIC_SHARING_ENABLED,
): boolean {
  if (report == null || !report.canEdit) return false;
  if (report.source === "org") return true;
  return sharingEnabled && report.source === "private";
}

/** Overview lists: the viewer's reports (private + public ones they own) and other people's public reports. */
export function groupReportsForOverview(reports: SavedReport[]): {
  mine: SavedReport[];
  shared: SavedReport[];
} {
  const mine: SavedReport[] = [];
  const shared: SavedReport[] = [];
  for (const report of reports) {
    if (report.source === "private" || (report.source === "org" && report.canEdit)) {
      mine.push(report);
    } else if (report.source === "org") {
      shared.push(report);
    }
  }
  return { mine, shared };
}

export function isSharedOrDefaultReport(report: SavedReport): boolean {
  return report.source === "org" || report.source === "default";
}

export function privateReportsOnly(reports: SavedReport[]): SavedReport[] {
  return reports.filter(isPrivateReport);
}

export function sharedAndDefaultReports(reports: SavedReport[]): SavedReport[] {
  return reports.filter(isSharedOrDefaultReport);
}

function readStorage(key: string): SavedReport[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    return parseSavedReports(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Browser-only cache used for local preview and one-time migration. */
export function loadLocalReports(): SavedReport[] {
  const current = readStorage(SAVED_REPORTS_STORAGE_KEY);
  if (current.length > 0) return current;

  const legacy = readStorage(LEGACY_STORAGE_KEY).filter((report) => !SEED_IDS.has(report.id));
  if (legacy.length > 0) {
    writeLocalReports(legacy);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return legacy;
  }
  return [];
}

export function writeLocalReports(reports: SavedReport[]): void {
  localStorage.setItem(SAVED_REPORTS_STORAGE_KEY, JSON.stringify(reports));
}

export function clearLocalReports(): void {
  localStorage.removeItem(SAVED_REPORTS_STORAGE_KEY);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
}

export function mergeRemoteAndLocalReports(
  remote: SavedReport[],
  local: SavedReport[],
): { reports: SavedReport[]; shouldUploadLocal: boolean } {
  const remotePrivate = remote.filter(isPrivateReport);
  const remoteShared = remote.filter(isSharedOrDefaultReport);
  if (remotePrivate.length > 0) {
    return { reports: remote, shouldUploadLocal: false };
  }
  const localPrivate = local.filter(isPrivateReport);
  if (localPrivate.length > 0) {
    return {
      reports: [...localPrivate, ...remoteShared],
      shouldUploadLocal: true,
    };
  }
  return { reports: remote, shouldUploadLocal: false };
}

/** After saveReports (private-only response), keep org/default rows from the previous list. */
export function mergePrivateSaveIntoList(
  previous: SavedReport[],
  savedPrivate: SavedReport[],
): SavedReport[] {
  const taggedPrivate = savedPrivate.map((report) => ({
    ...report,
    source: "private" as const,
    canEdit: true,
  }));
  return [...taggedPrivate, ...sharedAndDefaultReports(previous)];
}

export function addSavedReport(
  reports: SavedReport[],
  name: string,
  snapshot: SavedReportSnapshot,
  cap = SAVED_REPORTS_CAP,
): { reports: SavedReport[]; added: SavedReport | null } {
  const trimmed = name.trim();
  const privateCount = privateReportsOnly(reports).length;
  if (!trimmed || privateCount >= cap) return { reports, added: null };
  const added: SavedReport = {
    id: newReportId(),
    name: trimmed,
    snapshot: cloneSnapshot(snapshot),
    source: "private",
    canEdit: true,
  };
  return { reports: [...reports, added], added };
}

export function updateSavedReportSnapshot(
  reports: SavedReport[],
  id: string,
  snapshot: SavedReportSnapshot,
): SavedReport[] {
  return reports.map((report) =>
    report.id === id ? { ...report, snapshot: cloneSnapshot(snapshot) } : report,
  );
}

export function renameSavedReport(reports: SavedReport[], id: string, name: string): SavedReport[] {
  const trimmed = name.trim();
  if (!trimmed) return reports;
  return reports.map((report) => (report.id === id ? { ...report, name: trimmed } : report));
}

export function deleteSavedReport(reports: SavedReport[], id: string): SavedReport[] {
  return reports.filter((report) => report.id !== id);
}
