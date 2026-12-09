import { useMemo, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BASENAME } from '../../lib/base'
import { displayText, type Entry } from '../../lib/fields'
import { maestroPost, useMaestro } from '../../lib/useMaestro'
import Spinner from '../../ui/Spinner'
import { classicText } from './ClassicListTab'

/*
 * The property's Action Items tab as the classic action-items merge report draws it: Search,
 * "+ Action Item" and Export on top, then collapsible OPEN ACTION ITEMS and CLOSED ACTION ITEMS
 * sections, each a striped table (Ticket #, Description, Asset, Location, Date Created, Created by,
 * Assigned To, Status, Edit, Delete). "Assign Internally" items are left out by the Maestro, as classic does.
 */

interface ActionItemEntry extends Entry {
  meta?: { created?: string; asset?: string; location?: string; canDelete?: boolean }
}

interface FormData {
  canEdit?: boolean
  entries: ActionItemEntry[]
}

interface Row {
  id: string
  ticket: string
  description: string
  asset: string
  location: string
  created: string
  createdIso: string
  createdBy: string
  assignedTo: string
  status: string
  closed: boolean
  canDelete: boolean
}

const COLUMNS: Array<{ key: keyof Row; label: string }> = [
  { key: 'ticket', label: 'Ticket #' },
  { key: 'description', label: 'Description' },
  { key: 'asset', label: 'Asset' },
  { key: 'location', label: 'Location' },
  { key: 'created', label: 'Date Created' },
  { key: 'createdBy', label: 'Created by' },
  { key: 'assignedTo', label: 'Assigned To' },
  { key: 'status', label: 'Status' },
]

const pad = (n: number) => String(n).padStart(2, '0')

