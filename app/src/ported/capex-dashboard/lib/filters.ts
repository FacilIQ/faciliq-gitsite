/*
 * The dashboard's filters live in the SPA URL (/dashboards/capex?qid=...&status=...), with the same
 * names the classic page uses, and are passed through to the Maestro, which hands them to the
 * page's own server code. Ported from capex-dashboard/static/script.ts.
 *
 * The date range is not a URL filter: the server reads it from the user's saved settings, so
 * Apply saves it first (/b/reportsEndpoint setCapexDash), as the classic page does. Saved searches
 * and the last search also live there (listSearches, saveSearch, deleteSearch, setLastSearch,
 * getLastSearch). Those are the classic endpoint's own GET actions.
 */

/** URL params the dashboard's server code reads. */
export const SERVER_PARAMS = ["qid", "ownershipEntity", "nameSearchParam", "status", "type", "searchFields", "searchValues"] as const;

export interface DashConfig {
  qid: string;
  ownershipEntity: string;
  nameSearchParam: string;
  type: string;
  status: string;
  searchFields: string;
  searchValues: string;
  minDate: string;
  maxDate: string;
}

/** The params to send to the Maestro (only the ones the page reads). */
export function serverParams(search: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of SERVER_PARAMS) {
    const v = search.get(key);
    if (v) out[key] = v;
  }
  return out;
}

export function captureConfig(root: ParentNode): DashConfig {
  const value = (sel: string) => (root.querySelector(sel) as HTMLInputElement | HTMLSelectElement | null)?.value ?? "";
  const checked = (name: string) =>
    Array.from(root.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)).map((el) => el.value);
  const fields: string[] = [];
  const values: string[] = [];
  root.querySelectorAll(".search-row").forEach((row) => {
    const f = (row.querySelector(".search-field-select") as HTMLSelectElement | null)?.value ?? "";
    const v = ((row.querySelector(".search-value-input") as HTMLInputElement | null)?.value ?? "").trim();
    if (f && v) {
      fields.push(f);
      values.push(v);
    }
  });
  return {
    qid: value("#locationSelect"),
    ownershipEntity: value("#ownershipSelect"),
    nameSearchParam: value("#userSelect"),
    type: checked("typeFilter").join(","),
    status: checked("status").join(","),
    searchFields: fields.join("|"),
    searchValues: values.join("|"),
    minDate: value("#minDate"),
    maxDate: value("#maxDate"),
  };
}

/** The URL search for a config (classic buildUrlFromConfig), keeping unrelated params. */
export function searchFromConfig(config: DashConfig, current: URLSearchParams, markApplied: boolean): URLSearchParams {
  const p = new URLSearchParams(current);
  const set = (k: string, v: string) => (v ? p.set(k, v) : p.delete(k));
  if (config.ownershipEntity) {
    p.set("ownershipEntity", config.ownershipEntity);
    p.delete("qid");
  } else {
    p.delete("ownershipEntity");
    set("qid", config.qid);
  }
  set("nameSearchParam", config.nameSearchParam);
  set("status", config.status);
  set("type", config.type);
  if (config.searchFields && config.searchValues) {
    p.set("searchFields", config.searchFields);
    p.set("searchValues", config.searchValues);
  } else {
    p.delete("searchFields");
    p.delete("searchValues");
  }
  if (markApplied) p.set("applied", "1");
  else p.delete("applied");
  return p;
}

/** A chip's remove button (classic removeDashFilter). */
export function removeFilter(current: URLSearchParams, param: string, value?: string): URLSearchParams {
  const p = new URLSearchParams(current);
  if (param === "searchFields") {
    const [field, val] = String(value ?? "").split("::");
    const fields = (p.get("searchFields") || "").split("|").filter(Boolean);
    const values = (p.get("searchValues") || "").split("|").filter(Boolean);
    const idx = fields.findIndex((f, i) => f === field && values[i] === val);
    if (idx > -1) {
      fields.splice(idx, 1);
      values.splice(idx, 1);
    }
    if (fields.length) {
      p.set("searchFields", fields.join("|"));
      p.set("searchValues", values.join("|"));
    } else {
      p.delete("searchFields");
      p.delete("searchValues");
    }
  } else if (value === undefined) {
    p.delete(param);
  } else {
    const rest = (p.get(param) || "").split(",").filter((v) => v && v !== value);
    if (rest.length) p.set(param, rest.join(","));
    else p.delete(param);
  }
  p.set("applied", "1");
  return p;
}

