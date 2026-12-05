import { BASENAME } from "../../../lib/base";

/*
 * GitSite port: the endpoint's `viewUrl` is the Relate record summary
 * (recordsummary.jsp?_id=<propertyRecordId>). Inside the SPA the same property opens at
 * /properties/<propertyRecordId>. The row `id` is that record id; `viewUrl` is the fallback.
 */

/** Router path for a property row, or "" when the row has no usable id. */
export function spaPropertyPath(row: { id?: string | null; viewUrl?: string | null }): string {
  let id = String(row.id ?? "").trim();
  if (!id) {
    const raw = row.viewUrl?.trim();
    if (raw) {
      try {
        id = new URL(raw, "https://spa.local").searchParams.get("_id")?.trim() ?? "";
      } catch {
        id = "";
      }
    }
  }
  return id ? `/properties/${encodeURIComponent(id)}` : "";
}

/** Full href (with the /spa basename) so new-tab and copied links keep working. */
export function spaHref(path: string): string {
  return path ? BASENAME + path : "";
}

type SpaNavigate = (path: string, options?: { replace?: boolean }) => void;

let navigateImpl: SpaNavigate | null = null;

/** Set by the route wrapper so plain functions (column renderers) can use the router. */
export function setSpaNavigate(fn: SpaNavigate | null): void {
  navigateImpl = fn;
}

/** `path` is a router path (no basename). */
export function spaNavigate(path: string, options?: { replace?: boolean }): void {
  if (!path) return;
  if (navigateImpl) navigateImpl(path, options);
  else if (options?.replace) window.history.replaceState(window.history.state, "", BASENAME + path);
  else window.location.assign(BASENAME + path);
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
