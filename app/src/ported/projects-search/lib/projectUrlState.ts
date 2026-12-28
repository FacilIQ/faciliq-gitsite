import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  isToggleableColumnKey,
  orderedColumnKeys,
  type ToggleableColumnKey,
} from "../components/ColumnVisibilityMenu";
import {
  defaultExpectedDateFilters,
  EMPTY_PROJECT_FILTERS,
  excludedValues,
  hasExcludedFilters,
  LIST_FILTER_KEYS,
  readExcluded,
  readInvoiceState,
  TEXT_FILTER_FIELDS,
  textFilterValue,
  type ListFilterKey,
  type ProjectFilters,
} from "./projectFilters";
import { readExpectedDate } from "./projectDate";

const URL_KEYS = {
  status: "status",
  type: "type",
  property: "property",
  supervisor: "supervisor",
  priority: "priority",
  asset: "asset",
  unit: "unit",
  person: "person",
  ownership: "ownership",
  propertyType: "propertyType",
  previousOwnership: "previousOwnership",
  subStatus: "subStatus",
  from: "from",
  to: "to",
  cols: "cols",
  pending: "pending",
  age: "age",
  contractor: "contractor",
  invoices: "invoices",
  assigned: "assigned",
  description: "description",
  pendingWith: "pendingWith",
  ticket: "ticket",
} as const;

const TEXT_FILTER_URL_KEYS = {
  assignedContractor: URL_KEYS.assigned,
  description: URL_KEYS.description,
  pendingWith: URL_KEYS.pendingWith,
  ticketNumber: URL_KEYS.ticket,
} as const;

/** One param per excluded value, named after the include param with a `not-` prefix. */
const EXCLUDED_URL_KEYS: Record<ListFilterKey, string> = {
  statuses: `not-${URL_KEYS.status}`,
  types: `not-${URL_KEYS.type}`,
  properties: `not-${URL_KEYS.property}`,
  supervisors: `not-${URL_KEYS.supervisor}`,
  priorities: `not-${URL_KEYS.priority}`,
  assets: `not-${URL_KEYS.asset}`,
  unitIds: `not-${URL_KEYS.unit}`,
  peopleIds: `not-${URL_KEYS.person}`,
  ownershipEntities: `not-${URL_KEYS.ownership}`,
  propertyTypes: `not-${URL_KEYS.propertyType}`,
  previousOwnerships: `not-${URL_KEYS.previousOwnership}`,
  subStatuses: `not-${URL_KEYS.subStatus}`,
};

export const REPORT_STATE_URL_KEYS: readonly string[] = [
  ...Object.values(URL_KEYS),
  ...Object.values(EXCLUDED_URL_KEYS),
];

export function hasReportStateInUrl(search = window.location.search): boolean {
  const params = new URLSearchParams(search);
  return REPORT_STATE_URL_KEYS.some((key) => params.has(key));
}

function readPositiveInt(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key)?.trim() ?? "";
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return value > 0 ? value : null;
}

function readStringList(params: URLSearchParams, key: string): string[] {
  // One query param per value. Names like "Admin, Test" contain commas, so don't split them.
  return params
    .getAll(key)
    .map((value) => value.trim())
    .filter(Boolean);
}

function readIsoDate(params: URLSearchParams, key: string): string {
  return readExpectedDate(params.get(key));
}


function defaultVisibleColumnSet(): Set<ToggleableColumnKey> {
  return new Set(DEFAULT_VISIBLE_COLUMN_KEYS);
}

function columnSetsEqual(
  left: Set<ToggleableColumnKey>,
  right: Set<ToggleableColumnKey>,
): boolean {
  if (left.size !== right.size) return false;
  for (const key of left) {
    if (!right.has(key)) return false;
  }
  return true;
}

export function readFiltersFromUrl(
  search = window.location.search,
  options: { defaultDates?: boolean } = {},
): ProjectFilters {
  const params = new URLSearchParams(search);
  const expectedDateFrom = readIsoDate(params, URL_KEYS.from);
  const expectedDateTo = readIsoDate(params, URL_KEYS.to);
  const filters: ProjectFilters = {
    statuses: readStringList(params, URL_KEYS.status),
    types: readStringList(params, URL_KEYS.type),
    properties: readStringList(params, URL_KEYS.property),
    supervisors: readStringList(params, URL_KEYS.supervisor),
    priorities: readStringList(params, URL_KEYS.priority),
    assets: readStringList(params, URL_KEYS.asset),
    unitIds: readStringList(params, URL_KEYS.unit),
    peopleIds: readStringList(params, URL_KEYS.person),
    ownershipEntities: readStringList(params, URL_KEYS.ownership),
    propertyTypes: readStringList(params, URL_KEYS.propertyType),
    previousOwnerships: readStringList(params, URL_KEYS.previousOwnership),
    subStatuses: readStringList(params, URL_KEYS.subStatus),
    unitLabels: {},
    peopleLabels: {},
    expectedDateFrom,
    expectedDateTo,
    assignedContractor: textFilterValue(params.get(TEXT_FILTER_URL_KEYS.assignedContractor)),
    description: textFilterValue(params.get(TEXT_FILTER_URL_KEYS.description)),
    pendingWith: textFilterValue(params.get(TEXT_FILTER_URL_KEYS.pendingWith)),
    ticketNumber: textFilterValue(params.get(TEXT_FILTER_URL_KEYS.ticketNumber)),
    pendingApproval: params.get(URL_KEYS.pending) === "1",
    openOlderThanDays: readPositiveInt(params, URL_KEYS.age),
    contractorAssigned: params.get(URL_KEYS.contractor) === "1",
    invoiceState: readInvoiceState(params.get(URL_KEYS.invoices)),
    excluded: readExcluded(
      Object.fromEntries(LIST_FILTER_KEYS.map((key) => [key, readStringList(params, EXCLUDED_URL_KEYS[key])])),
    ),
  };
  if (options.defaultDates !== false && !expectedDateFrom && !expectedDateTo) {
    Object.assign(filters, defaultExpectedDateFilters());
  }
  return filters;
}