/** A unit, "myPropertiesOnly" or "userProfile_<id>" (classic showUnit). */
export function withUnit(current: URLSearchParams, unitId: string): URLSearchParams {
  const p = new URLSearchParams(current);
  p.set("qid", unitId);
  p.delete("ownershipEntity");
  p.set("applied", "1");
  return p;
}

/** An asset slice (classic selectAsset): the Asset search field, replacing an earlier one. */
export function withAsset(current: URLSearchParams, assetLabel: string): URLSearchParams {
  const p = new URLSearchParams(current);
  const fields = (p.get("searchFields") || "").split("|").filter(Boolean);
  const values = (p.get("searchValues") || "").split("|").filter(Boolean);
  const idx = fields.findIndex((f) => f === "asset");
  if (idx > -1) values[idx] = assetLabel;
  else {
    fields.push("asset");
    values.push(assetLabel);
  }
  p.set("searchFields", fields.join("|"));
  p.set("searchValues", values.join("|"));
  p.set("applied", "1");
  return p;
}

/**
 * A Projects bar → the SPA CapEx list filtered to that bucket's statuses (Aggregation.ts buckets;
 * Remaining's "no status" rows cannot be named in a filter). The dashboard's type filter carries over.
 */
const BUCKET_STATUSES: Record<string, string[]> = {
  Approved: ["approved"],
  Contracted: ["contractSent", "assignmentSent", "bidAwarded", "assigned", "jobDone"],
  Completed: ["complete", "invoiced", "paid"],
  Remaining: ["proposed", "submitted", "outToBid"],
};
export function capexListPath(bucketLabel: string, current: URLSearchParams): string | null {
  const statuses = BUCKET_STATUSES[bucketLabel];
  if (!statuses) return null;
  const p = new URLSearchParams();
  for (const s of statuses) p.append("status", s);
  for (const t of (current.get("type") || "").split(",").filter(Boolean)) p.append("type", t);
  return `/capex?${p.toString()}`;
}

// ------------------------------------------------------------------ /b/reportsEndpoint

function reportsEndpoint(action: string, params: Record<string, string> = {}, typed = true): Promise<string> {
  const qp = new URLSearchParams({ action, ...(typed ? { reportType: "capex" } : {}), ...params });
  return fetch(`/b/reportsEndpoint?${qp.toString()}`, { credentials: "same-origin" }).then((r) => {
    if (!r.ok) throw new Error(`reportsEndpoint ${action}: HTTP ${r.status}`);
    return r.text();
  });
}

export function persistDateRange(minDate: string, maxDate: string): Promise<unknown> {
  return reportsEndpoint("setCapexDash", { minDateVal: minDate || "", maxDateVal: maxDate || "" }, false);
}

export function persistLastSearch(config: DashConfig): Promise<unknown> {
  return reportsEndpoint("setLastSearch", { config: JSON.stringify(config) }).catch(() => undefined);
}

export async function getLastSearch(): Promise<DashConfig | null> {
  try {
    const text = await reportsEndpoint("getLastSearch");
    return text ? (JSON.parse(text) as DashConfig) : null;
  } catch {
    return null;
  }
}

export interface SavedSearch {
  name: string;
  config: string;
}

function parseList(text: string): SavedSearch[] {
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.filter((x) => x && typeof x.name === "string") : [];
  } catch {
    return [];
  }
}

export async function listSearches(): Promise<SavedSearch[]> {
  try {
    return parseList(await reportsEndpoint("listSearches"));
  } catch {
    return [];
  }
}

export async function saveSearch(name: string, config: DashConfig): Promise<SavedSearch[]> {
  return parseList(await reportsEndpoint("saveSearch", { name, config: JSON.stringify(config) }));
}

export async function deleteSearch(name: string): Promise<SavedSearch[]> {
  return parseList(await reportsEndpoint("deleteSearch", { name }));
}
