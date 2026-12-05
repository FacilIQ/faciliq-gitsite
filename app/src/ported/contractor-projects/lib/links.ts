import { CLASSIC_ORIGIN } from "../../../lib/classic";

/*
 * GitSite port: a row's `viewUrl` is a classic editdatarecord.jsp link whose `_dest` points back at
 * the Maestro (the server built it for this request). The RFP entry has no SPA route, and every
 * write on it (bids, accept job, change orders, invoices, uploads) stays classic, so the link opens
 * on the classic site in a new tab with the return-target parameters removed.
 */

const RETURN_PARAMS = ["_dest", "_destId", "_postDestId"];

/** Absolute classic URL for a record link, without return targets; "" stays "". */
export function classicRecordUrl(href: string | null | undefined): string {
  const raw = href?.trim() ?? "";
  if (!raw) return "";
  try {
    const url = new URL(raw, CLASSIC_ORIGIN);
    for (const name of RETURN_PARAMS) url.searchParams.delete(name);
    const classic = new URL(CLASSIC_ORIGIN);
    // A link the server built on the request's (GitSite) host still belongs to the classic site.
    if (url.origin !== classic.origin && url.pathname.startsWith("/shared/")) {
      return classic.origin + url.pathname + url.search + url.hash;
    }
    return url.toString();
  } catch {
    return "";
  }
}

/** Opens a classic page in a new tab (row clicks). */
export function openClassic(url: string): void {
  if (url) window.open(url, "_blank", "noopener");
}
