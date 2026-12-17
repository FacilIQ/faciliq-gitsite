import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, maestroGet } from '../../lib/useMaestro'
import { Button, Card, ErrorState, PageHeader, Spinner } from '../../ui'
import { downloadTableCsv } from './exportCsv'
import { mapLinks, routeClicks, sanitize, type LinkKind } from './links'
import { monthLabel } from '../../lib/evalMonth'
import { setSafeHtml } from '../../lib/safeHtml'
import './styles.css'

/*
 * Reports > Other pages the Maestro runs with each classic page's own server code
 * (action=reportPage): Contractor Detail Report, Contract Status Report, Evaluation Department
 * Scoring. The page's markup is mounted without its scripts; record links open SPA routes.
 *
 * - Contractor Detail: Export is the classic page's CSV (same rows, quoting and file name).
 * - Department Scoring: the classic controls as SPA controls, same requests: location
 *   (setlocation), evaluation type (auditType), month (evalMonth) and property search (propertySearch) are the
 *   page's own params; Change Dates saves the range with /b/reportsEndpoint setDatesSA, as
 *   classic does, then reads the page again. Port change: the search text is sent once encoded
 *   (classic encoded it twice, so a search with a space never matched).
 */

interface PageSpec {
  title: string
  links: LinkKind
  params: string[]
}

const PAGES: Record<string, PageSpec> = {
  contractorDetail: { title: 'Contractor Detail Report', links: 'contractor', params: [] },
  contractStatus: { title: 'Contract Status Report', links: 'project', params: [] },
  deptScoring: { title: 'Evaluation Department Scoring', links: 'siteAudit', params: ['setlocation', 'auditType', 'evalMonth', 'propertySearch'] },
}

interface ScoringControls {
  units: Array<{ id: string; name: string }>
  auditTypes: string[]
  /** The classic Month menu's choices; empty when the page has none (an older server bundle). */
  months: Array<{ value: string; label: string }>
  minDate: string
  maxDate: string
  search: string
}

/** Reads the classic Department Scoring header (location / type menus, dates, search) out of the markup. */
function readScoringControls(root: HTMLElement): ScoringControls {
  const units = Array.from(root.querySelectorAll<HTMLAnchorElement>('#topLevelLocationsNav a[value]'))
    .map(a => ({ id: a.getAttribute('value') || '', name: (a.textContent || '').replace(/\s+/g, ' ').trim() }))
    .filter(u => u.id)
  const auditTypes = Array.from(root.querySelectorAll<HTMLAnchorElement>('#auditTypeNav a[value]'))
    .map(a => a.getAttribute('value') || '')
    .filter(Boolean)
  const months = Array.from(root.querySelectorAll<HTMLOptionElement>('#evalMonth option'))
    .map(o => ({ value: o.getAttribute('value') || '', label: (o.textContent || '').trim() }))
    .filter(m => m.value)
  const val = (sel: string) => root.querySelector<HTMLInputElement>(sel)?.getAttribute('value') || ''
  return { units, auditTypes, months, minDate: val('#minDate'), maxDate: val('#maxDate'), search: val('#searchField') }
}

