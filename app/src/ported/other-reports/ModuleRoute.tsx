import { useEffect, useRef, useState } from 'react'
import type { ComponentChildren } from 'preact'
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
 * The module id comes from the Maestro catalog (Reports > Other, or Settings for Billing).
 *
 * Settings > Billing also gets the module's own Search By box (searchable): the field and operator
 * lists are read from the module page (its FieldObject / OperatorObject lines, as data), and a search
 * re-reads the module with the same runtimeSearch parameters its form posts.
 */

const LIST = '/shared/relate/listmodule.jsp'
const FIELD_ID = /^\d+_+\d+$/
const DIRECTIONS = ['FIELD_DEFAULT', 'FIELD_DEFAULT_REVERSED']

interface Sort {
  field: string
  dir: string
}

/**
 * The sort a classic column header asks for, or null. Two forms: a `javascript:submitForm(...)` call
 * that posts the module's search form, or a plain link to this module's page with `_sortField`,
 * `_sortFieldDirection` and `_event=search` (modules without a search form). Both re-read the
 * module with that sort.
 */
function headerSort(href: string, moduleId: string): Sort | null {
  const raw = href.replace(/&amp;/g, '&')
  const at = raw.indexOf(LIST + '?')
  if (at < 0) return null
  if (!/submitForm\(/.test(raw)) {
    const q = new URLSearchParams(raw.slice(at + LIST.length + 1).split('#')[0])
    if (!moduleId || q.get('_id') !== moduleId || q.get('_event') !== 'search') return null
  }
  const field = /[?&]_sortField=([^&']+)/.exec(raw)?.[1] || ''
  const dir = /[?&]_sortFieldDirection=([^&']+)/.exec(raw)?.[1] || 'FIELD_DEFAULT'
  return FIELD_ID.test(field) && DIRECTIONS.includes(dir) ? { field, dir } : null
}

/** A Search By choice: field id, operator key and the typed value. */
interface Find {
  field: string
  op: string
  value: string
}

const OPERATOR = /^(?:[A-Z_]{1,20}|=|<>|>|<|>=|<=)$/

/** The module page for one sort, search and start row, built from validated parts only. */
function moduleUrl(id: string, sort: Sort | null, start: number, find: Find | null = null): string {
  const q = new URLSearchParams(sort || find ? { _id: id, _event: 'search' } : { _event: 'view', _id: id })
  if (sort) {
    q.set('_sortField', sort.field)
    q.set('_sortFieldDirection', sort.dir)
  }
  if (find) {
    q.set('runtimeSearchField[0]', find.field)
    q.set('runtimeSearchOperator[0]', find.op)
    q.set('runtimeSearchValue[0]', find.value)
  }
  if (start > 0) q.set('__l1', String(start))
  return `${LIST}?${q}`
}

interface SearchField {
  id: string
  label: string
  ops: Array<{ key: string; label: string }>
}

/** The module's Search By fields and their operators, read from its page script as data (never run). */
function readSearchFields(html: string): SearchField[] {
  const ops: Record<string, Array<{ key: string; label: string }>> = {}
  for (const m of html.matchAll(/dataTypeMap\[(\d+)\]\[\d+\]\s*=\s*new OperatorObject\("([^"]{1,60})",\s*"([^"]{1,20})"\)/g)) {
    if (!OPERATOR.test(m[3])) continue
    ;(ops[m[1]] = ops[m[1]] || []).push({ key: m[3], label: m[2] })
  }
  const out: SearchField[] = []
  for (const m of html.matchAll(/fieldSearchMap\[\d+\]\s*=\s*new FieldObject\("([^"]{1,120})",\s*"(\d+_+\d+)",\s*(\d+)\)/g)) {
    if (ops[m[3]]?.length) out.push({ id: m[2], label: m[1], ops: ops[m[3]] })
  }
  return out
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
  search: SearchField[]
}

function readModule(html: string): Loaded {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const table = doc.querySelector('table.table-responsive__table') || doc.querySelector('.table-responsive table')
  const exp = exportPath(doc.querySelector<HTMLAnchorElement>('#export a[href]')?.getAttribute('href') || '')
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
    search: readSearchFields(html),
  }
}

const EXPORT = '/rename/shared/relate/export.jsp/'

/**
 * The module's export address. Most modules link it directly; some (Billing) call
 * submitForm('searchForm', 'commit', '<address split by '+' joins>'): the address is read out of
 * that call as text (the call is never run). The export answers the same file to a GET with the
 * search in the query as to the classic form POST.
 */
function exportPath(href: string): string {
  if (href.startsWith(EXPORT)) return href
  const m = /^javascript:submitForm\('searchForm',\s*'commit',\s*'((?:[^'\\]|'\+')*)'\)$/.exec(href.trim())
  if (!m) return ''
  const path = m[1].replace(/'\+'/g, '').replace(/&amp;/g, '&')
  return path.startsWith(EXPORT) && !/[\s"'<>]/.test(path) ? path : ''
}

/** The platform's sign-in page (a module the caller may not open answers with it, status 200). */
function isSignIn(html: string): boolean {
  return /<title>[^<]*Log in[^<]*<\/title>/i.test(html) && !/table-responsive__table/.test(html)
}

export default function ModuleRoute() {
  const { id = '' } = useParams()
  return <ModuleView id={id} />
}

/**
 * One module page. `label` names it when the caller knows the label (Settings); otherwise the
 * Reports > Other catalog does. `searchable` shows the module's Search By box.
 */
export function ModuleView({ id, label: fixedLabel = '', searchable = false, before }: { id: string; label?: string; searchable?: boolean; before?: ComponentChildren }) {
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
  const findField = searchable ? search.get('qf') || '' : ''
  const findOp = search.get('qo') || ''
  const findValue = search.get('qv') || ''
  const findOk = FIELD_ID.test(findField) && OPERATOR.test(findOp) && findValue.length > 0 && findValue.length <= 200
  const [draft, setDraft] = useState<Find>({ field: findField, op: findOp, value: findValue })

  useEffect(() => {
    if (fixedLabel) return
    let live = true
    maestroGet<{ modules: Array<{ id: string; label: string }> }>('otherReports', {})
      .then(d => { if (live) setLabel(d.modules?.find(m => m.id === id)?.label || '') })
      .catch(() => {})
    return () => { live = false }
  }, [id, fixedLabel])

  useEffect(() => {
    if (!/^\d+_+\d+$/.test(id)) {
      setError('This report is not in the SPA.')
      return
    }
    let live = true
    setError('')
    setData(null)
    const find = findOk ? { field: findField, op: findOp, value: findValue } : null
    // With a search on, the page is POSTed with the search fields, as the classic search form posts
    // them for a sort or a page (a GET that also sorts drops the search). The fields go in the body
    // only: the platform refuses them in both the address and the body.
    const url = find
      ? (() => {
          const u = new URL(moduleUrl(id, sortOk ? { field: sortField, dir: sortDir } : null, start, find), location.origin)
          ;['runtimeSearchField[0]', 'runtimeSearchOperator[0]', 'runtimeSearchValue[0]'].forEach(k => u.searchParams.delete(k))
          return u.pathname + u.search
        })()
      : moduleUrl(id, sortOk ? { field: sortField, dir: sortDir } : null, start)
    const init: RequestInit = find
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            _postEvent: 'search',
            _postId: id,
            'runtimeSearchField[0]': find.field,
            'runtimeSearchOperator[0]': find.op,
            'runtimeSearchValue[0]': find.value,
            // The page carries the search it shows as old* fields; a sort or page keeps it only with them.
            'oldRuntimeSearchField[0]': find.field,
            'oldRuntimeSearchOperator[0]': find.op,
            'oldRuntimeSearchValue[0]': find.value,
          }),
        }
      : {}
    fetch(url, { ...init, credentials: 'same-origin', redirect: 'manual' })
      .then(async r => {
        if (r.type === 'opaqueredirect' || !r.ok) throw new Error(r.status === 403 ? 'You do not have access to this report.' : 'The report did not load.')
        const text = await r.text()
        if (isSignIn(text)) throw new Error('You do not have access to this report.')
        const loaded = readModule(text)
        // The platform answers 200 with its own refusal page when the caller may not see the module.
        if (!loaded.table && /do not have permission to view this page/i.test(text)) throw new Error('You do not have access to this report.')
        if (live) setData(loaded)
      })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : 'The report did not load.') })
    return () => { live = false }
  }, [id, sortOk, sortField, sortDir, start, findOk, findField, findOp, findValue, attempt])

  // The search box starts on the module's first field and operator (its page's own defaults).
  useEffect(() => {
    const f = data?.search?.[0]
    if (!f) return
    setDraft(d => (d.field ? d : { field: f.id, op: f.ops[0].key, value: d.value }))
  }, [data])

  const keepFind = (q: URLSearchParams) => {
    if (findOk) {
      q.set('qf', findField)
      q.set('qo', findOp)
      q.set('qv', findValue)
    }
    return q
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host || !data?.table) return
    setSafeHtml(host, data.table)
    sanitize(host)
    // A javascript: sort link arrives without its href (safeHtml keeps the call as data-js-href).
    host.querySelectorAll<HTMLAnchorElement>(
      'thead a[href], thead a[data-js-href], tr:first-child a[href], tr:first-child a[data-js-href]',
    ).forEach(a => {
      const s = headerSort(a.getAttribute('href') || scriptedHref(a), id)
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
      setSearch(keepFind(new URLSearchParams({ sf: a.dataset.sortField || '', sd: a.dataset.sortDir || 'FIELD_DEFAULT' })))
    }
    host.addEventListener('click', onSort)
    return () => {
      off()
      host.removeEventListener('click', onSort)
      host.innerHTML = ''
    }
  }, [data, id, setSearch, findOk, findField, findOp, findValue])

  const goTo = (next: number) => {
    const q = keepFind(new URLSearchParams(sortOk ? { sf: sortField, sd: sortDir } : {}))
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

  const fields = searchable ? data?.search || [] : []
  const draftField = fields.find(f => f.id === draft.field) || fields[0]
  const runFind = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    if (!draftField) return
    const op = draftField.ops.some(o => o.key === draft.op) ? draft.op : draftField.ops[0].key
    const value = draft.value.trim().slice(0, 200)
    // A new search opens on the first page in the module's default order, as the classic Search button does.
    setSearch(value ? new URLSearchParams({ qf: draftField.id, qo: op, qv: value }) : new URLSearchParams())
  }
  const searchBox = fields.length ? (
    <form className="orp-bar orp-find" onSubmit={runFind}>
      <label className="orp-field">Search by
        <select value={draftField?.id || ''} onChange={e => { const f = fields.find(x => x.id === e.currentTarget.value); setDraft({ field: f?.id || '', op: f?.ops[0].key || '', value: draft.value }) }}>
          {fields.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>
      <label className="orp-field">Operator
        <select value={draft.op} onChange={e => setDraft({ ...draft, op: e.currentTarget.value })}>
          {(draftField?.ops || []).map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </label>
      <label className="orp-field">Search for
        <input type="text" maxLength={200} value={draft.value} onInput={e => setDraft({ ...draft, value: (e.currentTarget as HTMLInputElement).value })} />
      </label>
      <button type="submit" className="btn btn--primary">Search</button>
      {findOk && <button type="button" className="btn btn--secondary" onClick={() => { setDraft({ ...draft, value: '' }); setSearch(new URLSearchParams()) }}>Clear</button>}
    </form>
  ) : null

  const title = fixedLabel || label || data?.title || 'Report'
  // With a search on, Export exports the found rows, as the classic Export (it posts the search form).
  const exportWithFind = data?.exportHref
    ? findOk
      ? data.exportHref + '&' + new URLSearchParams({ 'runtimeSearchField[0]': findField, 'runtimeSearchOperator[0]': findOp, 'runtimeSearchValue[0]': findValue })
      : data.exportHref
    : ''
  return (
    <>
      {before}
      <PageHeader
        title={title}
        actions={data?.exportHref ? <a className="btn btn--secondary" href={exportWithFind}>Export</a> : undefined}
      />
      <Card>
        {searchBox}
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
