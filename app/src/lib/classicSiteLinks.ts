import { CLASSIC_ORIGIN } from './classic'
import { classicSiteId } from './platformPages'

/*
 * A classic page draws its site (FacilIQ's header, nav and styles) from the site named in its
 * address (`_a`). Opened without one, it uses whichever site the classic session saw last, often
 * the platform's plain template: no FacilIQ header, a cut-off left menu. Every classic page the
 * GitSite opens (report links, row clicks, menus) therefore gets `_a` added here, in one place,
 * rather than in each of the many link builders.
 */

/** The url with the classic site added, when it is a classic /shared/ page without one. */
export function withClassicSite(url: string): string {
  const site = classicSiteId()
  if (!site || !url) return url
  try {
    const u = new URL(url, location.href)
    if (u.origin !== new URL(CLASSIC_ORIGIN).origin || !u.pathname.startsWith('/shared/') || u.searchParams.has('_a')) return url
    u.searchParams.set('_a', site)
    return u.toString()
  } catch {
    return url
  }
}

function fixAnchor(e: Event): void {
  const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
  if (!a) return
  const fixed = withClassicSite(a.href)
  if (fixed !== a.href) a.href = fixed
}

/** Rewrites classic links as they are clicked (any button, or right-click "open in new tab") and in window.open. */
export function installClassicSiteLinks(): void {
  for (const type of ['click', 'auxclick', 'contextmenu']) document.addEventListener(type, fixAnchor, true)
  const open = window.open.bind(window)
  window.open = ((url?: string | URL, target?: string, features?: string) =>
    open(url == null ? url : withClassicSite(String(url)), target, features)) as typeof window.open
}
