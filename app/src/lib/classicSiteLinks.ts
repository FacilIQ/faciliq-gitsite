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

/** Hosts that serve this org's classic pages: the classic origin's, this GitSite's, and this one without "git". */
function classicHosts(): string[] {
  const here = location.host.toLowerCase()
  const hosts = [here]
  try { hosts.push(new URL(CLASSIC_ORIGIN).host.toLowerCase()) } catch { /* no classic origin yet */ }
  if (/^git[a-z0-9-]+\.bluestep\.net$/.test(here)) hosts.push(here.slice(3))
  return hosts
}

/** Paths that are platform pages or files (served on either host), not the classic site's own pages. */
const MOVABLE = /^\/(shared|files|download)\//
const SIGN_IN = /^\/shared\/login\//
/** Each org's classic site also answers on a FacilIQ vanity host (<name>.faciliq.net), which data and menus often link to. */
const VANITY = /^[a-z0-9-]+\.faciliq\.net$/

/**
 * A classic platform page's or file's url, moved to this host (with the classic site on a /shared/
 * page); anything else unchanged. The classic host's sign-in is separate from this one, so a link
 * left there asks for a second sign-in.
 */
export function withClassicSite(url: string): string {
  if (!url) return url
  try {
    const u = new URL(url, location.href)
    const host = u.host.toLowerCase()
    if (!/^https?:$/.test(u.protocol) || !(classicHosts().includes(host) || VANITY.test(host))) return url
    if (!MOVABLE.test(u.pathname) || SIGN_IN.test(u.pathname)) return url
    const site = classicSiteId()
    if (site && u.pathname.startsWith('/shared/') && !u.searchParams.has('_a')) u.searchParams.set('_a', site)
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
