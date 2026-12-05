import type { NavItem, Session } from './api'
import { contractorProjectsPath } from './lib/contractorCompany'

/*
 * The left navigation. The Maestro may send `session.nav` (built server-side from the
 * caller's permissions); until it does, signed-in users get this static staff list.
 * Hiding an item is presentation only: the Maestro re-checks every call.
 */
export const STAFF_NAV: NavItem[] = [
  { id: 'home', label: 'Home', path: '/', icon: 'home' },
  { id: 'properties', label: 'Properties', path: '/properties', icon: 'building' },
  { id: 'capex', label: 'CapEx Projects', path: '/capex', icon: 'hammer' },
  { id: 'capex-dashboard', label: 'CapEx Dashboard', path: '/dashboards/capex', icon: 'chart' },
  { id: 'rm-dashboard', label: 'R&M Dashboard', path: '/dashboards/rm', icon: 'chart' },
  { id: 'incidents-dashboard', label: 'Incidents Dashboard', path: '/dashboards/incidents', icon: 'chart' },
  { id: 'evaluations-dashboard', label: 'Evaluations Dashboard', path: '/dashboards/evaluations', icon: 'chart' },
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

/** A contractor contact: the server said so. An absent audience stays staff. */
export function isContractor(session: Session | null | undefined): boolean {
  return session?.audience === 'contractor'
}

/** Contractor navigation: Home, plus Projects and Company info for the company they last opened (when known). */
export function contractorNav(companyId: string): NavItem[] {
  const items: NavItem[] = [{ id: 'home', label: 'Home', path: '/', icon: 'home' }]
  if (companyId) items.push({ id: 'contractor-projects', label: 'Projects', path: contractorProjectsPath(companyId), icon: 'hammer' })
  if (companyId) items.push({ id: 'contractor-info', label: 'Company info', path: `/contractor/${encodeURIComponent(companyId)}/info`, icon: 'building' })
  return items
}

/** The navigation this session sees: the server's list when sent, else the static fallback. */
export function navFor(session: Session | null | undefined, companyId = ''): NavItem[] {
  // Contractors never see the staff list, whatever else the session carries.
  if (isContractor(session)) return contractorNav(companyId)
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
