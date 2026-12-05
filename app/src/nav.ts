import type { NavItem, Session } from './api'

/*
 * The left navigation. The Maestro may send `session.nav` (built server-side from the
 * caller's permissions); until it does, signed-in users get this static staff list.
 * Hiding an item is presentation only: the Maestro re-checks every call.
 */
export const STAFF_NAV: NavItem[] = [
  { id: 'home', label: 'Home', path: '/', icon: 'home' },
  { id: 'properties', label: 'Properties', path: '/properties', icon: 'building' },
  { id: 'capex', label: 'CapEx Projects', path: '/capex', icon: 'hammer' },
  { id: 'rm', label: 'R&M', path: '/rm', icon: 'wrench' },
  { id: 'approvals', label: 'Approvals', path: '/approvals', icon: 'check' },
  { id: 'contractors', label: 'Contractors', path: '/contractors', icon: 'users' },
  { id: 'incidents', label: 'Incidents', path: '/incidents', icon: 'alert' },
  { id: 'claims', label: 'Claims', path: '/claims', icon: 'shield' },
  { id: 'action-items', label: 'Action Items', path: '/action-items', icon: 'list' },
  { id: 'site-evaluations', label: 'Site Evaluations', path: '/site-evaluations', icon: 'clipboard' },
  { id: 'financial', label: 'Financial', path: '/financial', icon: 'dollar' },
  { id: 'reports', label: 'Reports', path: '/reports', icon: 'chart' },
  { id: 'settings', label: 'Settings', path: '/settings', icon: 'settings' },
]

/** Item ids shown only to top-level admins and supers. */
export const ADMIN_ONLY_IDS = new Set(['settings'])

export function isAdmin(session: Session | null | undefined): boolean {
  return !!(session?.isTopLevelAdmin || session?.isSuper)
}

/** The navigation this session sees: the server's list when sent, else the static fallback. */
export function navFor(session: Session | null | undefined): NavItem[] {
  if (session?.nav && session.nav.length > 0) return session.nav
  const admin = isAdmin(session)
  return STAFF_NAV.filter(item => admin || !ADMIN_ONLY_IDS.has(item.id))
}

/** Every item in a nav tree, depth first. */
export function flattenNav(items: NavItem[]): NavItem[] {
  const out: NavItem[] = []
  for (const item of items) {
    out.push(item)
    if (item.children?.length) out.push(...flattenNav(item.children))
  }
  return out
}
