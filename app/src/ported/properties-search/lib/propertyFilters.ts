import type { PropertyTableRow } from "../types";
import { usableDisplayText } from "./displayText";

export type HasContactFilter = "any" | "with" | "without";

export interface PropertyFilters {
  cities: string[];
  states: string[];
  ownershipEntities: string[];
  propertyTypes: string[];
  excludedPropertyTypes: string[];
  managementNames: string[];
  address: string;
  propertyNumber: string;
  propertyContact: string;
  hasContact: HasContactFilter;
}

export const EMPTY_PROPERTY_FILTERS: PropertyFilters = {
  cities: [],
  states: [],
  ownershipEntities: [],
  propertyTypes: [],
  excludedPropertyTypes: [],
  managementNames: [],
  address: "",
  propertyNumber: "",
  propertyContact: "",
  hasContact: "any",
};

export interface PropertyFilterChip {
  id: string;
  label: string;
  onRemove: (filters: PropertyFilters) => PropertyFilters;
}

function includesTerm(value: string | null | undefined, term: string): boolean {
  return (value ?? "").toLowerCase().includes(term.toLowerCase());
}

/**
 * The Property type dropdown shows only when there is a choice to make: two or more types in
 * scope. It stays while a type filter is still set, so an active filter is never hidden, and
 * when the server's type list was cut short (`truncated`), so a large org never loses it.
 */
export function showPropertyTypeFilter(
  options: readonly string[],
  filters: PropertyFilters,
  truncated = false,
): boolean {
  return (
    truncated ||
    options.length >= 2 ||
    filters.propertyTypes.length > 0 ||
    filters.excludedPropertyTypes.length > 0
  );
}

export function applyPropertyFilters(
  rows: PropertyTableRow[],
  filters: PropertyFilters,
): PropertyTableRow[] {
  const addressTerm = filters.address.trim();
  const propertyNumberTerm = filters.propertyNumber.trim();
  const contactTerm = filters.propertyContact.trim();

  return rows.filter((row) => {
    const city = row.city?.trim() ?? "";
    const state = row.state?.trim() ?? "";
    const ownership = (row.ownershipEntityKey ?? row.ownershipEntity)?.trim() ?? "";
    const contact = row.propertyContact?.trim() ?? "";
    const management = Array.isArray(row.managementNames) ? row.managementNames : [];

    if (filters.cities.length > 0 && !filters.cities.includes(city)) return false;
    if (filters.states.length > 0 && !filters.states.includes(state)) return false;
    if (filters.ownershipEntities.length > 0 && !filters.ownershipEntities.includes(ownership)) {
      return false;
    }
    const propertyType = row.propertyType?.trim() ?? "";
    if (filters.propertyTypes.length > 0 && !filters.propertyTypes.includes(propertyType)) return false;
    if (filters.excludedPropertyTypes.includes(propertyType)) return false;
    if (
      filters.managementNames.length > 0 &&
      !filters.managementNames.some((name) => management.includes(name))
    ) {
      return false;
    }
    if (addressTerm && !includesTerm(row.address, addressTerm)) return false;
    if (propertyNumberTerm && !includesTerm(row.propertyNumber, propertyNumberTerm)) return false;
    if (contactTerm && !includesTerm(row.propertyContact, contactTerm)) return false;
    if (filters.hasContact === "with" && !contact) return false;
    if (filters.hasContact === "without" && contact) return false;
    return true;
  });
}

export function countActivePropertyFilters(filters: PropertyFilters): number {
  let count = 0;
  if (filters.cities.length > 0) count += 1;
  if (filters.states.length > 0) count += 1;
  if (filters.ownershipEntities.length > 0) count += 1;
  if (filters.propertyTypes.length > 0) count += 1;
  if (filters.excludedPropertyTypes.length > 0) count += 1;
  if (filters.managementNames.length > 0) count += 1;
  if (filters.address.trim()) count += 1;
  if (filters.propertyNumber.trim()) count += 1;
  if (filters.propertyContact.trim()) count += 1;
  if (filters.hasContact !== "any") count += 1;
  return count;
}

