import { usableDisplayText } from "./displayText";
import { personLabel, type PersonOption } from "./peopleFilter";
import type { UnitRef } from "../types";
import { flattenUnitTree, unitTreeFromPaths, type UnitOption } from "./unitFilter";

/** The six lists that are not picklists. Delivered whole, never grown row by row. */
export interface PropertyPage {
  name: string;
  viewUrl: string;
}

/** A Unit Heads title checked "Include as a report column". */
export interface ReportTitle {
  /** Unit Heads entry id. The column key is `title:<id>`. */
  id: string;
  name: string;
}

export const TITLE_COLUMN_PREFIX = "title:";

export interface FilterCatalog {
  properties: string[];
  ownershipEntities: string[];
  /** Property type names on the user's properties. Absent from an endpoint older than this field. */
  propertyTypes?: string[];
  /** Previous Ownership values on the user's properties. Absent from an endpoint older than this field. */
  previousOwnerships?: string[];
  /** The org's sub status names, in settings order. Empty when the org has none. */
  subStatuses?: string[];
  units: UnitOption[];
  assets: string[];
  supervisors: string[];
  people: PersonOption[];
  /** Property summary URLs, keyed by the same name as `properties`. */
  propertyPages: PropertyPage[];
  /** Titles shown as report columns. Absent from an endpoint older than this field. */
  reportTitles?: ReportTitle[];
}

export interface CatalogProperty {
  name: string;
  ownership: string;
  /** Property type name. Blank when unset or the org has no Property type field. */
  propertyType?: string;
  /** Free-text Previous Ownership. Blank when unset or the org has no such field. */
  previousOwnership?: string;
  unitPath: UnitRef[];
  /** Platform id (digits, three underscores, digits). Used when the record has no view URL. */
  id?: string;
  viewUrl?: string;
}

/** Same summary page `propertySummaryUrl` builds for a project row. */
function propertyRecordUrl(id: string | undefined): string {
  const propertyId = id?.trim() ?? "";
  if (!propertyId.includes("___")) return "";
  return `/shared/relate/recordsummary.jsp?_event=view&_id=${encodeURIComponent(propertyId)}`;
}

export interface CatalogPerson {
  id: string;
  name: string;
  title: string;
  /** When false, the name stays a supervisor option and is left out of Users. */
  reportSearch?: boolean;
}

function sortText(values: Set<string>): string[] {
  return [...values].sort((a, b) => a.localeCompare(b));
}

function addText(values: Set<string>, value: string): void {
  const text = value.trim();
  if (usableDisplayText(text)) values.add(text);
}

/** Project rows store `Assets: Roof`. The dropdown and the filter both use `Roof`. */
export function assetChoiceLabel(value: string): string {
  return value.replace(/^Assets:\s*/, "").trim();
}

