import { BASENAME } from "../../../lib/base";
import { CLASSIC_ORIGIN } from "../../../lib/classic";
import type { ApprovalKind } from "./approvalCards";

/*
 * GitSite port: card links are the server's `entry.viewUrl()` (a Relate record page whose query
 * carries `_id=<recordId>` and `_id2=<entryId>`, sometimes `&_destId=`). Contractor-record pages
 * carry the same two params, so the form is decided by the approval kind, never by URL shape:
 * a kind whose card always points at one property form opens in the SPA at
 * /properties/<propertyRecordId>/<form>/<entryId>. Every other link (kinds whose entry may be a
 * project or an R&M request, contractor records, packets, photos and files) opens on the classic
 * site in a new tab.
 */

/** Property form the card's `href` points at, per kind. Missing = not known from the payload. */
const CARD_FORM: Partial<Record<ApprovalKind, string>> = {
  capex: "projects",
  nextYear: "projects",
  revenue: "projects",
  solar: "projects",
  pca: "projects",
  insurance: "projects",
  rm: "maintenanceReq",
  ir: "incidentReport",
  siteAudit: "siteAuditForm",
};

export type ResolvedLink =
  /** An SPA route: `href` carries the basename (new tab works), `path` goes to the router. */
  | { spa: true; path: string; href: string }
  /** A classic page, opened in a new tab. */
  | { spa: false; href: string };

/** Absolute classic-site URL for a server-relative Relate path; "" stays "". */
export function classicUrl(path: string | null | undefined): string {
  const raw = path?.trim() ?? "";
  if (!raw || /^(https?:)?\/\//i.test(raw) || /^(mailto|tel|data|blob):/i.test(raw)) return raw;
  return CLASSIC_ORIGIN.replace(/\/$/, "") + (raw.startsWith("/") ? raw : `/${raw}`);
}

/** The link for a card's own `href` on a page of this kind. */
export function cardLink(kind: ApprovalKind, url: string | null | undefined): ResolvedLink | null {
  const raw = url?.trim();
  if (!raw) return null;
  const form = CARD_FORM[kind];
  if (form) {
    try {
      const params = new URL(raw, "https://spa.local").searchParams;
      const recordId = params.get("_id")?.trim() ?? "";
      const entryId = params.get("_id2")?.trim() ?? "";
      if (recordId && entryId) {
        const path = `/properties/${encodeURIComponent(recordId)}/${form}/${encodeURIComponent(entryId)}`;
        return { spa: true, path, href: BASENAME + path };
      }
    } catch {
      // Not a parseable URL: fall through to the classic page.
    }
  }
  return { spa: false, href: classicUrl(raw) };
}

/** Secondary links (packet, photos, files): always the classic page. */
export function classicLink(url: string | null | undefined): ResolvedLink | null {
  const href = classicUrl(url);
  return href ? { spa: false, href } : null;
}

/** Opens a link: SPA routes through the router (or a new tab when asked), classic pages in a new tab. */
export function openLink(link: ResolvedLink, navigate: (path: string) => void, newTab = false): void {
  if (link.spa && !newTab) navigate(link.path);
  else window.open(link.href, "_blank", "noopener");
}

/** True for a plain left click with no modifier (new-tab clicks keep the browser default). */
export function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
