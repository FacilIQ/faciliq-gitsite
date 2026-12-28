import type { ProjectTableRow } from "../types";
import { dateInRange, defaultExpectedDateRange } from "./projectDate";
import { usableDisplayText, usableFilterLabel } from "./displayText";
import { collectPeopleOptions, personLabel, projectMatchesPeople, type PersonOption } from "./peopleFilter";
import { collectUnitOptions, projectMatchesUnits, type UnitOption } from "./unitFilter";
import { hasAssignedContractor, isOpenOlderThan, isPendingApprovalStatus } from "./reportConditions";
import { samePicklist, sameStatus } from "./staticFilterOptions";

export interface ProjectFilters {
  statuses: string[];
  types: string[];
  properties: string[];
  supervisors: string[];
  priorities: string[];
  assets: string[];
  unitIds: string[];
  peopleIds: string[];
  ownershipEntities: string[];
  propertyTypes: string[];
  previousOwnerships: string[];
  subStatuses: string[];
  unitLabels: Record<string, string>;
  peopleLabels: Record<string, string>;
  expectedDateFrom: string;
  expectedDateTo: string;
  /** Contains-text filters. Blank means the field is not filtered. */
  assignedContractor: string;
  description: string;
  pendingWith: string;
  ticketNumber: string;
  /** Preset-only conditions. Shown as removable chips, not in the Filters panel. */
  pendingApproval?: boolean;
  openOlderThanDays?: number | null;
  contractorAssigned?: boolean;
  /** CapEx invoice presets. A project can match both when it has mixed invoices. */
  invoiceState?: "paid" | "pending" | null;
  /** Values a project must not have, per dropdown. Only non-empty lists are kept. */
  excluded?: ExcludedFilters;
}

export const LIST_FILTER_KEYS = [
  "statuses",
  "types",
  "properties",
  "supervisors",
  "priorities",
  "assets",
  "unitIds",
  "peopleIds",
  "ownershipEntities",
  "propertyTypes",
  "previousOwnerships",
  "subStatuses",
] as const;

/** The Sub status choice for a project without one. */
export const NO_SUB_STATUS = "(No sub status)";

export type ListFilterKey = (typeof LIST_FILTER_KEYS)[number];

/** Free-text filters. Ticket numbers and descriptions are one per project, so they are not picklists. */
export const TEXT_FILTER_FIELDS = [
  { key: "assignedContractor", label: "Assigned Contractor", placeholder: "Contractor name" },
  { key: "description", label: "Description", placeholder: "Words in the description" },
  { key: "pendingWith", label: "Pending With", placeholder: "Approver name" },
  { key: "ticketNumber", label: "Ticket Number", placeholder: "Ticket number" },
] as const;

export type TextFilterKey = (typeof TEXT_FILTER_FIELDS)[number]["key"];

export function textFilterValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function containsText(haystack: string | null | undefined, needle: string): boolean {
  const query = needle.trim().toLowerCase();
  if (!query) return true;
  return (haystack ?? "").toLowerCase().includes(query);
}

export type ExcludedFilters = Partial<Record<ListFilterKey, string[]>>;

export function readInvoiceState(value: unknown): "paid" | "pending" | null {
  return value === "paid" || value === "pending" ? value : null;
}

export function excludedValues(filters: ProjectFilters, key: ListFilterKey): string[] {
  return filters.excluded?.[key] ?? [];
}

/** Drops empty and non-string entries so saved, URL, and request copies compare equal. */
export function readExcluded(value: unknown): ExcludedFilters {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const raw = value as Record<string, unknown>;
  const next: ExcludedFilters = {};
  for (const key of LIST_FILTER_KEYS) {
    const list = Array.isArray(raw[key])
      ? (raw[key] as unknown[]).filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : [];
    if (list.length > 0) next[key] = list;
  }
  return next;
}

export function withExcluded(filters: ProjectFilters, key: ListFilterKey, values: string[]): ProjectFilters {
  return { ...filters, excluded: readExcluded({ ...filters.excluded, [key]: values }) };
}

