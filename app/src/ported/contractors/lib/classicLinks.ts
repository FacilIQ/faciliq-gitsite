import { BASENAME } from "../../../lib/base";
import { CLASSIC_ORIGIN } from "../../../lib/classic";

/**
 * GitSite port: links the report server builds (viewUrl, inviteHref) are paths on the
 * classic Relate site; the invite page and CSV links open there, in a new tab. A contractor row
 * opens the SPA staff view (/contractors/<id>) instead; see setSpaNavigate.
 * An absolute http(s) URL is kept as sent; blank stays blank.
 */
export function classicUrl(href: string | null | undefined): string {
  const url = href?.trim() ?? "";
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return CLASSIC_ORIGIN + (url.startsWith("/") ? url : `/${url}`);
}

/** Opens a classic page in a new tab (row clicks). */
export function openClassic(href: string | null | undefined): void {
  const url = classicUrl(href);
  if (url) window.open(url, "_blank", "noopener");
}

type SpaNavigate = (path: string) => void;

let navigateImpl: SpaNavigate | null = null;

/** Set by the route wrapper so the table's click handlers can use the router. */
export function setSpaNavigate(fn: SpaNavigate | null): void {
  navigateImpl = fn;
}

/** Opens a router path (no basename) in the SPA. */
export function spaNavigate(path: string): void {
  if (!path) return;
  if (navigateImpl) navigateImpl(path);
  else window.location.assign(BASENAME + path);
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
