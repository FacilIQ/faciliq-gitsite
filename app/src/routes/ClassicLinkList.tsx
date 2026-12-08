import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { maestroGet } from '../lib/useMaestro'
import { INCIDENT_VIEWS } from '../ported/incident-reports/views'

/*
 * The classic site's submenu pages (Reports > Other, Reports > Incident Reports): a title and a
 * striped list of links, as the platform's submenu module draws them. Each link opens the SPA page
 * that replaced the classic one.
 */

export interface ListLink {
  label: string
  path: string
}

export function ClassicLinkList({ title, links, loading = false }: { title: string; links: ListLink[]; loading?: boolean }) {
  return (
    <div className="cll">
      <h1 className="cll__title">{title}</h1>
      {loading && links.length === 0 ? (
        <p className="cll__state" role="status">Loading…</p>
      ) : (
        <table className="cll__table">
          <tbody>
            {links.map(l => (
              <tr key={l.path}>
                <td><h4 className="cll__item"><Link to={l.path}>{l.label}</Link></h4></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Reports > Incident Reports: the incident report views, in classic's (alphabetical) order. */
export function IncidentReportsList() {
  const links = INCIDENT_VIEWS.map(v => ({ label: v.label, path: v.path })).sort((a, b) => a.label.localeCompare(b.label))
  return <ClassicLinkList title="Incident Reports" links={links} />
}

interface OtherCatalog {
  pages?: Array<{ name: string; label: string }>
  modules?: Array<{ id: string; label: string }>
}

/** Classic lists these after the rest, in this order. */
const OTHER_TAIL: ListLink[] = [
  { label: 'All Projects Master Data Report', path: '/reports/other/projectsExport' },
  { label: 'Deposits', path: '/financial/deposits' },
  { label: 'MIMO Graphs', path: '/financial/summaries' },
  { label: 'Staff User Logins', path: '/reports/staff-user-logins' },
]

/**
 * Reports > Other: the classic report pages and list modules the Maestro lists for the caller, sorted
 * by name, then the classic tail (All Projects Master Data Report when the caller may run it).
 */
export function OtherReportsList() {
  const [catalog, setCatalog] = useState<OtherCatalog | null>(null)
  useEffect(() => {
    let live = true
    maestroGet<OtherCatalog>('otherReports', {})
      .then(d => { if (live) setCatalog(d) })
      .catch(() => { if (live) setCatalog({}) })
    return () => { live = false }
  }, [])

  const pages = (catalog?.pages || []).filter(p => p.name !== 'projectsExport')
  const head: ListLink[] = [
    ...pages.map(p => ({ label: p.label, path: `/reports/other/${encodeURIComponent(p.name)}` })),
    ...(catalog?.modules || []).map(m => ({ label: m.label, path: `/reports/module/${encodeURIComponent(m.id)}` })),
  ].sort((a, b) => a.label.localeCompare(b.label))
  const canExport = (catalog?.pages || []).some(p => p.name === 'projectsExport')
  const tail = OTHER_TAIL.filter(l => canExport || l.path !== '/reports/other/projectsExport')
  return <ClassicLinkList title="Other" links={catalog ? [...head, ...tail] : []} loading={!catalog} />
}