export function buildPropertyFilterChips(filters: PropertyFilters): PropertyFilterChip[] {
  const chips: PropertyFilterChip[] = [];

  if (filters.cities.length > 0) {
    const label =
      filters.cities.length === 1
        ? `City: ${filters.cities[0]}`
        : `City: ${filters.cities.slice(0, 2).join(", ")}${filters.cities.length > 2 ? ` +${filters.cities.length - 2}` : ""}`;
    chips.push({
      id: "cities",
      label,
      onRemove: (current) => ({ ...current, cities: [] }),
    });
  }

  if (filters.states.length > 0) {
    const label =
      filters.states.length === 1
        ? `State: ${filters.states[0]}`
        : `State: ${filters.states.slice(0, 2).join(", ")}${filters.states.length > 2 ? ` +${filters.states.length - 2}` : ""}`;
    chips.push({
      id: "states",
      label,
      onRemove: (current) => ({ ...current, states: [] }),
    });
  }

  if (filters.ownershipEntities.length > 0) {
    const label =
      filters.ownershipEntities.length === 1
        ? `Ownership: ${filters.ownershipEntities[0]}`
        : `Ownership: ${filters.ownershipEntities.slice(0, 2).join(", ")}${filters.ownershipEntities.length > 2 ? ` +${filters.ownershipEntities.length - 2}` : ""}`;
    chips.push({
      id: "ownershipEntities",
      label,
      onRemove: (current) => ({ ...current, ownershipEntities: [] }),
    });
  }

  if (filters.propertyTypes.length > 0) {
    chips.push({
      id: "propertyTypes",
      label: `Property type: ${filters.propertyTypes.join(", ")}`,
      onRemove: (current) => ({ ...current, propertyTypes: [] }),
    });
  }

  if (filters.excludedPropertyTypes.length > 0) {
    chips.push({
      id: "excludedPropertyTypes",
      label: `Property type: not ${filters.excludedPropertyTypes.join(", ")}`,
      onRemove: (current) => ({ ...current, excludedPropertyTypes: [] }),
    });
  }

  if (filters.managementNames.length > 0) {
    const label =
      filters.managementNames.length === 1
        ? `Management: ${filters.managementNames[0]}`
        : `Management: ${filters.managementNames.slice(0, 2).join(", ")}${filters.managementNames.length > 2 ? ` +${filters.managementNames.length - 2}` : ""}`;
    chips.push({
      id: "managementNames",
      label,
      onRemove: (current) => ({ ...current, managementNames: [] }),
    });
  }

  if (filters.address.trim()) {
    chips.push({
      id: "address",
      label: `Address: ${filters.address.trim()}`,
      onRemove: (current) => ({ ...current, address: "" }),
    });
  }

  if (filters.propertyNumber.trim()) {
    chips.push({
      id: "propertyNumber",
      label: `Property #: ${filters.propertyNumber.trim()}`,
      onRemove: (current) => ({ ...current, propertyNumber: "" }),
    });
  }

  if (filters.propertyContact.trim()) {
    chips.push({
      id: "propertyContact",
      label: `Contact: ${filters.propertyContact.trim()}`,
      onRemove: (current) => ({ ...current, propertyContact: "" }),
    });
  }

  if (filters.hasContact === "with") {
    chips.push({
      id: "hasContact",
      label: "Has contact: With contact",
      onRemove: (current) => ({ ...current, hasContact: "any" }),
    });
  }

  if (filters.hasContact === "without") {
    chips.push({
      id: "hasContact",
      label: "Has contact: Without contact",
      onRemove: (current) => ({ ...current, hasContact: "any" }),
    });
  }

  return chips;
}

export function collectFilterOptions(
  rows: PropertyTableRow[],
): {
  cities: string[];
  states: string[];
  ownershipEntities: string[];
  propertyTypes: string[];
  managementNames: string[];
} {
  const cities = new Set<string>();
  const states = new Set<string>();
  const ownershipEntities = new Set<string>();
  const propertyTypes = new Set<string>();
  const managementNames = new Set<string>();

  for (const row of rows) {
    const city = row.city?.trim();
    const state = row.state?.trim();
    const ownership = (row.ownershipEntityKey ?? row.ownershipEntity)?.trim();
    if (city) cities.add(city);
    if (state) states.add(state);
    if (usableDisplayText(ownership)) ownershipEntities.add(ownership);
    const propertyType = row.propertyType?.trim();
    if (usableDisplayText(propertyType)) propertyTypes.add(propertyType);
    const names = Array.isArray(row.managementNames) ? row.managementNames : [];
    for (const name of names) {
      const trimmed = name?.trim();
      if (usableDisplayText(trimmed)) managementNames.add(trimmed);
    }
  }

  return {
    cities: [...cities].sort((a, b) => a.localeCompare(b)),
    states: [...states].sort((a, b) => a.localeCompare(b)),
    ownershipEntities: [...ownershipEntities].sort((a, b) => a.localeCompare(b)),
    propertyTypes: [...propertyTypes].sort((a, b) => a.localeCompare(b)),
    managementNames: [...managementNames].sort((a, b) => a.localeCompare(b)),
  };
}
