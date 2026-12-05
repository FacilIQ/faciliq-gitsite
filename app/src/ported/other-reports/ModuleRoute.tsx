import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { maestroGet } from '../../lib/useMaestro'
import { Card, EmptyState, ErrorState, PageHeader, Spinner } from '../../ui'
import { mapLinks, routeClicks, sanitize } from './links'
import './styles.css'

/*
 * Reports > Other lists that are platform list/report modules (Yardi exports, All Notifications,
 * Active Contacts, the property hygiene lists). The SPA reads the module's own page on this host
 * (/shared/relate/listmodule.jsp), so the platform applies the same access and the same rows as
 * classic, and mounts its table without scripts. Export is the module's own export link (the
 * platform's export.jsp), so the file is byte for byte the classic one. A column header re-reads
 * the module sorted by that column, as classic does. The module id comes from the Maestro catalog.
 */

const LIST = '/shared/relate/listmodule.jsp'

function sortUrl(href: string): string {
  const m = /submitForm\([^,]*,[^,]*,\s*'([^']+)'\)/.exec(href)
  const raw = (m ? m[1] : href).replace(/&amp;/g, '&')
  return raw.startsWith(LIST + '?') && /[?&]_sortField=/.test(raw) ? raw : ''
}

interface Loaded {
  title: string
  count: string
  exportHref: string
  table: string
}

function readModule(html: string): Loaded {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const table = doc.querySelector('table.table-responsive__table') || doc.querySelector('.table-responsive table')
  const exp = doc.querySelector<HTMLAnchorElement>('#export a[href]')?.getAttribute('href') || ''
  const count = Array.from(doc.querySelectorAll('td'))
    .map(td => (td.textContent || '').trim())
    .find(t => /^\d+ - \d+ of \d+$/.test(t)) || ''
  return {
    title: (doc.querySelector('title')?.textContent || '').trim(),
    count,
    exportHref: exp.startsWith('/rename/shared/relate/export.jsp/') ? exp : '',
    table: table ? table.outerHTML : '',
  }
}

export default function ModuleRoute() {
  const { id = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  const navigate = useNavigate()
  const navRef = useRef(navigate)
  navRef.current = navigate
  const hostRef = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('')
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const sort = sortUrl(search.get('sort') || '')

  useEffect(() => {
    let live = true
    maestroGet<{ modules: Array<{ id: string; label: string }> }>('otherReports', {})
      .then(d => { if (live) setLabel(d.modules?.find(m => m.id === id)?.label || '') })
      .catch(() => {})
    return () => { live = false }
  }, [id])

  useEffect(() => {
    if (!/^\d+_+\d+$/.test(id)) {
      setError('This report is not in the SPA.')
      return
    }
    let live = true
    setError('')
    setData(null)
    const url = sort && sort.includes(`_id=${id}&`) ? sort : `${LIST}?${new URLSearchParams({ _event: 'view', _id: id })}`
    fetch(url, { credentials: 'same-origin', redirect: 'manual' })
      .then(async r => {
        if (r.type === 'opaqueredirect' || !r.ok) throw new Error(r.status === 403 ? 'You do not have access to this report.' : 'The report did not load.')
        const text = await r.text()
        const loaded = readModule(text)
        // The platform answers 200 with its own refusal page when the caller may not see the module.
        if (!loaded.table && /do not have permission to view this page/i.test(text)) throw new Error('You do not have access to this report.')
        if (live) setData(loaded)
      })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : 'The report did not load.') })
    return () => { live = false }
  }, [id, sort, attempt])

  useEffect(() => {
    const host = hostRef.current
    if (!host || !data?.table) return
    host.innerHTML = data.table
    sanitize(host)
    host.querySelectorAll<HTMLAnchorElement>('thead a[href], tr:first-child a[href]').forEach(a => {
      const s = sortUrl(a.getAttribute('href') || '')
      if (s) {
        a.dataset.sort = s
        a.setAttribute('href', '#')
      }
    })
    mapLinks(host, 'none')
    const off = routeClicks(host, p => navRef.current(p))
    const onSort = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[data-sort]') as HTMLAnchorElement | null
      if (!a || !host.contains(a)) return
      e.preventDefault()
      setSearch(new URLSearchParams({ sort: a.dataset.sort || '' }))
    }
    host.addEventListener('click', onSort)
    return () => {
      off()
      host.removeEventListener('click', onSort)
      host.innerHTML = ''
    }
  }, [data, setSearch])

  const title = label || data?.title || 'Report'
  return (
    <>
      <PageHeader
        title={title}
        actions={data?.exportHref ? <a className="btn btn--secondary" href={data.exportHref}>Export</a> : undefined}
      />
      <Card>
        {error ? (
          <ErrorState title="The report did not load" message={error} onRetry={() => setAttempt(n => n + 1)} />
        ) : !data ? (
          <div className="dt__state"><Spinner /></div>
        ) : !data.table ? (
          <EmptyState icon="list" title="No rows" message="This report has nothing to show." />
        ) : (
          data.count && <p className="orp-count">{data.count}</p>
        )}
        <div className="orp-root" ref={hostRef} />
      </Card>
    </>
  )
}