/** MM/DD/YYYY hh:mm AM, as the classic report's formatter. */
function classicStamp(iso: string): string {
  const d = new Date(iso)
  if (!iso || isNaN(d.getTime())) return ''
  const h = d.getHours() % 12 || 12
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${pad(h)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`
}

function toRow(e: ActionItemEntry): Row {
  const f = e.fields
  const sig = f.actionItemComplete
  const status = classicText(sig)
  const signedValue = sig?.value as { signed?: boolean } | null | undefined
  const closed = !!(signedValue && typeof signedValue === 'object' ? signedValue.signed : /^Signed\b/.test(displayText(sig)))
  return {
    id: e.id,
    ticket: displayText(f.ticketNumber),
    description: displayText(f.actionItemDesc),
    asset: e.meta?.asset || '',
    location: e.meta?.location || '',
    created: classicStamp(e.meta?.created || ''),
    createdIso: e.meta?.created || '',
    createdBy: displayText(f.createdBy),
    assignedTo: displayText(f.assignedUserRel),
    status: closed ? status : '',
    closed,
    canDelete: !!e.meta?.canDelete,
  }
}

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function ActionItemsTab({ recordId }: { recordId: string }) {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<FormData>('form', { recordId, form: 'actionItemsForm' })
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [sort, setSort] = useState<{ key: keyof Row; dir: 1 | -1 } | null>(null)
  const [deleting, setDeleting] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const base = `/properties/${encodeURIComponent(recordId)}/actionItemsForm`
  const canEdit = data?.canEdit !== false

  const rows = useMemo(() => {
    const all = (data?.entries ?? []).filter(e => displayText(e.fields.actionItemDesc)).map(toRow)
    const q = search.trim().toLowerCase()
    const hit = q ? all.filter(r => COLUMNS.some(c => String(r[c.key]).toLowerCase().includes(q))) : all
    if (!sort) return hit
    const key = sort.key === 'created' ? 'createdIso' : sort.key
    return [...hit].sort((a, b) => {
      const x = String(a[key]).toLowerCase()
      const y = String(b[key]).toLowerCase()
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [data, search, sort])

  const open = (e: MouseEvent, id: string) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(`${base}/${encodeURIComponent(id)}`)
  }

  // The classic Delete link: confirm, then the platform deletes the entry.
  const remove = async (r: Row) => {
    if (!window.confirm('Delete this action item?')) return
    setDeleting(r.id)
    setDeleteError('')
    try {
      await maestroPost('actionItemDelete', { recordId, entryId: r.id })
      reload()
    } catch (err) {
      setDeleteError(`${r.ticket || 'The action item'} was not deleted: ${(err as Error)?.message || err}`)
    } finally {
      setDeleting('')
    }
  }

  const exportCsv = () => {
    const lines = [COLUMNS.map(c => c.label).join(',')].concat(rows.map(r => COLUMNS.map(c => csvCell(String(r[c.key]))).join(',')))
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'Action Items.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const section = (title: string, list: Row[]) => {
    const shut = !!collapsed[title]
    return (
      <div className="ai-section" key={title}>
        <button type="button" className="ai-section__head" aria-expanded={!shut} onClick={() => setCollapsed(c => ({ ...c, [title]: !shut }))}>
          <span className={`ai-section__twisty${shut ? ' is-shut' : ''}`} aria-hidden="true">▾</span>
          {title}
        </button>
        {!shut && (
          <div className="sev__scroll">
            <table className="sev__table">
              <thead>
                <tr>
                  {COLUMNS.map(c => (
                    <th key={c.key}>
                      <button
                        type="button"
                        className="sev__sort"
                        onClick={() => setSort(s => ({ key: c.key, dir: s?.key === c.key ? (s.dir === 1 ? -1 : 1) : 1 }))}
                        aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                      >
                        {c.label}
                      </button>
                    </th>
                  ))}
                  <th className="sev__edit">Edit</th>
                  <th className="sev__edit">Delete</th>
                </tr>
              </thead>
              <tbody>
                {list.map(r => (
                  <tr key={r.id} className="sev__row" onClick={e => { if (!(e.target as HTMLElement).closest('a,button')) navigate(`${base}/${encodeURIComponent(r.id)}`) }}>
                    {COLUMNS.map(c => <td key={c.key}>{r[c.key] as string}</td>)}
                    <td className="sev__edit">
                      <a href={`${BASENAME}${base}/${encodeURIComponent(r.id)}`} onClick={e => open(e, r.id)}>{canEdit ? 'Edit' : 'View'}</a>
                    </td>
                    <td className="sev__edit">
                      {r.canDelete && (
                        <button type="button" className="sev__linkbtn" disabled={deleting === r.id} onClick={() => void remove(r)}>
                          {deleting === r.id ? 'Deleting…' : 'Delete'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {list.length === 0 && (
                  <tr><td className="sev__empty" colSpan={COLUMNS.length + 2}>No Entries Found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="sev">
      <div className="sev__header ai-header">
        <label className="ai-search">
          Search:
          <input type="search" className="form-control input-sm" placeholder="Search Action Items" value={search} onChange={e => setSearch(e.target.value)} />
        </label>
        <div className="ai-actions">
          {canEdit && (
            <button type="button" className="btn btn-default" onClick={() => navigate(`${base}/new`)}>
              <span className="sev__plus">+</span> Action Item
            </button>
          )}
          <button type="button" className="sev__export" onClick={exportCsv} disabled={rows.length === 0}>Export</button>
        </div>
      </div>
      {deleteError && <div className="sev__error" role="alert">{deleteError}</div>}
      {error ? (
        <div className="sev__error" role="alert">
          Action Items did not load: {error.message}{' '}
          <button type="button" className="sev__print" onClick={reload}>Try again</button>
        </div>
      ) : loading && !data ? (
        <div className="sev__state"><Spinner size={16} /> Loading…</div>
      ) : (
        <>
          {section('Open Action Items', rows.filter(r => !r.closed))}
          {section('Closed Action Items', rows.filter(r => r.closed))}
        </>
      )}
    </div>
  )
}
