import type { DashboardSpec, ServerParam } from "../spec";

/*
 * A dashboard's filters live in the SPA URL (/dashboards/<name>?qid=...&status=...), with the same
 * names the classic page uses, and are passed through to the Maestro, which hands them to the
 * page's own server code. Ported from the classic dashboards' client scripts (capex-dashboard,
 * rm-dashboard, ir-dashboard).
 *
 * The date range is not a URL filter: the server reads it from the user's saved settings, so
 * Apply saves it first (/b/reportsEndpoint, spec.dateAction), as the classic page does. Saved
 * searches and the last search also live there (listSearches, saveSearch, deleteSearch,
 * setLastSearch, getLastSearch). Those are the classic endpoint's own GET actions.
 */

/** A saved-search config: the dashboard's server params plus minDate / maxDate. */
export type DashConfig = Partial<Record<ServerParam | "minDate" | "maxDate", string>>;

/** Config keys in the classic captureCurrentConfig order. */
const CONFIG_ORDER: ServerParam[] = ["auditType", "evalMonth", "qid", "ownershipEntity", "nameSearchParam", "type", "ptypes", "status", "searchFields", "searchValues", "priority"];

/** Filters set from one plain param (the rest are qid/ownershipEntity and the search pairs). */
const PLAIN_PARAMS: ServerParam[] = ["nameSearchParam", "status", "type", "ptypes", "priority", "auditType", "evalMonth"];

/** The params to send to the Maestro (only the ones the page reads). */
export function serverParams(spec: DashboardSpec, search: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of spec.serverParams) {
    const v = search.get(key);
    if (v) out[key] = v;
  }
  return out;
}

export function captureConfig(spec: DashboardSpec, root: ParentNode): DashConfig {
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
  const all: Record<ServerParam, string> = {
    qid: value("#locationSelect"),
    ownershipEntity: value("#ownershipSelect"),
    nameSearchParam: value("#userSelect"),
    type: checked("typeFilter").join(","),
    // '|' as classic: a property type name may hold a comma.
    ptypes: checked("ptypeFilter").join("|"),
    status: checked("status").join(","),
    searchFields: fields.join("|"),
    searchValues: values.join("|"),
    priority: value("#prioritySelect"),
    auditType: value("#auditTypeSelect"),
    evalMonth: value("#evalMonthSelect"),
  };
  const config: DashConfig = {};
  for (const key of CONFIG_ORDER) if (spec.serverParams.includes(key)) config[key] = all[key];
  config.minDate = value("#minDate");
  config.maxDate = value("#maxDate");
  return config;
}

/** The URL search for a config (classic buildUrlFromConfig), keeping unrelated params. */
export function searchFromConfig(spec: DashboardSpec, config: DashConfig, current: URLSearchParams, markApplied: boolean): URLSearchParams {
  const p = new URLSearchParams(current);
  const set = (k: string, v: string | undefined) => (v ? p.set(k, v) : p.delete(k));
  if (config.ownershipEntity) {
    p.set("ownershipEntity", config.ownershipEntity);
    p.delete("qid");
  } else {
    p.delete("ownershipEntity");
    set("qid", config.qid);
  }
  for (const key of PLAIN_PARAMS) if (spec.serverParams.includes(key)) set(key, config[key]);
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
    const sep = param === "ptypes" ? "|" : ","; // property type names may hold a comma
    const rest = (p.get(param) || "").split(sep).filter((v) => v && v !== value);
    if (rest.length) p.set(param, rest.join(sep));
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

// ------------------------------------------------------------------ /b/reportsEndpoint

function reportsEndpoint(spec: DashboardSpec, action: string, params: Record<string, string> = {}, typed = true): Promise<string> {
  const qp = new URLSearchParams({ action, ...(typed ? { reportType: spec.reportType } : {}), ...params });
  return fetch(`/b/reportsEndpoint?${qp.toString()}`, { credentials: "same-origin" }).then((r) => {
    if (!r.ok) throw new Error(`reportsEndpoint ${action}: HTTP ${r.status}`);
    return r.text();
  });
}

export function persistDateRange(spec: DashboardSpec, minDate: string, maxDate: string): Promise<unknown> {
  return reportsEndpoint(spec, spec.dateAction, { minDateVal: minDate || "", maxDateVal: maxDate || "" }, false);
}

export function persistLastSearch(spec: DashboardSpec, config: DashConfig): Promise<unknown> {
  return reportsEndpoint(spec, "setLastSearch", { config: JSON.stringify(config) }).catch(() => undefined);
}

export async function getLastSearch(spec: DashboardSpec): Promise<DashConfig | null> {
  try {
    const text = await reportsEndpoint(spec, "getLastSearch");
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

export async function listSearches(spec: DashboardSpec): Promise<SavedSearch[]> {
  try {
    return parseList(await reportsEndpoint(spec, "listSearches"));
  } catch {
    return [];
  }
}

export async function saveSearch(spec: DashboardSpec, name: string, config: DashConfig): Promise<SavedSearch[]> {
  return parseList(await reportsEndpoint(spec, "saveSearch", { name, config: JSON.stringify(config) }));
}

export async function deleteSearch(spec: DashboardSpec, name: string): Promise<SavedSearch[]> {
  return parseList(await reportsEndpoint(spec, "deleteSearch", { name }));
}
