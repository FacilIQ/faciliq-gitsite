import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { maestroGet } from '../../api'
import { BASENAME } from '../../lib/base'
import { createdRecordUrl } from '../../lib/createdUrl'
import { fetchReport, reportUrl } from '../../ported/site-evaluations/lib/fetchReport'
import type { SiteEvalRow, SiteEvalsPayload } from '../../ported/site-evaluations/types'
import Spinner from '../../ui/Spinner'

/*
 * The property's Site Evaluations tab, as the classic Site Audits merge report draws it: Start / End
 * Date with Change Dates (saved for the user, as classic saves them), Search over the rows,
 * + Site Evaluation (the evaluation type question when the org has more than one type), Export
 * (the table as CSV), and the form's list columns: Creation date, Evaluation Type, Report created by,
 * Pass/Fail, Pass fail totals, Unanswered questions, Completed, Edit.
 *
 * Rows: the Maestro Site Evaluations report for the range, this property's only. The Maestro `form`
 * list decides which entries this user may see (profiles that hide non-approved evaluations see
 * completed ones only, as classic) and whether they may add or edit.
 */

const FORM = 'siteAuditForm'
const RANGE_KEY = 'fq.propertySiteEvals.range'

interface Range {
  from: string
  to: string
}

interface AuditType {
  id: string
  name: string
}

function thisYear(): Range {
  const y = new Date().getFullYear()
  return { from: `${y}-01-01`, to: `${y}-12-31` }
}

function savedRange(): Range {
  try {
    const r = JSON.parse(localStorage.getItem(RANGE_KEY) || 'null')
    if (r && /^\d{4}-\d{2}-\d{2}$/.test(r.from) && /^\d{4}-\d{2}-\d{2}$/.test(r.to)) return r
  } catch {
    /* default below */
  }
  return thisYear()
}

/** The row's property and entry ids, read from its Relate link. */
function rowIds(row: SiteEvalRow): { propertyId: string; entryId: string } {
  try {
    const p = new URL(row.viewUrl || '', 'https://spa.local').searchParams
    return { propertyId: p.get('_id')?.trim() || '', entryId: p.get('_id2')?.trim() || row.id }
  } catch {
    return { propertyId: '', entryId: row.id }
  }
}

