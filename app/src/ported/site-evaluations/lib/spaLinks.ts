import { BASENAME } from "../../../lib/base";
import type { SiteEvalRow } from "../types";

/*
 * GitSite port: a row's `viewUrl` is the Relate edit page of the Site Evaluation entry
 * (/shared/relate/editdatarecord.jsp?...&_id2=<entryId>&_id=<propertyRecordId>). The SPA opens
 * the same entry at /properties/<propertyRecordId>/siteAuditForm/<entryId>. When the URL cannot
 * be read, the link falls back to the classic site (see classicLinks.ts).
 */

const FORM = "siteAuditForm";

/** Router path for an evaluation, or "" when the row's link has no property/entry ids. */
export function spaEvaluationPath(row: Pick<SiteEvalRow, "viewUrl" | "id">): string {
  const raw = row.viewUrl?.trim();
  if (!raw) return "";
  try {
    const params = new URL(raw, "https://spa.local").searchParams;
    const propertyId = params.get("_id")?.trim() ?? "";
    const entryId = params.get("_id2")?.trim() || row.id?.trim() || "";
    if (!propertyId || !entryId) return "";
    return `/properties/${encodeURIComponent(propertyId)}/${FORM}/${encodeURIComponent(entryId)}`;
  } catch {
    return "";
  }
}

/** The href for a router path (with the /spa base), so new-tab clicks land on the SPA. */
export function spaHref(path: string): string {
  return BASENAME + path;
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

type SpaNavigate = (path: string) => void;

let navigateImpl: SpaNavigate | null = null;

/** Set by the route wrapper so the column renderers can use the router. */
export function setSpaNavigate(fn: SpaNavigate | null): void {
  navigateImpl = fn;
}

export function spaNavigate(path: string): void {
  if (!path) return;
  if (navigateImpl) navigateImpl(path);
  else window.location.assign(spaHref(path));
}