export function hasExcludedFilters(filters: ProjectFilters): boolean {
  return LIST_FILTER_KEYS.some((key) => excludedValues(filters, key).length > 0);
}

/** Both lists for a key, for loading row data or labels that either side needs. */
export function listFilterIds(filters: ProjectFilters, key: ListFilterKey): string[] {
  return [...(filters[key] ?? []), ...excludedValues(filters, key)];
}

export const EMPTY_PROJECT_FILTERS: ProjectFilters = {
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

export function defaultExpectedDateFilters(): Pick<
  ProjectFilters,
  "expectedDateFrom" | "expectedDateTo"
> {
  const { from, to } = defaultExpectedDateRange();
  return { expectedDateFrom: from, expectedDateTo: to };
}

export function cloneLabelMap(value: Record<string, string> | null | undefined): Record<string, string> {
  return { ...(value ?? {}) };
}

export function rememberSelectedLabels(
  ids: string[],
  options: Array<{ id: string; label: string }>,
  previous: Record<string, string> | null | undefined = {},
): Record<string, string> {
  const byId = new Map(options.map((option) => [option.id, option.label]));
  const next: Record<string, string> = {};
  for (const id of ids) {
    const label = usableFilterLabel(id, byId.get(id) ?? previous?.[id]);
    if (label) next[id] = label;
  }
  return next;
}

export function collectKnownLabelsFromRows(rows: ProjectTableRow[]): {
  units: Record<string, string>;
  people: Record<string, string>;
} {
  const units: Record<string, string> = {};
  const people: Record<string, string> = {};
  for (const row of rows) {
    for (const unit of row.unitPath ?? []) {
      const name = usableFilterLabel(unit.id, unit.name);
      if (name) units[unit.id] = name;
    }
    for (const person of row.people ?? []) {
      const label = usableFilterLabel(person.id, personLabel(person));
      if (label) people[person.id] = label;
    }
  }
  return { units, people };
}

export function withDiscoveredLabels(
  filters: ProjectFilters,
  discovered: { units: Record<string, string>; people: Record<string, string> },
): ProjectFilters | null {
  const unitLabels = cloneLabelMap(filters.unitLabels);
  const peopleLabels = cloneLabelMap(filters.peopleLabels);
  let changed = false;

  for (const id of listFilterIds(filters, "unitIds")) {
    const name = usableFilterLabel(id, discovered.units[id]);
    if (name && unitLabels[id] !== name) {
      unitLabels[id] = name;
      changed = true;
    }
  }
  for (const id of listFilterIds(filters, "peopleIds")) {
    const name = usableFilterLabel(id, discovered.people[id]);
    if (name && peopleLabels[id] !== name) {
      peopleLabels[id] = name;
      changed = true;
    }
  }

  return changed ? { ...filters, unitLabels, peopleLabels } : null;
}

export interface ProjectFilterChip {
  id: string;
  label: string;
  onRemove: (filters: ProjectFilters) => ProjectFilters;
}

/** Whether a row has any of the values, for one dropdown. Called only with a non-empty list. */
const LIST_MATCHERS: Record<ListFilterKey, (row: ProjectTableRow, values: string[]) => boolean> = {
  statuses: (row, values) => values.some((status) => sameStatus(row.status ?? "", status)),
  types: (row, values) => values.some((type) => samePicklist(row.type ?? "", type)),
  properties: (row, values) => values.includes(row.propertyName?.trim() || ""),
  supervisors: (row, values) => values.includes(row.supervisor?.trim() || ""),
  priorities: (row, values) => values.some((priority) => samePicklist(row.priority ?? "", priority)),
  assets: (row, values) => values.includes(row.asset?.trim() || ""),
  unitIds: projectMatchesUnits,
  peopleIds: projectMatchesPeople,
  ownershipEntities: (row, values) => values.includes(row.ownershipEntity?.trim() || ""),
  propertyTypes: (row, values) => values.includes(row.propertyType?.trim() || ""),
  previousOwnerships: (row, values) => values.includes(row.previousOwnership?.trim() || ""),
  subStatuses: (row, values) => values.includes(row.subStatus?.trim() || NO_SUB_STATUS),
};

function matchesListFilters(row: ProjectTableRow, filters: ProjectFilters): boolean {
  for (const key of LIST_FILTER_KEYS) {
    const included = filters[key] ?? [];
    if (included.length > 0 && !LIST_MATCHERS[key](row, included)) return false;
    const excluded = excludedValues(filters, key);
    if (excluded.length > 0 && LIST_MATCHERS[key](row, excluded)) return false;
  }
  return true;
}

export function applyProjectFilters(
  rows: ProjectTableRow[],
  filters: ProjectFilters,
  today = new Date(),
): ProjectTableRow[] {
  const expectedDateFrom = filters.expectedDateFrom ?? "";
  const expectedDateTo = filters.expectedDateTo ?? "";
  const olderThanDays = filters.openOlderThanDays ?? null;

  return rows.filter((row) => {
    if (filters.pendingApproval && !isPendingApprovalStatus(row.status)) return false;
    if (filters.contractorAssigned && !hasAssignedContractor(row)) return false;
    if (filters.invoiceState === "paid" && !row.hasPaidInvoice) return false;
    if (filters.invoiceState === "pending" && !row.hasPendingInvoice) return false;
    if (olderThanDays != null && !isOpenOlderThan(row, olderThanDays, today)) return false;
    if (!matchesListFilters(row, filters)) return false;
    for (const field of TEXT_FILTER_FIELDS) {
      if (!containsText(row[field.key], filters[field.key] ?? "")) return false;
    }
    if (
      (expectedDateFrom || expectedDateTo) &&
      !dateInRange(row.expectedDate, expectedDateFrom, expectedDateTo)
    ) {
      return false;
    }
    return true;
  });
}

export function hasDateRangeFilter(filters: ProjectFilters): boolean {
  return Boolean(filters.expectedDateFrom || filters.expectedDateTo);
}

export function countPanelProjectFilters(filters: ProjectFilters): number {
  const lists = LIST_FILTER_KEYS.filter((key) => listFilterIds(filters, key).length > 0).length;
  const texts = TEXT_FILTER_FIELDS.filter((field) => textFilterValue(filters[field.key]).length > 0).length;
  return lists + texts;
}

export function countConditionFilters(filters: ProjectFilters): number {
  let count = 0;
  if (filters.pendingApproval) count += 1;
  if (filters.openOlderThanDays != null) count += 1;
  if (filters.contractorAssigned) count += 1;
  if (filters.invoiceState === "paid" || filters.invoiceState === "pending") count += 1;
  return count;
}

export function countActiveProjectFilters(filters: ProjectFilters): number {
  return (
    countPanelProjectFilters(filters) +
    countConditionFilters(filters) +
    (hasDateRangeFilter(filters) ? 1 : 0)
  );
}

function listChip(
  id: string,
  prefix: string,
  values: string[],
  onRemove: (filters: ProjectFilters) => ProjectFilters,
): ProjectFilterChip {
  const usable = values.map((value) => value.trim()).filter(Boolean);
  const label =
    usable.length === 0
      ? prefix
      : usable.length === 1
        ? `${prefix}: ${usable[0]}`
        : `${prefix}: ${usable.slice(0, 2).join(", ")}${usable.length > 2 ? ` +${usable.length - 2}` : ""}`;
  return { id, label, onRemove };
}

function namedFilterValues(
  ids: string[],
  stored: Record<string, string> | undefined,
  live?: Map<string, string>,
): string[] {
  return ids.map((id) => usableFilterLabel(id, stored?.[id] ?? live?.get(id)));
}

export function buildProjectFilterChips(
  filters: ProjectFilters,
  labels?: { units?: Map<string, string>; people?: Map<string, string> },
): ProjectFilterChip[] {
  const chips: ProjectFilterChip[] = [];
  if (filters.pendingApproval) {
    chips.push({
      id: "pendingApproval",
      label: "Pending approval",
      onRemove: (current) => ({ ...current, pendingApproval: false }),
    });
  }
  if (filters.openOlderThanDays != null) {
    chips.push({
      id: "openOlderThanDays",
      label: `Open > ${filters.openOlderThanDays} days`,
      onRemove: (current) => ({ ...current, openOlderThanDays: null }),
    });
  }
  if (filters.contractorAssigned) {
    chips.push({
      id: "contractorAssigned",
      label: "Contractor assigned",
      onRemove: (current) => ({ ...current, contractorAssigned: false }),
    });
  }
  if (filters.invoiceState === "paid" || filters.invoiceState === "pending") {
    const paid = filters.invoiceState === "paid";
    chips.push({
      id: "invoiceState",
      label: paid ? "Paid invoices" : "Pending invoices",
      onRemove: (current) => ({ ...current, invoiceState: null }),
    });
  }
  for (const { key, id, prefix } of CHIP_LISTS) {
    const named = (values: string[]) =>
      key === "unitIds"
        ? namedFilterValues(values, filters.unitLabels, labels?.units)
        : key === "peopleIds"
          ? namedFilterValues(values, filters.peopleLabels, labels?.people)
          : values;
    const included = filters[key] ?? [];
    if (included.length > 0) {
      chips.push(listChip(id, prefix, named(included), (current) => ({ ...current, [key]: [] })));
    }
    const excluded = excludedValues(filters, key);
    if (excluded.length > 0) {
      chips.push(
        listChip(`${id}-excluded`, `Not ${prefix.toLowerCase()}`, named(excluded), (current) =>
          withExcluded(current, key, []),
        ),
      );
    }
  }
  for (const field of TEXT_FILTER_FIELDS) {
    const value = textFilterValue(filters[field.key]);
    if (!value) continue;
    chips.push({
      id: field.key,
      label: `${field.label}: ${value}`,
      onRemove: (current) => ({ ...current, [field.key]: "" }),
    });
  }
  return chips;
}

const CHIP_LISTS: Array<{ key: ListFilterKey; id: string; prefix: string }> = [
  { key: "statuses", id: "statuses", prefix: "Status" },
  { key: "subStatuses", id: "subStatuses", prefix: "Sub status" },
  { key: "types", id: "types", prefix: "Type" },
  { key: "unitIds", id: "units", prefix: "Unit" },
  { key: "peopleIds", id: "people", prefix: "Users" },
  { key: "ownershipEntities", id: "ownership", prefix: "Ownership" },
  { key: "propertyTypes", id: "propertyTypes", prefix: "Property type" },
  { key: "previousOwnerships", id: "previousOwnerships", prefix: "Previous ownership" },
  { key: "properties", id: "properties", prefix: "Property" },
  { key: "supervisors", id: "supervisors", prefix: "Supervisor" },
  { key: "priorities", id: "priorities", prefix: "Priority" },
  { key: "assets", id: "assets", prefix: "Asset" },
];

export interface ProjectFilterOptions {
  statuses: string[];
  types: string[];
  properties: string[];
  supervisors: string[];
  priorities: string[];
  assets: string[];
  units: UnitOption[];
  people: PersonOption[];
  ownershipEntities: string[];
  propertyTypes: string[];
  previousOwnerships: string[];
  subStatuses: string[];
}

export function collectFilterOptions(rows: ProjectTableRow[]): ProjectFilterOptions {
  const statuses = new Set<string>();
  const types = new Set<string>();
  const properties = new Set<string>();
  const supervisors = new Set<string>();
  const priorities = new Set<string>();
  const assets = new Set<string>();
  const ownershipEntities = new Set<string>();
  const propertyTypes = new Set<string>();
  const previousOwnerships = new Set<string>();
  const subStatuses = new Set<string>();

  for (const row of rows) {
    const status = row.status?.trim();
    const type = row.type?.trim();
    const property = row.propertyName?.trim();
    const supervisor = row.supervisor?.trim();
    const priority = row.priority?.trim();
    const asset = row.asset?.trim();
    const ownership = row.ownershipEntity?.trim();
    const propertyType = row.propertyType?.trim();
    const previousOwnership = row.previousOwnership?.trim();
    const subStatus = row.subStatus?.trim();
    if (usableDisplayText(status)) statuses.add(status);
    if (usableDisplayText(type)) types.add(type);
    if (usableDisplayText(property)) properties.add(property);
    if (usableDisplayText(supervisor)) supervisors.add(supervisor);
    if (usableDisplayText(priority)) priorities.add(priority);
    if (usableDisplayText(asset)) assets.add(asset);
    if (usableDisplayText(ownership)) ownershipEntities.add(ownership);
    if (usableDisplayText(propertyType)) propertyTypes.add(propertyType);
    if (usableDisplayText(previousOwnership)) previousOwnerships.add(previousOwnership);
    if (usableDisplayText(subStatus)) subStatuses.add(subStatus);
  }

  const sort = (values: Set<string>) => [...values].sort((a, b) => a.localeCompare(b));
  return {
    statuses: sort(statuses),
    types: sort(types),
    properties: sort(properties),
    supervisors: sort(supervisors),
    priorities: sort(priorities),
    assets: sort(assets),
    units: collectUnitOptions(rows),
    people: collectPeopleOptions(rows),
    ownershipEntities: sort(ownershipEntities),
    propertyTypes: sort(propertyTypes),
    previousOwnerships: sort(previousOwnerships),
    subStatuses: sort(subStatuses),
  };
}

/** The Property type filter is offered only when there is a real choice (two or more types). */
export function showPropertyTypeFilter(options: readonly string[] | null | undefined): boolean {
  return new Set((options ?? []).map((value) => value.trim()).filter(usableDisplayText)).size >= 2;
}

/** Drops Property type values while the group is hidden, so a stale remembered or URL value cannot filter. */
export function withoutHiddenPropertyTypes(filters: ProjectFilters, options: readonly string[] | null | undefined): ProjectFilters {
  if (showPropertyTypeFilter(options)) return filters;
  if ((filters.propertyTypes ?? []).length === 0 && excludedValues(filters, "propertyTypes").length === 0) return filters;
  return withExcluded({ ...filters, propertyTypes: [] }, "propertyTypes", []);
}

/** The Previous ownership filter shows only when some visible property has a value. */
export function showPreviousOwnershipFilter(options: readonly string[] | null | undefined): boolean {
  return (options ?? []).some((value) => usableDisplayText(value.trim()));
}

/** Drops Previous ownership values while the group is hidden, so a stale remembered or URL value cannot filter. */
export function withoutHiddenPreviousOwnerships(filters: ProjectFilters, options: readonly string[] | null | undefined): ProjectFilters {
  if (showPreviousOwnershipFilter(options)) return filters;
  if ((filters.previousOwnerships ?? []).length === 0 && excludedValues(filters, "previousOwnerships").length === 0) return filters;
  return withExcluded({ ...filters, previousOwnerships: [] }, "previousOwnerships", []);
}

/** Sub status choices: the org's list plus "no sub status"; none at all when the org has no list, which hides the filter. */
export function subStatusFilterOptions(names: readonly string[] | null | undefined): string[] {
  return names?.length ? [...names, NO_SUB_STATUS] : [];
}

/** Drops Sub status values while the filter is hidden, so a stale remembered or URL value cannot filter. */
export function withoutHiddenSubStatuses(filters: ProjectFilters, names: readonly string[] | null | undefined): ProjectFilters {
  if (names?.length) return filters;
  if ((filters.subStatuses ?? []).length === 0 && excludedValues(filters, "subStatuses").length === 0) return filters;
  return withExcluded({ ...filters, subStatuses: [] }, "subStatuses", []);
}

/**
 * Profile names, plus every supervisor written on a loaded project. A project can name
 * someone who has no user profile, and the dropdown has to offer that same text.
 */
export function supervisorFilterOptions(
  profileNames: readonly string[],
  rows: ReadonlyArray<{ supervisor?: string | null } | null | undefined>,
  selected: readonly string[] = [],
): string[] {
  const names = new Set<string>();
  const add = (value: string | null | undefined) => {
    const text = value?.trim() ?? "";
    if (usableDisplayText(text)) names.add(text);
  };
  for (const name of profileNames) add(name);
  for (const row of rows) add(row?.supervisor);
  for (const name of selected) add(name);
  return [...names].sort((a, b) => a.localeCompare(b));
}
