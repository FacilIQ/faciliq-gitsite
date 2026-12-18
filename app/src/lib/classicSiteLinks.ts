import { CLASSIC_ORIGIN } from './classic'
import { classicSiteId } from './platformPages'

/*
 * Classic /shared/ pages open on this (GitSite) host, as the record page's History / Print links do:
 * the GitSite sign-in carries over there. On the classic host the session is separate, and can sit
 * on another site, so the platform asks for a second sign-in and then lands on an empty page.
 *
 * A classic page draws its site (FacilIQ's header, nav and styles) from the site named in its
 * address (`_a`). Opened without one, it uses whichever site the classic session saw last, often
 * the platform's plain template: no FacilIQ header, a cut-off left menu. Every classic page the
 * GitSite opens (report links, row clicks, menus) therefore gets `_a` added here, in one place,
 * rather than in each of the many link builders.
 */

/** A classic /shared/ page's url, moved to this host with the classic site added; anything else unchanged. */
export function withClassicSite(url: string): string {
  const site = classicSiteId()
  if (!site || !url) return url
  try {
    const u = new URL(url, location.href)
    const ours = u.origin === location.origin || u.origin === new URL(CLASSIC_ORIGIN).origin
    if (!ours || !u.pathname.startsWith('/shared/') || u.pathname.startsWith('/shared/login/')) return url
    if (!u.searchParams.has('_a')) u.searchParams.set('_a', site)
    const moved = location.origin + u.pathname + u.search + u.hash
    return moved === url ? url : moved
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
