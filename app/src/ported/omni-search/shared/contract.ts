export const DATA_ENDPOINT = "/b/faciliqOmniSearch";


export type SearchEntityType = "property" | "project" | "contractor";

/** The two project lists. A request may ask for one so the client can run both at once. */
export type ProjectSourceName = "capex" | "rm";
export const PROJECT_SOURCE_NAMES: ProjectSourceName[] = ["capex", "rm"];

export interface SearchRequestSearch {
  action: "search";
  q: string;
  types?: SearchEntityType[];
  limit?: number;
  /** Search only this project list. Omitted or unknown: both, Capex first. */
  projectSource?: ProjectSourceName;
  /**
   * Measurement knobs, honoured for super users only (ignored for everyone else):
   * `contractorStrategy` and `propertyStrategy` = "passes" run the old per-field queries,
   * `scopeStrategy` = "full" runs the old allow-list walk.
   */
  contractorStrategy?: "passes";
  propertyStrategy?: "passes";
  scopeStrategy?: "full";
}

export interface SearchRequestBootstrap {
  action: "bootstrap";
}

export type SearchRequest = SearchRequestSearch | SearchRequestBootstrap;

export interface SearchResultItem {
  id: string;
  type: SearchEntityType;
  title: string;
  subtitle: string;
  badge?: string;
  imageUrl?: string;
  url: string;
  /** GitSite port: which project list a project came from (set by useSearch), for its SPA route. */
  projectSource?: ProjectSourceName;
}

export interface SearchResultGroup {
  type: SearchEntityType;
  label: string;
  /** A floor when `hasMore` is true (the list shows "8+"); Projects stops counting past the limit. */
  total: number;
  hasMore: boolean;
  results: SearchResultItem[];
}

/** One contractor search pass: the field searched, how long it took, and how many new matches it added. */
export interface ContractorPassTiming {
  field: string;
  ms: number;
  added: number;
}

/** Server time per step, in ms. `scope` is the permission lookup. Added so slow searches can be measured. */
export interface SearchTimings {
  scope: number;
  property?: number;
  project?: number;
  contractor?: number;
  contractorPasses?: ContractorPassTiming[];
  total: number;
}

export interface SearchSuccessData {
  query: string;
  groups: SearchResultGroup[];
  timingMs?: SearchTimings;
}

export interface SearchSuccessResponse {
  status: "success";
  data: SearchSuccessData;
}

export interface SearchErrorResponse {
  status: "error";
  code: string;
  message: string;
  endpoint: typeof DATA_ENDPOINT;
}

export type SearchResponse = SearchSuccessResponse | SearchErrorResponse;

/** A one-character CONTAINS matches most of the org and scans everything, so wait for two. */
export const MIN_QUERY_LENGTH = 2;

/** Wait for a pause in typing; each search is a full server scan. */
export const SEARCH_DEBOUNCE_MS = 350;

export const DEFAULT_GROUP_LIMIT = 8;
export const MAX_GROUP_LIMIT = 25;

export const ENTITY_CHIPS: Array<{ type: SearchEntityType; label: string }> = [
  { type: "property", label: "Properties" },
  { type: "project", label: "Projects" },
  { type: "contractor", label: "Contractors" },
];

export const DEFAULT_SEARCH_TYPES: SearchEntityType[] = ENTITY_CHIPS.map((chip) => chip.type);
