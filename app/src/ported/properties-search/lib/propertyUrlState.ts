import {
  DEFAULT_VISIBLE_COLUMN_KEYS,
  TOGGLEABLE_COLUMN_KEYS,
  type ToggleableColumnKey,
} from "../components/ColumnVisibilityMenu";
import {
  EMPTY_PROPERTY_FILTERS,
  type HasContactFilter,
  type PropertyFilters,
} from "./propertyFilters";

const URL_KEYS = {
  city: "city",
  state: "state",
  ownership: "ownership",
  management: "management",
  address: "address",
  propertyNumber: "propertyNumber",
  contact: "contact",
  hasContact: "hasContact",
  cols: "cols",
} as const;

const HAS_CONTACT_VALUES = new Set<HasContactFilter>(["any", "with", "without"]);

function readStringList(params: URLSearchParams, key: string): string[] {
  return params
    .getAll(key)
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean);
}

/** One query param per value — names like "Smith, Pat" must not split on comma. */
function readRepeatedParams(params: URLSearchParams, key: string): string[] {
  return params
    .getAll(key)
    .map((value) => value.trim())
    .filter(Boolean);
}

function isToggleableColumnKey(value: string): value is ToggleableColumnKey {
  return (TOGGLEABLE_COLUMN_KEYS as readonly string[]).includes(value);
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

export function readFiltersFromUrl(search = window.location.search): PropertyFilters {
  const params = new URLSearchParams(search);
  const hasContactRaw = params.get(URL_KEYS.hasContact)?.trim() as HasContactFilter | undefined;
  const hasContact =
    hasContactRaw && HAS_CONTACT_VALUES.has(hasContactRaw) && hasContactRaw !== "any"
      ? hasContactRaw
      : "any";

  return {
    cities: readStringList(params, URL_KEYS.city),
    states: readStringList(params, URL_KEYS.state),
    ownershipEntities: readStringList(params, URL_KEYS.ownership),
    // Property type is not in the link; Remember my filters keeps it.
    propertyTypes: [],
    excludedPropertyTypes: [],
    managementNames: readRepeatedParams(params, URL_KEYS.management),
    address: params.get(URL_KEYS.address)?.trim() ?? "",
    propertyNumber: params.get(URL_KEYS.propertyNumber)?.trim() ?? "",
    propertyContact: params.get(URL_KEYS.contact)?.trim() ?? "",
    hasContact,
  };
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

/**
 * GitSite port: writes filter/column state into `params` and leaves history alone. The caller
 * builds the router path with stripBase and replaces through react-router, so the /spa basename
 * is kept and the router's location stays in step.
 */
export function writeFiltersAndColumnsToParams(
  params: URLSearchParams,
  filters: PropertyFilters,
  visibleColumnKeys: Set<ToggleableColumnKey>,
): void {
  for (const key of Object.values(URL_KEYS)) {
    params.delete(key);
  }

  for (const city of filters.cities) {
    params.append(URL_KEYS.city, city);
  }
  for (const state of filters.states) {
    params.append(URL_KEYS.state, state);
  }
  for (const ownership of filters.ownershipEntities) {
    params.append(URL_KEYS.ownership, ownership);
  }
  for (const name of filters.managementNames) {
    params.append(URL_KEYS.management, name);
  }

  const address = filters.address.trim();
  if (address) params.set(URL_KEYS.address, address);

  const propertyNumber = filters.propertyNumber.trim();
  if (propertyNumber) params.set(URL_KEYS.propertyNumber, propertyNumber);

  const propertyContact = filters.propertyContact.trim();
  if (propertyContact) params.set(URL_KEYS.contact, propertyContact);

  if (filters.hasContact !== "any") {
    params.set(URL_KEYS.hasContact, filters.hasContact);
  }

  if (!columnSetsEqual(visibleColumnKeys, defaultVisibleColumnSet())) {
    const ordered = TOGGLEABLE_COLUMN_KEYS.filter((key) => visibleColumnKeys.has(key));
    params.set(URL_KEYS.cols, ordered.join(","));
  }
}

export function filtersMatchDefault(filters: PropertyFilters): boolean {
  return (
    filters.cities.length === 0 &&
    filters.states.length === 0 &&
    filters.ownershipEntities.length === 0 &&
    filters.propertyTypes.length === 0 &&
    filters.excludedPropertyTypes.length === 0 &&
    filters.managementNames.length === 0 &&
    !filters.address.trim() &&
    !filters.propertyNumber.trim() &&
    !filters.propertyContact.trim() &&
    filters.hasContact === EMPTY_PROPERTY_FILTERS.hasContact
  );
}

/** The link carries filter or Category state, so it wins over remembered filters. */
export function urlHasFilterState(search = window.location.search): boolean {
  const params = new URLSearchParams(search);
  return params.has("tab") || Object.values(URL_KEYS).some((key) => key !== URL_KEYS.cols && params.has(key));
}

/** The link carries a column layout, so it wins over remembered columns. */
export function urlHasColumnState(search = window.location.search): boolean {
  return new URLSearchParams(search).has(URL_KEYS.cols);
}