export function assembleFilterCatalog(input: {
  properties: CatalogProperty[];
  assetNames: string[];
  people: CatalogPerson[];
}): FilterCatalog {
  const properties = new Set<string>();
  const ownershipEntities = new Set<string>();
  const propertyTypes = new Set<string>();
  const previousOwnerships = new Set<string>();
  const paths: UnitRef[][] = [];
  const propertyPages = new Map<string, string>();

  for (const property of input.properties) {
    addText(properties, property.name);
    addText(ownershipEntities, property.ownership);
    addText(propertyTypes, property.propertyType ?? "");
    addText(previousOwnerships, property.previousOwnership ?? "");
    if (property.unitPath.length > 0) paths.push(property.unitPath);
    const viewUrl = property.viewUrl?.trim() || propertyRecordUrl(property.id);
    const name = property.name.trim();
    if (viewUrl && usableDisplayText(name) && !propertyPages.has(name)) propertyPages.set(name, viewUrl);
  }

  const assets = new Set<string>();
  for (const name of input.assetNames) addText(assets, assetChoiceLabel(name));

  const supervisors = new Set<string>();
  const peopleById = new Map<string, { name: string; titles: Set<string> }>();
  for (const person of input.people) {
    const name = person.name.trim();
    if (!usableDisplayText(name)) continue;
    supervisors.add(name);
    if (person.reportSearch === false) continue;
    const id = person.id.trim();
    if (!id) continue;
    const current = peopleById.get(id) ?? { name, titles: new Set<string>() };
    if (person.title.trim()) current.titles.add(person.title.trim());
    peopleById.set(id, current);
  }

  const people = [...peopleById.entries()]
    .map(([id, value]) => ({
      id,
      label: personLabel({ name: value.name, title: [...value.titles].join(", ") }),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return {
    properties: sortText(properties),
    ownershipEntities: sortText(ownershipEntities),
    propertyTypes: sortText(propertyTypes),
    previousOwnerships: sortText(previousOwnerships),
    units: flattenUnitTree(unitTreeFromPaths(paths)),
    assets: sortText(assets),
    supervisors: sortText(supervisors),
    people,
    propertyPages: [...propertyPages.entries()]
      .map(([name, viewUrl]) => ({ name, viewUrl }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  };
}

function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return null;
  return value;
}

function unitList(value: unknown): UnitOption[] | null {
  if (!Array.isArray(value)) return null;
  const units: UnitOption[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const unit = item as { id?: unknown; label?: unknown; depth?: unknown };
    if (typeof unit.id !== "string" || typeof unit.label !== "string" || typeof unit.depth !== "number") {
      return null;
    }
    units.push({ id: unit.id, label: unit.label, depth: unit.depth });
  }
  return units;
}

function peopleList(value: unknown): PersonOption[] | null {
  if (!Array.isArray(value)) return null;
  const people: PersonOption[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const person = item as { id?: unknown; label?: unknown };
    if (typeof person.id !== "string" || typeof person.label !== "string") return null;
    people.push({ id: person.id, label: person.label });
  }
  return people;
}

/** Rejects a payload that is missing any list, so the UI never shows a partial catalog. */
export function parseFilterCatalog(value: unknown): FilterCatalog {
  if (!value || typeof value !== "object") {
    throw new Error("Filter lists returned an invalid response.");
  }
  const raw = value as Record<string, unknown>;
  const properties = stringList(raw.properties);
  const ownershipEntities = stringList(raw.ownershipEntities);
  const units = unitList(raw.units);
  const assets = stringList(raw.assets);
  const supervisors = stringList(raw.supervisors);
  const people = peopleList(raw.people);
  if (!properties || !ownershipEntities || !units || !assets || !supervisors || !people) {
    throw new Error("Filter lists returned an incomplete response.");
  }
  return {
    properties,
    ownershipEntities,
    propertyTypes: stringList(raw.propertyTypes) ?? [],
    previousOwnerships: stringList(raw.previousOwnerships) ?? [],
    subStatuses: stringList(raw.subStatuses) ?? [],
    units,
    assets,
    supervisors,
    people,
    propertyPages: propertyPageList(raw.propertyPages),
    reportTitles: reportTitleList(raw.reportTitles),
  };
}

function reportTitleList(value: unknown): ReportTitle[] {
  if (!Array.isArray(value)) return [];
  const titles: ReportTitle[] = [];
  for (const item of value) {
    const title = item as { id?: unknown; name?: unknown } | null;
    if (typeof title?.id !== "string" || typeof title.name !== "string") continue;
    const id = title.id.trim();
    const name = title.name.trim();
    if (id && name) titles.push({ id, name });
  }
  return titles;
}

function propertyPageList(value: unknown): PropertyPage[] {
  if (!Array.isArray(value)) return [];
  const pages: PropertyPage[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const page = item as { name?: unknown; viewUrl?: unknown };
    if (typeof page.name !== "string" || typeof page.viewUrl !== "string") continue;
    const name = page.name.trim();
    const viewUrl = page.viewUrl.trim();
    if (!name || !viewUrl) continue;
    pages.push({ name, viewUrl });
  }
  return pages;
}
