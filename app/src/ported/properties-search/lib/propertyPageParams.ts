import type { PropertyFilters } from "./propertyFilters";
import type { PropertyTabId } from "./propertyTabs";

export const PROPERTY_PAGE_SIZE = 50;

export type PropertyPageTab = PropertyTabId | "all";

export interface PropertyPageQuery {
  tab: PropertyPageTab;
  sortKey: string;
  sortDir: "asc" | "desc";
  q: string;
  filters: PropertyFilters;
  cursor?: string | null;
}

const TABS = new Set<PropertyPageTab>(["all", "current", "acquisition", "disposition", "deadDeal"]);

export function readPropertyTab(search = ""): PropertyPageTab {
  const raw = new URLSearchParams(search).get("tab");
  if (raw && TABS.has(raw as PropertyPageTab)) return raw as PropertyPageTab;
  return "current";
}

export function propertyPageSearch(query: PropertyPageQuery): string {
  const params = new URLSearchParams();
  params.set("tab", query.tab);
  params.set("sort", query.sortKey || "name");
  params.set("dir", query.sortDir === "desc" ? "desc" : "asc");
  params.set("limit", String(PROPERTY_PAGE_SIZE));
  const q = query.q.trim();
  if (q) params.set("q", q);
  if (query.cursor) params.set("cursor", query.cursor);

  const filters = query.filters;
  const active =
    filters.cities.length > 0 ||
    filters.states.length > 0 ||
    filters.ownershipEntities.length > 0 ||
    filters.propertyTypes.length > 0 ||
    filters.excludedPropertyTypes.length > 0 ||
    filters.managementNames.length > 0 ||
    Boolean(filters.address.trim()) ||
    Boolean(filters.propertyNumber.trim()) ||
    Boolean(filters.propertyContact.trim()) ||
    filters.hasContact !== "any";
  if (active) params.set("filters", JSON.stringify(filters));
  return params.toString();
}
