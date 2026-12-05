import type { ProjectSource } from "../types";
import { BASENAME } from "../../../lib/base";

/*
 * GitSite port: the endpoint's `viewUrl` points at the Relate edit page
 * (/shared/relate/editdatarecord.jsp?...&_id2=<entryId>&_id=<propertyId>). Inside the SPA the
 * same record opens at /properties/<propertyId>/<form>/<entryId>. `viewUrl` itself is left as
 * the server sent it (CSV export and the emailed note link still carry it).
 */

const FORM_BY_SOURCE: Record<ProjectSource, string> = {
  capex: "projects",
  rm: "maintenanceReq",
};

function readIds(viewUrl: string | null | undefined): { propertyId: string; entryId: string } | null {
  const raw = viewUrl?.trim();
  if (!raw) return null;
  try {
    const params = new URL(raw, "https://spa.local").searchParams;
    const propertyId = params.get("_id")?.trim() ?? "";
    const entryId = params.get("_id2")?.trim() ?? "";
    return propertyId && entryId ? { propertyId, entryId } : null;
  } catch {
    return null;
  }
}

/** SPA path for a project row, or "" when the row has no usable link. */
export function spaProjectPath(row: { viewUrl?: string | null; source: ProjectSource }): string {
  const ids = readIds(row.viewUrl);
  const form = FORM_BY_SOURCE[row.source];
  if (!ids || !form) return "";
  return `/properties/${encodeURIComponent(ids.propertyId)}/${form}/${encodeURIComponent(ids.entryId)}`;
}

/** SPA path for a property link (recordsummary.jsp?_id=<propertyId>), or "" when not parseable. */
export function spaPropertyPath(viewUrl: string | null | undefined): string {
  const raw = viewUrl?.trim();
  if (!raw) return "";
  try {
    const id = new URL(raw, "https://spa.local").searchParams.get("_id")?.trim() ?? "";
    return id ? `/properties/${encodeURIComponent(id)}` : "";
  } catch {
    return "";
  }
}

type SpaNavigate = (path: string) => void;

let navigateImpl: SpaNavigate | null = null;

/** Set by the route wrapper so plain functions (column renderers) can use the router. */
export function setSpaNavigate(fn: SpaNavigate | null): void {
  navigateImpl = fn;
}

export function spaNavigate(path: string): void {
  if (!path) return;
  if (navigateImpl) navigateImpl(path);
  else window.location.assign(BASENAME + path);
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Strips any HTML from a description to plain text. DOMParser documents are inert (no scripts, no loads). */
export function htmlToText(value: string): string {
  if (!value || !/[<&]/.test(value)) return value;
  try {
    const doc = new DOMParser().parseFromString(value, "text/html");
    return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
  } catch {
    return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  }
}
