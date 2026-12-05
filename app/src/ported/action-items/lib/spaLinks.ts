import { BASENAME } from "../../../lib/base";
import { CLASSIC_ORIGIN } from "../../../lib/classic";

/*
 * GitSite port: each item's `url` is the server's `entry.viewUrl()` (a Relate record page whose
 * query carries `_id=<propertyRecordId>` and `_id2=<entryId>`). Inside the SPA the same entry opens
 * at /properties/<propertyRecordId>/actionItemsForm/<entryId>. When the ids cannot be read, the
 * link falls back to the classic page in a new tab. `url` itself is left as the server sent it
 * (the CSV/XLSX export's Link column still carries it).
 */

/** The Action Items form's variable name (FID) on the property record; server reads `record.forms.actionItemsForm`. */
export const ACTION_ITEMS_FORM = "actionItemsForm";

export interface ItemLink {
  href: string;
  /** True for an SPA route (router navigation); false for a classic page (new tab). */
  spa: boolean;
}

/** SPA route for an item's record page, else the classic page. Null when the item has no url. */
export function itemLink(url: string | null | undefined): ItemLink | null {
  const raw = url?.trim();
  if (!raw) return null;
  try {
    const params = new URL(raw, "https://spa.local").searchParams;
    const propertyId = params.get("_id")?.trim() ?? "";
    const entryId = params.get("_id2")?.trim() ?? "";
    if (propertyId && entryId) {
      return {
        href: `/properties/${encodeURIComponent(propertyId)}/${ACTION_ITEMS_FORM}/${encodeURIComponent(entryId)}`,
        spa: true,
      };
    }
  } catch {
    // Not a parseable URL: fall through to the classic page.
  }
  return { href: classicUrl(raw), spa: false };
}

/** Absolute classic-site URL for a server-relative Relate path. */
export function classicUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return CLASSIC_ORIGIN.replace(/\/$/, "") + (path.startsWith("/") ? path : `/${path}`);
}

type SpaNavigate = (path: string) => void;

let navigateImpl: SpaNavigate | null = null;

/** Set by the route wrapper so plain handlers (row clicks) can use the router. */
export function setSpaNavigate(fn: SpaNavigate | null): void {
  navigateImpl = fn;
}

/** Opens a link: SPA routes through the router, classic pages in a new tab. */
export function openItemLink(link: ItemLink): void {
  if (!link.spa) {
    window.open(link.href, "_blank", "noopener");
    return;
  }
  if (navigateImpl) navigateImpl(link.href);
  else window.location.assign(BASENAME + link.href);
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
