import { useEffect, useState } from 'react'
import { Card, EmptyState, PageHeader } from '../ui'
import { maestroGet } from '../lib/useMaestro'
import { LinkCard, type HubLink } from './LinkHub'

/*
 * Reports: one page of links to every report the SPA has. The project reports are the Projects
 * Search catalog as the classic Home's Reports widget reads it (GET /b/homepage?action=reportCatalog),
 * grouped as it returns them; each opens in /capex or /rm by its tab. The widget's built-in lists
 * (group "builtin") are Home-only views and are left out.
 */

interface CatalogReport {
  id: string
  name: string
  group: string
  tab: string
}

const GROUP_TITLES: Record<string, string> = {
  capex: 'CapEx reports',
  rm: 'R&M reports',
  misc: 'Other project reports',
}

function reportPath(r: CatalogReport): string {
  const base = r.tab === 'rm' ? '/rm' : '/capex'
  return `${base}?${new URLSearchParams({ report: r.id }).toString()}`
}

type CatalogState = { status: 'loading' } | { status: 'ready'; reports: CatalogReport[] } | { status: 'error' }

function useCatalog(): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    fetch('/b/homepage?action=reportCatalog', { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error(String(res.status))
        const body = await res.json()
        const list: unknown[] = Array.isArray(body?.reports) ? body.reports : []
        const reports = list
          .filter((r): r is CatalogReport => !!r && typeof (r as CatalogReport).id === 'string' && typeof (r as CatalogReport).name === 'string')
          .filter(r => r.group !== 'builtin')
        if (!controller.signal.aborted) setState({ status: 'ready', reports })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      })
    return () => controller.abort()
  }, [])
  return state
}

interface OtherCatalog {
  pages: Array<{ name: string; label: string }>
  modules: Array<{ id: string; label: string }>
}

/** Reports > Other from the Maestro (staff only): classic report pages and list modules. */
function useOtherCatalog(): HubLink[] {
  const [links, setLinks] = useState<HubLink[]>([])
  useEffect(() => {
    let live = true
    maestroGet<OtherCatalog>('otherReports', {})
      .then(d => {
        if (!live) return
        const pages = (d.pages || []).map(p => ({ label: p.label, path: `/reports/other/${encodeURIComponent(p.name)}`, icon: 'chart' as const }))
        const modules = (d.modules || []).map(m => ({ label: m.label, path: `/reports/module/${encodeURIComponent(m.id)}`, icon: 'list' as const }))
        setLinks([...pages, ...modules])
      })
      .catch(() => {})
    return () => { live = false }
  }, [])
  return links
}

const DASHBOARDS: HubLink[] = [
  { label: 'CapEx Dashboard', path: '/dashboards/capex', icon: 'chart' },
  { label: 'R&M Dashboard', path: '/dashboards/rm', icon: 'chart' },
  { label: 'Incidents Dashboard', path: '/dashboards/incidents', icon: 'chart' },
  { label: 'Evaluations Dashboard', path: '/dashboards/evaluations', icon: 'chart' },
]

const LISTS: HubLink[] = [
  { label: 'CapEx / R&M', path: '/capex?reports=all', icon: 'hammer' },
  { label: 'Action Items', path: '/reports/action-items', icon: 'list' },
  { label: 'Incident Reports', path: '/incidents', icon: 'alert' },
  { label: 'Claims', path: '/claims', icon: 'shield' },
  { label: 'Site Evaluations', path: '/site-evaluations', icon: 'clipboard' },
]

const OTHER: HubLink[] = [
  { label: 'Deposits', path: '/financial/deposits', icon: 'dollar' },
  { label: 'MIMO Graphs', path: '/financial/summaries', icon: 'chart' },
  { label: 'Staff User Logins', path: '/reports/staff-user-logins', icon: 'users' },
]

export default function ReportsHub() {
  const catalog = useCatalog()
  const other = useOtherCatalog()
  const groups: Array<{ title: string; links: HubLink[] }> = []
  if (catalog.status === 'ready') {
    for (const r of catalog.reports) {
      const title = GROUP_TITLES[r.group] || 'Project reports'
      let g = groups.find(x => x.title === title)
      if (!g) groups.push((g = { title, links: [] }))
      g.links.push({ label: r.name, path: reportPath(r), icon: r.tab === 'rm' ? 'wrench' : 'hammer' })
    }
  }

  return (
    <>
      <PageHeader title="Reports" />
      <LinkCard title="Dashboards" links={DASHBOARDS} />
      <LinkCard title="Lists" links={LISTS} />
      {catalog.status === 'loading' && (
        <Card><EmptyState icon="list" title="Loading" message="Reading the project reports." /></Card>
      )}
      {catalog.status === 'error' && (
        <Card><EmptyState icon="alert" title="Project reports did not load" message="Open them from CapEx / R&M instead." /></Card>
      )}
      {groups.map(g => <LinkCard key={g.title} title={g.title} links={g.links} />)}
      <LinkCard title="Other" links={[...OTHER, ...other].sort((a, b) => a.label.localeCompare(b.label))} />
    </>
  )
}
