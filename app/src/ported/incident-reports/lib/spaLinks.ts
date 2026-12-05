import { BASENAME } from "../../../lib/base";
import { CLASSIC_ORIGIN } from "../../../lib/classic";

/*
 * GitSite port: the server's `viewUrl` is `entry.viewUrl()`, a Relate record page whose query
 * carries `_id=<propertyRecordId>` and `_id2=<entryId>` (as in projects-search lib/spaLinks.ts).
 * Inside the SPA that entry opens at /properties/<propertyRecordId>/<form>/<entryId>. A url whose
 * ids cannot be read opens on the classic site in a new tab. `viewUrl` itself is left as the
 * server sent it; the CSV link column makes it absolute on the classic site.
 */

export type RecordLink =
  /** An SPA route: `href` carries the basename (new tab works), `path` goes to the router. */
  | { spa: true; path: string; href: string }
  /** A classic page, opened in a new tab. */
  | { spa: false; href: string };

/** SPA path for one entry of a property form. */
export function entryPath(propertyId: string, form: string, entryId: string): string {
  return `/properties/${encodeURIComponent(propertyId)}/${encodeURIComponent(form)}/${encodeURIComponent(entryId)}`;
}

export function spaLink(path: string): Extract<RecordLink, { spa: true }> {
  return { spa: true, path, href: BASENAME + path };
}

/** The link for an entry's `viewUrl`: SPA route when its ids are readable, else the classic page. Null when blank. */
export function entryLink(viewUrl: string | null | undefined, form: string): RecordLink | null {
  const raw = viewUrl?.trim();
  if (!raw) return null;
  try {
    const params = new URL(raw, "https://spa.local").searchParams;
    const propertyId = params.get("_id")?.trim() ?? "";
    const entryId = params.get("_id2")?.trim() ?? "";
    if (propertyId && entryId) return spaLink(entryPath(propertyId, form, entryId));
  } catch {
    // Not a parseable URL: fall through to the classic page.
  }
  return { spa: false, href: classicUrl(raw) };
}

/** Absolute classic-site URL for a server-relative Relate path; "" stays "". */
export function classicUrl(path: string | null | undefined): string {
  const raw = path?.trim() ?? "";
  if (!raw || /^https?:\/\//i.test(raw)) return raw;
  return CLASSIC_ORIGIN.replace(/\/$/, "") + (raw.startsWith("/") ? raw : `/${raw}`);
}

/** Opens a link: SPA routes through the router, classic pages in a new tab. */
export function openLink(link: RecordLink, navigate: (path: string) => void): void {
  if (link.spa) navigate(link.path);
  else window.open(link.href, "_blank", "noopener");
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
