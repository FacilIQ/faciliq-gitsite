import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { maestroGet } from '../../lib/useMaestro'
import { Card, EmptyState, ErrorState, PageHeader, Spinner } from '../../ui'
import { mapLinks, routeClicks, sanitize } from './links'
import { scriptedHref, setSafeHtml } from '../../lib/safeHtml'
import './styles.css'

/*
 * Reports > Other lists that are platform list/report modules (Yardi exports, All Notifications,
 * Active Contacts, the property hygiene lists). The SPA reads the module's own page on this host
 * (/shared/relate/listmodule.jsp), so the platform applies the same access and the same rows as
 * classic, and mounts its table without scripts. Export is the module's own export link (the
 * platform's export.jsp), so the file is byte for byte the classic one.
 *
 * Sort and paging as classic: a column header re-reads the module sorted by that column (the
 * header of the sorted column asks for the reverse order, as the platform writes it), and the page
 * picker reads the next 100 rows with the same sort. Classic POSTs its search form for both; the
 * GET below (`_event=search` with the sort and the start row) returns the same rows as that POST.
 * The module id comes from the Maestro catalog.
 */

const LIST = '/shared/relate/listmodule.jsp'
const FIELD_ID = /^\d+_+\d+$/
const DIRECTIONS = ['FIELD_DEFAULT', 'FIELD_DEFAULT_REVERSED']

interface Sort {
  field: string
  dir: string
}

/** The sort a classic column header asks for, or null. */
function headerSort(href: string): Sort | null {
  const raw = href.replace(/&amp;/g, '&')
  if (!/submitForm\(/.test(raw) || !raw.includes(LIST + '?')) return null
  const field = /[?&]_sortField=([^&']+)/.exec(raw)?.[1] || ''
  const dir = /[?&]_sortFieldDirection=([^&']+)/.exec(raw)?.[1] || 'FIELD_DEFAULT'
  return FIELD_ID.test(field) && DIRECTIONS.includes(dir) ? { field, dir } : null
}

/** The module page for one sort and start row, built from validated parts only. */
function moduleUrl(id: string, sort: Sort | null, start: number): string {
  const q = new URLSearchParams(
    sort
      ? { _id: id, _sortField: sort.field, _sortFieldDirection: sort.dir, _event: 'search' }
      : { _event: 'view', _id: id },
  )
  if (start > 0) q.set('__l1', String(start))
  return `${LIST}?${q}`
}

interface PageOption {
  start: number
  label: string
}

interface Loaded {
  title: string
  count: string
  exportHref: string
  table: string
  /** The classic page picker (100 rows a page); empty when every row fits on one page. */
  pages: PageOption[]
  start: number
  total: string
}

function readModule(html: string): Loaded {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const table = doc.querySelector('table.table-responsive__table') || doc.querySelector('.table-responsive table')
  const exp = doc.querySelector<HTMLAnchorElement>('#export a[href]')?.getAttribute('href') || ''
  const count = Array.from(doc.querySelectorAll('td'))
    .map(td => (td.textContent || '').replace(/\s+/g, ' ').trim())
    .find(t => /^\d+ - \d+ of \d+$/.test(t)) || ''
  const select = (table || doc).querySelector<HTMLSelectElement>('select[name="__llSelect"]')
  const options = select ? Array.from(select.querySelectorAll('option')) : []
  const pages = options.map(o => ({
    start: Math.max(0, Number(o.getAttribute('value')) || 0),
    label: (o.textContent || '').replace(/\s+/g, ' ').trim(),
  }))
  const selected = options.find(o => o.hasAttribute('selected'))
  const total = select
    ? /of\s+([\d,]+)/.exec((select.parentElement?.textContent || '').replace(/\s+/g, ' '))?.[1] || ''
    : ''
  // The classic pager rows (select + arrows) are replaced by the SPA's own pager.
  if (table) table.querySelectorAll('tr.extraRow').forEach(tr => tr.remove())
  return {
    title: (doc.querySelector('title')?.textContent || '').trim(),
    count,
    exportHref: exp.startsWith('/rename/shared/relate/export.jsp/') ? exp : '',
    table: table ? table.outerHTML : '',
    pages,
    start: selected ? Math.max(0, Number(selected.getAttribute('value')) || 0) : 0,
    total,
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
  const sortField = search.get('sf') || ''
  const sortDir = search.get('sd') || 'FIELD_DEFAULT'
  const sortOk = FIELD_ID.test(sortField) && DIRECTIONS.includes(sortDir)
  const start = Math.max(0, Math.floor(Number(search.get('start')) || 0))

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
    const url = moduleUrl(id, sortOk ? { field: sortField, dir: sortDir } : null, start)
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
  }, [id, sortOk, sortField, sortDir, start, attempt])

  useEffect(() => {
    const host = hostRef.current
    if (!host || !data?.table) return
    setSafeHtml(host, data.table)
    sanitize(host)
    // A javascript: sort link arrives without its href (safeHtml keeps the call as data-js-href).
    host.querySelectorAll<HTMLAnchorElement>(
      'thead a[href], thead a[data-js-href], tr:first-child a[href], tr:first-child a[data-js-href]',
    ).forEach(a => {
      const s = headerSort(a.getAttribute('href') || scriptedHref(a))
      if (s) {
        a.dataset.sortField = s.field
        a.dataset.sortDir = s.dir
        a.setAttribute('href', '#')
        a.removeAttribute('data-js-href')
      }
    })
    mapLinks(host, 'none')
    const off = routeClicks(host, p => navRef.current(p))
    const onSort = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[data-sort-field]') as HTMLAnchorElement | null
      if (!a || !host.contains(a)) return
      e.preventDefault()
      // A new sort opens on the first page, as the classic header link does.
      setSearch(new URLSearchParams({ sf: a.dataset.sortField || '', sd: a.dataset.sortDir || 'FIELD_DEFAULT' }))
    }
    host.addEventListener('click', onSort)
    return () => {
      off()
      host.removeEventListener('click', onSort)
      host.innerHTML = ''
    }
  }, [data, setSearch])

  const goTo = (next: number) => {
    const q = new URLSearchParams(sortOk ? { sf: sortField, sd: sortDir } : {})
    if (next > 0) q.set('start', String(next))
    setSearch(q)
  }
  const pageIndex = data ? data.pages.findIndex(p => p.start === data.start) : -1
  const pager = data && data.pages.length > 1 ? (
    <div className="orp-pager">
      <button
        type="button"
        className="btn btn--secondary"
        disabled={pageIndex <= 0}
        onClick={() => goTo(data.pages[pageIndex - 1].start)}
      >
        Previous
      </button>
      <select aria-label="Rows shown" value={String(data.start)} onChange={e => goTo(Number(e.target.value) || 0)}>
        {data.pages.map(p => <option key={p.start} value={String(p.start)}>{p.label}</option>)}
      </select>
      {data.total && <span>of {data.total}</span>}
      <button
        type="button"
        className="btn btn--secondary"
        disabled={pageIndex < 0 || pageIndex >= data.pages.length - 1}
        onClick={() => goTo(data.pages[pageIndex + 1].start)}
      >
        Next
      </button>
    </div>
  ) : null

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
          pager || (data.count && <p className="orp-count">{data.count}</p>)
        )}
        <div className="orp-root" ref={hostRef} />
        {data?.table ? pager : null}
      </Card>
    </>
  )
}
