import { keepKnown } from "../../table-preact/report";
import type { PropertyFilterOptions } from "./fetchPayload";
import { EMPTY_PROPERTY_FILTERS, type HasContactFilter, type PropertyFilters } from "./propertyFilters";
import { readPropertyTab, type PropertyPageTab } from "./propertyPageParams";

/** Table id for /b/tablePrefs. */
export const PROPERTIES_TABLE_ID = "properties";

/** What Remember my filters stores: the filters plus the Category chip. */
export interface RememberedPropertyFilters {
  filters: PropertyFilters;
  tab: PropertyPageTab;
}

const HAS_CONTACT = new Set<HasContactFilter>(["any", "with", "without"]);

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Stored filters, shape-checked only. Values that no longer exist are dropped by `dropStaleFilterValues`. */
export function restorePropertyFilters(saved: unknown): RememberedPropertyFilters {
  const record = saved && typeof saved === "object" ? (saved as Record<string, unknown>) : {};
  return {
    filters: {
      cities: strings(record.cities),
      states: strings(record.states),
      ownershipEntities: strings(record.ownershipEntities),
      propertyTypes: strings(record.propertyTypes),
      excludedPropertyTypes: strings(record.excludedPropertyTypes),
      managementNames: strings(record.managementNames),
      address: text(record.address),
      propertyNumber: text(record.propertyNumber),
      propertyContact: text(record.propertyContact),
      hasContact: HAS_CONTACT.has(record.hasContact as HasContactFilter)
        ? (record.hasContact as HasContactFilter)
        : EMPTY_PROPERTY_FILTERS.hasContact,
    },
    tab: readPropertyTab(typeof record.tab === "string" ? `?tab=${encodeURIComponent(record.tab)}` : ""),
  };
}

/**
 * Restored list values that are no longer among the filter's options are dropped silently. With
 * fewer than two property types the dropdown is hidden, so its remembered values go too. A type
 * list the server cut short may be missing a remembered type, so then types are kept as saved.
 */
export function dropStaleFilterValues(filters: PropertyFilters, options: PropertyFilterOptions): PropertyFilters {
  const types = options.propertyTypes.length >= 2 ? options.propertyTypes : [];
  const keepType = (values: string[]) => (options.propertyTypesTruncated ? values : keepKnown(values, types));
  return {
    ...filters,
    cities: keepKnown(filters.cities, options.cities),
    states: keepKnown(filters.states, options.states),
    ownershipEntities: keepKnown(filters.ownershipEntities, options.ownershipEntities),
    propertyTypes: keepType(filters.propertyTypes),
    excludedPropertyTypes: keepType(filters.excludedPropertyTypes),
    managementNames: keepKnown(filters.managementNames, options.managementNames),
  };
}

