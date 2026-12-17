import type { Property, TabCountsPayload } from "../types";
import { propertyPageSearch, type PropertyPageQuery } from "./propertyPageParams";

/*
 * GitSite port: every call is a same-origin GET to /b/propertiesSearch (read-only). The SPA has
 * no server-rendered #ap-data payload; the route mounts the deferred shell and pages from here.
 */

const DEFAULT_ENDPOINT = "/b/propertiesSearch";

/** A non-2xx response; `status` lets the route show a no-access state for 401/403. */
export class EndpointError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "EndpointError";
    this.status = status;
  }
}

export function isAccessDenied(error: unknown): boolean {
  return error instanceof EndpointError && (error.status === 401 || error.status === 403);
}

function readDataEndpoint(): string {
  const root = document.querySelector('#ap-root[data-app="properties-search"]');
  const fromDom = root?.getAttribute("data-endpoint")?.trim();
  return fromDom || DEFAULT_ENDPOINT;
}

function endpointUrl(search: string): string {
  const base = readDataEndpoint();
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}${search}`;
}

async function getJson<T>(url: string, label: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    signal,
  });
  const text = await response.text();
  const trimmed = text.trim();
  if (response.status === 401 || response.status === 403) {
    throw new EndpointError(`${label} was refused (${response.status}). You may need to sign in again.`, response.status);
  }

  let parsed: unknown;
  let parseFailed = false;
  if (trimmed) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      parseFailed = true;
    }
  }

  if (!response.ok) {
    const fromBody =
      parsed && typeof parsed === "object" && typeof (parsed as { error?: unknown }).error === "string"
        ? String((parsed as { error: string }).error).trim()
        : "";
    throw new EndpointError(fromBody || `${label} failed (${response.status})`, response.status);
  }
  if (!trimmed) {
    throw new Error(`${label} returned an empty response.`);
  }
  if (parseFailed) {
    // A 200 HTML page instead of JSON is the platform's sign-in page: treat it as signed out.
    if (trimmed.startsWith("<")) {
      throw new EndpointError(`${label} returned a sign-in page. Sign in again and reload.`, 401);
    }
    throw new Error(`Could not parse ${label} response.`);
  }
  return parsed as T;
}

export async function fetchTabCounts(signal?: AbortSignal): Promise<TabCountsPayload> {
  const payload = await getJson<TabCountsPayload>(endpointUrl("summary=1"), "Properties counts request", signal);
  if (!payload.tabCounts || typeof payload.tabCounts !== "object") {
    throw new Error("Invalid properties counts payload.");
  }
  return payload;
}

export interface PropertyPagePayload {
  properties: Property[];
  hasMore?: boolean;
  cursor?: string | null;
  error?: string | null;
}

export interface PropertyFilterOptions {
  cities: string[];
  states: string[];
  ownershipEntities: string[];
  propertyTypes: string[];
  /** The server's type pass hit its cap: some types may be missing, so nothing is hidden or pruned. */
  propertyTypesTruncated?: boolean;
  managementNames: string[];
  error?: string | null;
}

export async function fetchPropertyPage(
  query: PropertyPageQuery,
  signal?: AbortSignal,
): Promise<PropertyPagePayload> {
  const payload = await getJson<PropertyPagePayload>(
    endpointUrl(propertyPageSearch(query)),
    "Properties page request",
    signal,
  );
  if (!Array.isArray(payload.properties)) {
    throw new Error(payload.error || "Invalid properties page.");
  }
  return payload;
}

export async function fetchPropertyOptions(
  tab: string,
  signal?: AbortSignal,
): Promise<PropertyFilterOptions> {
  const payload = await getJson<PropertyFilterOptions>(
    endpointUrl(`options=1&tab=${encodeURIComponent(tab)}`),
    "Properties filter options request",
    signal,
  );
  return {
    cities: payload.cities ?? [],
    states: payload.states ?? [],
    ownershipEntities: payload.ownershipEntities ?? [],
    propertyTypes: payload.propertyTypes ?? [],
    propertyTypesTruncated: payload.propertyTypesTruncated === true,
    managementNames: payload.managementNames ?? [],
    error: payload.error ?? null,
  };
}
