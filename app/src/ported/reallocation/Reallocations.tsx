/*
 * The Reallocations row on a project (merge report `reallocation`): what this project received from
 * other projects in its fund and what it gave away, from classic's /b/reallocation?action=history
 * (which masks the other side of a move the viewer cannot reach). Port of the report's
 * static/script.ts: the same sections, totals and columns; nothing when there are no moves.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import './styles.css'

interface HistoryRow {
  direction: 'in' | 'out'
  amount: number
  at: string
  by: string
  visible: boolean
  ticket?: string
  propertyName?: string
  url?: string
}

interface HistoryReply {
  ok: boolean
  error?: string
  moneyIn: number
  moneyOut: number
  rows: HistoryRow[]
}

const usd = (n: number) => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}

/** A classic project link (editdatarecord.jsp?_id=<property>&_id2=<project>) as the SPA route. */
function spaPath(url: string): string | null {
  try {
    const u = new URL(url, CLASSIC_ORIGIN)
    const rec = u.searchParams.get('_id')
    const entry = u.searchParams.get('_id2')
    if (rec && entry) return `/properties/${rec}/projects/${entry}`
  } catch {
    /* not a link */
  }
  return null
}

function ProjectCell({ r }: { r: HistoryRow }) {
  if (!r.visible) return <span className="fr-history__muted">Another property in this fund</span>
  const path = r.url ? spaPath(r.url) : null
  const label = r.ticket || 'Project'
  return (
    <>
      {path ? <Link to={path}>{label}</Link> : label}
      <div className="fr-history__sub">{r.propertyName || ''}</div>
    </>
  )
}

function Section({ title, rows, total }: { title: string; rows: HistoryRow[]; total: number }) {
  if (!rows.length) return null
  return (
    <details className="fr-history__section">
      <summary className="fr-history__head">
        <span className="fr-history__title"><span className="fr-history__chev" aria-hidden="true" />{title} <span className="fr-history__count">{rows.length === 1 ? '1 project' : `${rows.length} projects`}</span></span>
        <span className="fr-history__total">{usd(total)}</span>
      </summary>
      <table className="fr-history__table">
        <thead><tr><th>Project</th><th className="fr-history__num">Amount</th><th>Date</th><th>By</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td><ProjectCell r={r} /></td>
              <td className="fr-history__num">{usd(r.amount)}</td>
              <td>{shortDate(r.at)}</td>
              <td>{r.by}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

export default function Reallocations({ entryId }: { entryId: string }) {
  const [reply, setReply] = useState<HistoryReply | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    // An unsaved project has no history.
    if (!entryId || entryId.includes('___0_')) return
    fetch('/b/reallocation?action=history&projectId=' + encodeURIComponent(entryId), { credentials: 'same-origin' })
      .then(async res => {
        const j = (await res.json()) as HistoryReply
        if (!live) return
        if (!j.ok) { if (res.status !== 403) setError(j.error || 'Could not load reallocations.'); return }
        setReply(j)
      })
      .catch(() => { if (live) setError('Could not load reallocations.') })
    return () => { live = false }
  }, [entryId])
  if (error) return <div className="fr-history"><div className="fr-history__error">{error}</div></div>
  if (!reply || !reply.rows.length) return null
  return (
    <div className="fr-history">
      <Section title="Reallocated from" rows={reply.rows.filter(r => r.direction === 'in')} total={reply.moneyIn} />
      <Section title="Reallocated to" rows={reply.rows.filter(r => r.direction === 'out')} total={reply.moneyOut} />
    </div>
  )
}
