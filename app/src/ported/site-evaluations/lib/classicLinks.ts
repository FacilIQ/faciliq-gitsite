import { CLASSIC_ORIGIN } from "../../../lib/classic";

/**
 * GitSite port: record links the report server builds (viewUrl, inviteHref) are paths on the
 * classic Relate site. They have no SPA route, so they open there, in a new tab.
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
