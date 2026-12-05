import { CLASSIC_ORIGIN } from "../../../lib/classic";

/*
 * Entry and document links the report server builds are paths on the classic site; they open
 * there, in a new tab. The server adds `_dest` (where the classic page returns after a save),
 * built from the request URL, which here is the Maestro call: it is dropped, so the classic
 * page uses its own default.
 */
export function classicUrl(href: string | null | undefined): string {
  let url = href?.trim() ?? "";
  if (!url) return "";
  url = url.replace(/([?&])_dest=[^&#]*(&?)/g, (_m, lead: string, trail: string) => (trail ? lead : "")).replace(/[?&]$/, "");
  if (/^https?:\/\//i.test(url)) return url;
  return CLASSIC_ORIGIN + (url.startsWith("/") ? url : `/${url}`);
}

export function openClassic(href: string | null | undefined): void {
  const url = classicUrl(href);
  if (url) window.open(url, "_blank", "noopener");
}
