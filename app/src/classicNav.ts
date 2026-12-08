import type { CatalogItem } from './routes/settings/SettingsPages'

/*
 * The classic manage site's main menu, in classic's order, with the same dropdowns. Each item
 * opens the SPA page that replaced it; a child with `href` opens the classic page in a new tab.
 * Hiding an item is presentation only: the Maestro re-checks every call.
 */
export interface MenuItem {
  id: string
  label: string
  /** SPA route. */
  path?: string
  /** Classic page (absolute URL), opened in a new tab. */
  href?: string
  children?: MenuItem[]
  /** SPA paths that also mark this top-level item active. */
  match?: string[]
}

const DASHBOARDS: Array<MenuItem & { name: string }> = [
  { id: 'dash-evaluations', name: 'evaluations', label: 'Evaluations Dashboard', path: '/dashboards/evaluations' },
  { id: 'dash-capex', name: 'capex', label: 'Capex Dashboard', path: '/dashboards/capex' },
  { id: 'dash-incidents', name: 'incidents', label: 'Incidents Dashboard', path: '/dashboards/incidents' },
  { id: 'dash-rm', name: 'rm', label: 'R&M Dashboard', path: '/dashboards/rm' },
]

const REPORTS: MenuItem[] = [
  { id: 'rep-capex', label: 'CapEx / R&M', path: '/capex?reports=all' },
  { id: 'rep-action-items', label: 'Action Items', path: '/reports/action-items' },
  { id: 'rep-incidents', label: 'Incident Reports', path: '/reports/incidents' },
  { id: 'rep-site-evaluations', label: 'Site Evaluations', path: '/site-evaluations' },
  { id: 'rep-other', label: 'Other', path: '/reports/other' },
]

const APPROVALS: MenuItem[] = [
  { id: 'appr-incident', label: 'Incident Report', path: '/approvals/incident' },
  { id: 'appr-invoice', label: 'Invoice', path: '/approvals/invoice' },
  { id: 'appr-capex', label: 'CapEx', path: '/approvals/capex' },
  { id: 'appr-rm', label: 'R&M', path: '/approvals/rm' },
  { id: 'appr-site-audit', label: 'Site Audits', path: '/approvals/siteAudit' },
  { id: 'appr-completion', label: 'Completion Verification', path: '/approvals/completion' },
  { id: 'appr-change-orders', label: 'Change Orders', path: '/approvals/changeOrders' },
  { id: 'appr-contractors', label: 'Contractors', path: '/approvals/contractors' },
]

/** Settings children from the Maestro `settings` catalog: the SPA page when ported, else classic. */
export function settingsChildren(items: CatalogItem[] | null | undefined, classicUrl: (p: string) => string): MenuItem[] {
  return (items || [])
    .map((it): MenuItem | null => {
      if (it.spa) return { id: `set-${it.id}`, label: it.label, path: it.spa }
      const href = it.classic ? classicUrl(it.classic) : ''
      return href ? { id: `set-${it.id}`, label: it.label, href } : null
    })
    .filter((x): x is MenuItem => !!x)
}

export interface MenuInput {
  admin: boolean
  /** Dashboard names the caller can open; null = not known yet (all are listed). */
  dashboards: string[] | null
  /** Settings dropdown items; empty = not loaded (the item opens the Settings hub). */
  settings: MenuItem[]
}

/** The staff main menu. */
export function classicMenu({ admin, dashboards, settings }: MenuInput): MenuItem[] {
  const dash = DASHBOARDS.filter(d => !dashboards || dashboards.includes(d.name)).map(({ name: _n, ...d }) => d)
  const menu: MenuItem[] = [
    { id: 'home', label: 'Home', path: '/' },
    { id: 'dashboards', label: 'Dashboards', children: dash, match: ['/dashboards'] },
    { id: 'properties', label: 'Properties', path: '/properties' },
    { id: 'reports', label: 'Reports', children: REPORTS, match: ['/reports', '/capex', '/rm', '/incidents', '/site-evaluations', '/financial'] },
    { id: 'claims', label: 'Claims', path: '/claims' },
    { id: 'approvals', label: 'Pending Approvals', children: APPROVALS, match: ['/approvals'] },
    { id: 'action-items', label: 'Action Items', path: '/action-items' },
    { id: 'notifications', label: 'Notifications', path: '/notifications' },
    { id: 'contractors', label: 'Contractors', path: '/contractors' },
  ]
  if (admin) {
    menu.push(settings.length
      ? { id: 'settings', label: 'Settings', children: settings, match: ['/settings'] }
      : { id: 'settings', label: 'Settings', path: '/settings' })
  }
  return menu.filter(m => m.path || (m.children && m.children.length))
}

function pathOnly(p: string): string {
  return (p.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/'
}

/** Whether a top-level item is the current section (classic's blue pill). */
export function isActiveItem(item: MenuItem, pathname: string): boolean {
  const here = pathOnly(pathname)
  const under = (p: string) => { const b = pathOnly(p); return b === '/' ? here === '/' : here === b || here.startsWith(b + '/') }
  if (item.path && under(item.path)) return true
  if (item.match?.some(under)) return true
  return !!item.children?.some(c => c.path && under(c.path))
}