export function readVisibleColumnsFromUrl(
  search = window.location.search,
): Set<ToggleableColumnKey> {
  const params = new URLSearchParams(search);
  const raw = params.get(URL_KEYS.cols);
  if (!raw?.trim()) return defaultVisibleColumnSet();

  const keys = raw
    .split(",")
    .map((value) => value.trim())
    .filter(isToggleableColumnKey);

  if (keys.length === 0) return defaultVisibleColumnSet();
  return new Set(keys);
}

export function syncFiltersAndColumnsToUrl(
  filters: ProjectFilters,
  visibleColumnKeys: Set<ToggleableColumnKey>,
  /** The report has a date range of its own, so a cleared range must survive a reload. */
  options: { reportHasDates?: boolean } = {},
): void {
  if (typeof window === "undefined") return;

  const url = new URL(window.location.href);
  const params = url.searchParams;

  for (const key of REPORT_STATE_URL_KEYS) {
    params.delete(key);
  }

  for (const status of filters.statuses) params.append(URL_KEYS.status, status);
  for (const type of filters.types) params.append(URL_KEYS.type, type);
  for (const property of filters.properties) params.append(URL_KEYS.property, property);
  for (const supervisor of filters.supervisors) params.append(URL_KEYS.supervisor, supervisor);
  for (const priority of filters.priorities) params.append(URL_KEYS.priority, priority);
  for (const asset of filters.assets ?? []) params.append(URL_KEYS.asset, asset);
  for (const unitId of filters.unitIds) params.append(URL_KEYS.unit, unitId);
  for (const personId of filters.peopleIds) params.append(URL_KEYS.person, personId);
  for (const ownership of filters.ownershipEntities ?? []) params.append(URL_KEYS.ownership, ownership);
  for (const propertyType of filters.propertyTypes ?? []) params.append(URL_KEYS.propertyType, propertyType);
  for (const previous of filters.previousOwnerships ?? []) params.append(URL_KEYS.previousOwnership, previous);
  for (const subStatus of filters.subStatuses ?? []) params.append(URL_KEYS.subStatus, subStatus);
  for (const key of LIST_FILTER_KEYS) {
    for (const value of excludedValues(filters, key)) params.append(EXCLUDED_URL_KEYS[key], value);
  }
  if (filters.expectedDateFrom) params.set(URL_KEYS.from, filters.expectedDateFrom);
  if (filters.expectedDateTo) params.set(URL_KEYS.to, filters.expectedDateTo);
  for (const field of TEXT_FILTER_FIELDS) {
    const value = textFilterValue(filters[field.key]);
    if (value) params.set(TEXT_FILTER_URL_KEYS[field.key], value);
  }
  if (!filters.expectedDateFrom && !filters.expectedDateTo && options.reportHasDates) {
    params.set(URL_KEYS.from, "");
  }
  if (filters.pendingApproval) params.set(URL_KEYS.pending, "1");
  if (filters.openOlderThanDays != null) params.set(URL_KEYS.age, String(filters.openOlderThanDays));
  if (filters.contractorAssigned) params.set(URL_KEYS.contractor, "1");
  if (filters.invoiceState === "paid" || filters.invoiceState === "pending") {
    params.set(URL_KEYS.invoices, filters.invoiceState);
  }

  if (!columnSetsEqual(visibleColumnKeys, defaultVisibleColumnSet())) {
    const ordered = orderedColumnKeys(visibleColumnKeys);
    params.set(URL_KEYS.cols, ordered.join(","));
  }

  const nextUrl = `${url.pathname}${params.toString() ? `?${params.toString()}` : ""}${url.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    window.history.replaceState(window.history.state, "", nextUrl);
  }
}

export function filtersMatchDefault(filters: ProjectFilters): boolean {
  const expected = defaultExpectedDateFilters();
  return (
    filters.statuses.length === 0 &&
    filters.types.length === 0 &&
    filters.properties.length === 0 &&
    filters.supervisors.length === 0 &&
    filters.priorities.length === 0 &&
    (filters.assets ?? []).length === 0 &&
    filters.unitIds.length === 0 &&
    filters.peopleIds.length === 0 &&
    (filters.ownershipEntities ?? []).length === 0 &&
    (filters.propertyTypes ?? []).length === 0 &&
    (filters.previousOwnerships ?? []).length === 0 &&
    (filters.subStatuses ?? []).length === 0 &&
    !hasExcludedFilters(filters) &&
    !filters.pendingApproval &&
    filters.openOlderThanDays == null &&
    !filters.contractorAssigned &&
    filters.invoiceState !== "paid" &&
    filters.invoiceState !== "pending" &&
    TEXT_FILTER_FIELDS.every((field) => textFilterValue(filters[field.key]).length === 0) &&
    filters.expectedDateFrom === expected.expectedDateFrom &&
    filters.expectedDateTo === expected.expectedDateTo
  );
}

void EMPTY_PROJECT_FILTERS;