export default function ReportPageRoute() {
  const { name = '' } = useParams()
  const spec = PAGES[name]
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const hostRef = useRef<HTMLDivElement>(null)
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [controls, setControls] = useState<ScoringControls | null>(null)
  const [hasTable, setHasTable] = useState(false)
  const navRef = useRef(navigate)
  navRef.current = navigate

  const params = useMemo(() => {
    const p: Record<string, string> = { name }
    for (const k of spec?.params || []) {
      const v = search.get(k)
      if (v) p[k] = v
    }
    return p
  }, [name, spec, search])
  const paramsKey = JSON.stringify(params)

  useEffect(() => {
    if (!spec) return
    let live = true
    setError(null)
    setHtml(null)
    maestroGet<{ html: string }>('reportPage', JSON.parse(paramsKey))
      .then(d => { if (live) setHtml(d.html || '') })
      .catch((e: unknown) => {
        if (live) setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
      })
    return () => { live = false }
  }, [spec, paramsKey, attempt])

  useEffect(() => {
    const host = hostRef.current
    if (html === null || !host || !spec) return
    setSafeHtml(host, html)
    sanitize(host)
    if (name === 'deptScoring') {
      setControls(readScoringControls(host))
      host.querySelectorAll('.SAHeader').forEach(el => el.remove())
    }
    // The classic Export button (Contractor Detail) becomes the SPA's header button.
    host.querySelectorAll('#export').forEach(el => el.remove())
    mapLinks(host, spec.links)
    setHasTable(!!host.querySelector('table.table-striped'))
    const off = routeClicks(host, p => navRef.current(p))
    return () => {
      off()
      host.innerHTML = ''
    }
  }, [html, name, spec])

  if (!spec) {
    return (
      <>
        <PageHeader title="Report" />
        <Card><ErrorState title="Unknown report" message="This report is not in the SPA." /></Card>
      </>
    )
  }

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(search)
    if (v) next.set(k, v)
    else next.delete(k)
    setSearch(next)
  }

  const exportCsv = () => {
    const table = hostRef.current?.querySelector('.table.table-striped')
    if (table) downloadTableCsv(table)
  }

  return (
    <>
      <PageHeader
        title={spec.title}
        actions={name === 'contractorDetail' && hasTable ? <Button variant="secondary" onClick={exportCsv}>Export</Button> : undefined}
      />
      {name === 'deptScoring' && controls && (
        <ScoringBar
          controls={controls}
          location={search.get('setlocation') || ''}
          auditType={search.get('auditType') || ''}
          month={search.get('evalMonth') || ''}
          search={search.get('propertySearch') || ''}
          onParam={setParam}
          onDatesSaved={() => setAttempt(n => n + 1)}
        />
      )}
      <Card>
        {error ? (
          <ErrorState title="The report did not load" message={error.message} onRetry={() => setAttempt(n => n + 1)} />
        ) : html === null ? (
          <div className="dt__state"><Spinner /></div>
        ) : null}
        <div className="orp-root" ref={hostRef} />
      </Card>
    </>
  )
}

function ScoringBar({ controls, location, auditType, month, search, onParam, onDatesSaved }: {
  controls: ScoringControls
  location: string
  auditType: string
  month: string
  search: string
  onParam: (k: string, v: string) => void
  onDatesSaved: () => void
}) {
  const [minDate, setMinDate] = useState(controls.minDate)
  const [maxDate, setMaxDate] = useState(controls.maxDate)
  const [text, setText] = useState(search)
  const [saving, setSaving] = useState(false)
  const [dateError, setDateError] = useState('')
  useEffect(() => { setMinDate(controls.minDate); setMaxDate(controls.maxDate) }, [controls.minDate, controls.maxDate])
  useEffect(() => { setText(search) }, [search])

  const saveDates = () => {
    setSaving(true)
    setDateError('')
    const qs = new URLSearchParams({ action: 'setDatesSA', minDateVal: minDate, maxDateVal: maxDate })
    fetch(`/b/reportsEndpoint?${qs.toString()}`, { credentials: 'same-origin' })
      .then(r => r.text().then(t => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        if (JSON.parse(t)) onDatesSaved()
      }))
      .catch(() => setDateError('The dates were not saved.'))
      .finally(() => setSaving(false))
  }

  return (
    <Card>
      <div className="orp-bar">
        <label className="orp-field">
          <span>Location</span>
          <select value={location} onChange={e => onParam('setlocation', e.target.value)}>
            <option value="">Top level</option>
            {controls.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label className="orp-field">
          <span>Evaluation type</span>
          <select value={auditType} onChange={e => onParam('auditType', e.target.value)}>
            <option value="">All types</option>
            {auditType && !controls.auditTypes.includes(auditType) && <option value={auditType}>{auditType}</option>}
            {[...controls.auditTypes].sort().map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="orp-field">
          <span>Start date</span>
          <input type="date" value={minDate} onChange={e => setMinDate(e.target.value)} />
        </label>
        <label className="orp-field">
          <span>End date</span>
          <input type="date" value={maxDate} onChange={e => setMaxDate(e.target.value)} />
        </label>
        <Button variant="secondary" loading={saving} disabled={!minDate || !maxDate} onClick={saveDates}>Change dates</Button>
        {(controls.months.length > 0 || month) && (
          <label className="orp-field">
            <span>Month</span>
            <select value={month} onChange={e => onParam('evalMonth', e.target.value)}>
              <option value="">All months</option>
              {month && !controls.months.some(m => m.value === month) && <option value={month}>{monthLabel(month) || month}</option>}
              {controls.months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
        )}
        <form className="orp-field orp-search" onSubmit={e => { e.preventDefault(); onParam('propertySearch', text.trim()) }}>
          <span>Property</span>
          <div className="orp-search__row">
            <input type="search" value={text} placeholder="Search properties" onChange={e => setText(e.target.value)} />
            <Button variant="secondary" type="submit">Search</Button>
          </div>
        </form>
      </div>
      {dateError && <p className="orp-error" role="alert">{dateError}</p>}
    </Card>
  )
}
