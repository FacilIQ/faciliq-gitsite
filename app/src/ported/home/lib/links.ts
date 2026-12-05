import { BASENAME } from "../../../lib/base";
import { CLASSIC_ORIGIN } from "../../../lib/classic";
import { ACTION_ITEMS_FORM } from "../../action-items/lib/spaLinks";
import { cardLink, type ResolvedLink } from "../../approvals/lib/spaLinks";
import type { ApprovalKind } from "../../approvals/lib/approvalCards";
import { classicUrl, entryLink, spaLink } from "../../incident-reports/lib/spaLinks";

/*
 * Links on the ported Home. Records are mapped per widget (the URL shape alone cannot tell a
 * property record from a contractor record), never by prefix:
 *   - project rows by source (CapEx -> projects, R&M -> maintenanceReq)
 *   - open incidents -> incidentReport
 *   - pending approvals by kind (approvals' cardLink); action items -> actionItemsForm
 *   - budget rows (recordsummary.jsp?_id=<property>) -> /properties/<id>
 *   - vendor rows and vendor approvals -> /contractors/<id> (by record id)
 *   - everything else -> the classic site, new tab
 * Rendered anchors carry `data-spa="<path>"` when the router should open them; the Home
 * route's click handler reads that (see mountHome / HomeRoute).
 */

export type HomeLink = ResolvedLink;

export const NO_LINK: HomeLink = { spa: false, href: "" };

const PROJECT_FORM = { capex: "projects", rm: "maintenanceReq" } as const;
const INCIDENT_FORM = "incidentReport";

export function projectLink(viewUrl: string | null | undefined, source: "capex" | "rm"): HomeLink {
  return entryLink(viewUrl, PROJECT_FORM[source] ?? PROJECT_FORM.capex) ?? NO_LINK;
}

export function incidentLink(url: string | null | undefined): HomeLink {
  return entryLink(url, INCIDENT_FORM) ?? NO_LINK;
}

export function pendingLink(kind: string, url: string | null | undefined): HomeLink {
  const spa = spaPathOf(url?.trim() ?? "");
  if (spa) return spaLink(spa);
  if (kind === "actionItem") return entryLink(url, ACTION_ITEMS_FORM) ?? NO_LINK;
  return cardLink(kind as ApprovalKind, url) ?? NO_LINK;
}

/** recordsummary.jsp?_id=<property record> -> the SPA property page. */
export function propertyLink(url: string | null | undefined): HomeLink {
  const raw = url?.trim() ?? "";
  if (!raw) return NO_LINK;
  try {
    const id = new URL(raw, "https://spa.local").searchParams.get("_id")?.trim() ?? "";
    if (id && /recordsummary\.jsp/i.test(raw)) return spaLink(`/properties/${encodeURIComponent(id)}`);
  } catch {
    // Not parseable: classic.
  }
  return { spa: false, href: classicUrl(raw) };
}

/** Any other server URL: an /spa/ path goes to the router, the rest to the classic site. */
export function genericLink(url: string | null | undefined): HomeLink {
  const raw = url?.trim() ?? "";
  if (!raw) return NO_LINK;
  const path = spaPathOf(raw);
  if (path) return spaLink(path);
  return { spa: false, href: classicUrl(raw) };
}

/** "/spa/capex?x=1" -> "/capex?x=1"; null when the href is not an SPA path. */
export function spaPathOf(href: string): string | null {
  if (href === "/spa" || href.startsWith("/spa/") || href.startsWith("/spa?")) return href.slice(4) || "/";
  if (BASENAME && BASENAME !== "/spa" && (href === BASENAME || href.startsWith(BASENAME + "/"))) {
    return href.slice(BASENAME.length) || "/";
  }
  return null;
}

/** `javascript:pleaseWait('/shared/...')` and friends: the quoted classic path, else null. */
export function classicPathFromScript(href: string): string | null {
  const m = /^javascript:[^'"]*['"]([^'"]+)['"]/i.exec(href.trim());
  return m && m[1].startsWith("/") && !m[1].startsWith("//") ? m[1] : null;
}

/** Attributes for an anchor (or a row with data-href) pointing at `link`. */
export function anchorAttrs(link: HomeLink): string {
  if (!link.href) return "";
  const href = escAttr(link.href);
  return link.spa ? ` href="${href}" data-spa="${escAttr(link.path)}"` : ` href="${href}" target="_blank" rel="noopener"`;
}

export function rowAttrs(link: HomeLink): string {
  if (!link.href) return "";
  return ` data-href="${escAttr(link.href)}"${link.spa ? ` data-spa="${escAttr(link.path)}"` : ""}`;
}

export function absoluteClassic(path: string): string {
  return CLASSIC_ORIGIN.replace(/\/$/, "") + (path.startsWith("/") ? path : `/${path}`);
}

function escAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