function csvCell(s: string): string {
  return '"' + s.replace(/(\r\n|\n|\r)/g, '  ').replace(/\s\s/g, ' ').replace(/"/g, '""') + '"'
}

const COLUMNS: Array<{ label: string; value: (r: SiteEvalRow & { unansweredQuestions?: string }) => string; className?: string }> = [
  { label: 'Creation date', value: r => r.date },
  { label: 'Evaluation Type', value: r => r.evaluationType },
  { label: 'Report created by', value: r => r.createdBy },
  { label: 'Pass/Fail', value: r => r.passFail },
  { label: 'Pass fail totals', value: r => r.passFailTotals },
  { label: 'Unanswered questions', value: r => r.unansweredQuestions ?? '', className: 'sev__num' },
  { label: 'Completed', value: r => r.completed },
]

/** Sort value: MM/DD/YYYY dates by date, numbers by value, the rest by text. */
function sortValue(v: string): string | number {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(v)
  if (d) return d[3] + d[1] + d[2] + v.slice(10)
  const n = Number(v.replace(/[$,%]/g, ''))
  if (v.trim() && !isNaN(n)) return n
  return v.toLowerCase()
}

export function SiteEvaluationsTab({ recordId }: { recordId: string }) {
  const navigate = useNavigate()
  const [range, setRange] = useState<Range>(savedRange)
  const [draft, setDraft] = useState<Range>(range)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null)
  const [rows, setRows] = useState<SiteEvalRow[] | null>(null)
  const [canEdit, setCanEdit] = useState(false)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [typeChoice, setTypeChoice] = useState<{ types: AuditType[]; picked: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setRows(null)
    setError('')
    Promise.all([
      fetchReport<SiteEvalsPayload>(reportUrl('siteEvaluations', { from: range.from, to: range.to }), controller.signal),
      maestroGet<{ canEdit?: boolean; entries: Array<{ id: string }> }>('form', { recordId, form: FORM }),
    ])
      .then(([report, list]) => {
        if (controller.signal.aborted) return
        if (report.status !== 'ready') {
          setError(report.status === 'forbidden' ? 'Not available for your account.' : report.message)
          return
        }
        const visible = new Set(list.entries.map(e => e.id))
        setCanEdit(list.canEdit !== false)
        setRows(report.payload.rows.filter(r => {
          const ids = rowIds(r)
          return ids.propertyId === recordId && visible.has(ids.entryId)
        }))
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e))
      })
    return () => controller.abort()
  }, [recordId, range])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const hit = !rows ? [] : !q ? rows : rows.filter(r => COLUMNS.map(c => c.value(r)).join(' ').toLowerCase().includes(q))
    if (!sort) return hit
    const col = COLUMNS[sort.col]
    return [...hit].sort((a, b) => {
      const x = sortValue(col.value(a))
      const y = sortValue(col.value(b))
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [rows, search, sort])

  const changeDates = () => {
    if (!draft.from || !draft.to) return
    localStorage.setItem(RANGE_KEY, JSON.stringify(draft))
    // Classic keeps the range per user (Change Dates on the classic tab); keep them in step.
    const usp = new URLSearchParams({ action: 'setDatesSA', minDateVal: draft.from, maxDateVal: draft.to })
    fetch('/b/reportsEndpoint?' + usp.toString(), { credentials: 'same-origin' }).catch(() => undefined)
    setRange(draft)
  }

  const entryPath = (r: SiteEvalRow) => `/properties/${encodeURIComponent(recordId)}/${FORM}/${encodeURIComponent(rowIds(r).entryId)}`

  const open = (e: MouseEvent, r: SiteEvalRow) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(entryPath(r))
  }

  const create = useCallback(async (auditTypeId: string) => {
    setTypeChoice(null)
    setCreating(true)
    setError('')
    try {
      const usp = new URLSearchParams()
      usp.append('action', 'createAndNav')
      usp.append('propertyId', recordId)
      usp.append('form', 'siteAuditNew')
      usp.append('auditTypeId', auditTypeId)
      usp.append('formEntryId', encodeURIComponent(window.location.href))
      usp.append('dest', encodeURIComponent(window.location.href))
      const res = await fetch('/b/siteAudits?' + usp.toString(), { credentials: 'same-origin', cache: 'no-store' })
      const answer = (await res.text()).trim()
      const url = createdRecordUrl(answer)
      const entryId = url ? new URL(url, window.location.origin).searchParams.get('_id2') : ''
      if (!entryId) throw new Error(answer && !/^(https?:|\/)/i.test(answer) ? answer : 'No record came back.')
      navigate(`/properties/${encodeURIComponent(recordId)}/${FORM}/${encodeURIComponent(entryId)}`)
    } catch (e) {
      setError('Could not create the evaluation: ' + (e instanceof Error ? e.message : String(e)))
      setCreating(false)
    }
  }, [navigate, recordId])

  // Classic: more than one type asks which; one goes straight in; none uses every question.
  const startCreate = async () => {
    setError('')
    let types: AuditType[] = []
    try {
      const res = await fetch('/b/homepage?action=properties', { credentials: 'same-origin', cache: 'no-store' })
      types = ((await res.json())?.auditTypes ?? []) as AuditType[]
    } catch {
      setError('The evaluation types could not load. Try again.')
      return
    }
    if (types.length > 1) setTypeChoice({ types, picked: types[0].id })
    else void create(types.length === 1 ? types[0].id : 'defaultAuditIdVal')
  }

  const exportCsv = () => {
    if (!shown.length) {
      setError('There is no data to export!')
      return
    }
    const lines = [COLUMNS.map(c => csvCell(c.label)).join(','), ...shown.map(r => COLUMNS.map(c => csvCell(c.value(r))).join(','))]
    const link = document.createElement('a')
    link.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(lines.join('\n'))
    link.download = 'export_' + new Date().toLocaleDateString().replace('/', '-') + '.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  return (
    <div className="sev">
      <div className="sev__title">
        <h2>Site Evaluations</h2>
        <button type="button" className="sev__print" onClick={() => window.print()}>Print</button>
      </div>
      <div className="sev__header">
        <div className="sev__dates">
          <label>Start Date:
            <input type="date" className="form-control input-sm" value={draft.from} onChange={e => setDraft(d => ({ ...d, from: e.target.value }))} />
          </label>
          <label>End Date:
            <input type="date" className="form-control input-sm" value={draft.to} onChange={e => setDraft(d => ({ ...d, to: e.target.value }))} />
          </label>
          <button type="button" className="btn btn-default" onClick={changeDates}>Change Dates</button>
          <label>Search:
            <input type="search" className="form-control input-sm" placeholder="Search Evaluations" value={search} onChange={e => setSearch(e.target.value)} />
          </label>
        </div>
        <div className="sev__actions">
          {canEdit && (
            <button type="button" className="btn btn-default" disabled={creating} onClick={() => void startCreate()}>
              <span className="sev__plus">+</span> Site Evaluation
            </button>
          )}
          <button type="button" className="sev__export" onClick={exportCsv}>Export</button>
        </div>
      </div>
      {error && <div className="sev__error" role="alert">{error}</div>}
      {typeChoice && (
        <div className="sev__dialog" role="dialog" aria-modal="true" aria-labelledby="sev-type-title">
          <div className="sev__dialog-box">
            <h3 id="sev-type-title">What type of Evaluation is this</h3>
            <select className="form-control" value={typeChoice.picked} onChange={e => setTypeChoice({ ...typeChoice, picked: e.target.value })} autoFocus>
              {typeChoice.types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div className="sev__dialog-actions">
              <button type="button" className="btn btn-primary" onClick={() => void create(typeChoice.picked)}>OK</button>
              <button type="button" className="btn btn-default" onClick={() => setTypeChoice(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      {creating && <div className="sev__state"><Spinner size={16} /> Creating Evaluation, Please Wait.</div>}
      {rows === null && !error ? (
        <div className="sev__state"><Spinner size={16} /> Loading…</div>
      ) : (
        <div className="sev__scroll">
          <table className="sev__table">
            <thead>
              <tr>
                {COLUMNS.map((c, i) => (
                  <th key={c.label} className={c.className}>
                    <button
                      type="button"
                      className="sev__sort"
                      onClick={() => setSort(s => ({ col: i, dir: s?.col === i ? (s.dir === 1 ? -1 : 1) : 1 }))}
                      aria-sort={sort?.col === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                    >
                      {c.label}
                    </button>
                  </th>
                ))}
                <th className="sev__edit">Edit</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(r => (
                <tr key={r.id} className="sev__row" onClick={e => { if (!(e.target as HTMLElement).closest('a')) navigate(entryPath(r)) }}>
                  {COLUMNS.map(c => (
                    <td key={c.label} className={c.className} style={c.label === 'Pass/Fail' && r.passFailColor ? { color: r.passFailColor } : undefined}>
                      {c.value(r)}
                    </td>
                  ))}
                  <td className="sev__edit">
                    {canEdit && (
                      <a href={BASENAME + entryPath(r)} onClick={e => open(e, r)} title="Edit" aria-label={`Edit evaluation of ${r.date}`}>
                        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12.1 1.3a1 1 0 0 1 1.4 0l1.2 1.2a1 1 0 0 1 0 1.4L5.4 13.2 1.5 14.5l1.3-3.9 9.3-9.3zM3.6 11.2l-.6 1.8 1.8-.6 8.4-8.4-1.2-1.2-8.4 8.4z" /></svg>
                      </a>
                    )}
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={COLUMNS.length + 1} className="sev__empty">No site evaluations in this date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
