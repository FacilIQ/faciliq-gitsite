import { useMemo, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { BASENAME } from '../../lib/base'
import { displayText, fieldKind, formLabel, type Entry, type Field, type RecordForm, type SignatureValue } from '../../lib/fields'
import { listColumns } from '../../lib/manifest'
import { useMaestro } from '../../lib/useMaestro'
import Spinner from '../../ui/Spinner'

/*
 * A property form tab as the classic platform list draws it (the merge report's header, then the
 * form's own list): the tab's title with Print, "+ <Item>" on the right, and the list with the
 * #CFDBE6 header in #195080 bold, sortable column headers, striped rows and an Edit pencil.
 * Columns are the form's summary columns (the manifest's), as the classic list shows them.
 */

interface FormData {
  canEdit?: boolean
  entries: Entry[]
}

/** "+ Note", "+ Action Item"… from the tab name, as the classic header buttons read. */
const ADD_LABEL: Record<string, string> = {
  globalNotes: 'Note',
  globalDocuments: 'Document',
  globalPhotos: 'Photo',
  actionItemsForm: 'Action Item',
  incidentReport: 'IR',
  externalAgreements: 'External Agreement',
}

const MONTHS_PAD = (n: number) => String(n).padStart(2, '0')

/** Classic list text: dates as MM/DD/YYYY, signatures as "Name, MM/DD/YYYY hh:mm AM". */
export function classicText(f: Field | undefined): string {
  let sig: SignatureValue | null = null
  if (f && fieldKind(f.type) === 'signature') {
    const v = f.value as SignatureValue | null
    if (v && typeof v === 'object' && 'signed' in v) sig = v
    else {
      // The list read gives the display "Signed by <name> <ISO time>" (or "" when unsigned).
      const m = /^Signed(?: by (.+?))?(?: (\d{4}-\d{2}-\d{2}T[\d:.]+Z?))?$/.exec(String(f.display ?? '').trim())
      sig = m ? { signed: true, by: m[1], at: m[2] } : { signed: false }
    }
  }
  if (sig) {
    if (!sig.signed) return ''
    const d = sig.at ? new Date(sig.at) : null
    if (!d || isNaN(d.getTime())) return sig.by || 'Signed'
    const h = d.getHours() % 12 || 12
    const when = `${MONTHS_PAD(d.getMonth() + 1)}/${MONTHS_PAD(d.getDate())}/${d.getFullYear()} ${MONTHS_PAD(h)}:${MONTHS_PAD(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`
    return sig.by ? `${sig.by}, ${when}` : when
  }
  const text = displayText(f)
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (date) return `${date[2]}/${date[3]}/${date[1]}`
  return text
}

/** Sort key: dates and timestamps sort by time, numbers by value, the rest by text. */
function sortKey(f: Field | undefined): string | number {
  const text = displayText(f)
  const iso = /(\d{4}-\d{2}-\d{2})(T[\d:.]+Z)?/.exec(text)
  if (iso) return iso[0]
  const n = Number(text.replace(/[$,%]/g, ''))
  if (text && !isNaN(n)) return n
  return text.toLowerCase()
}

export function ClassicListTab({ recordId, form, title }: { recordId: string; form: RecordForm; title: string }) {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<FormData>('form', { recordId, form: form.name })
  const entries = data?.entries ?? []
  const base = `/properties/${encodeURIComponent(recordId)}/${encodeURIComponent(form.name)}`
  const canEdit = data?.canEdit !== false && form.canEdit !== false
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)

  const columns = useMemo(() => listColumns(form.name, entries), [form.name, entries])
  const rows = useMemo(() => {
    if (!sort) return entries
    return [...entries].sort((a, b) => {
      const x = sortKey(a.fields[sort.key])
      const y = sortKey(b.fields[sort.key])
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [entries, sort])

  const open = (e: MouseEvent, entry: Entry) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(`${base}/${encodeURIComponent(entry.id)}`)
  }
  const addLabel = ADD_LABEL[form.name] || title.replace(/s$/, '')

  return (
    <div className="sev">
      <div className="sev__title">
        <h2>{title}</h2>
        <button type="button" className="sev__print" onClick={() => window.print()}>Print</button>
      </div>
      {canEdit && (
        <div className="sev__header sev__header--end">
          <button type="button" className="btn btn-default" onClick={() => navigate(`${base}/new`)}>
            <span className="sev__plus">+</span> {addLabel}
          </button>
        </div>
      )}
      {error ? (
        <div className="sev__error" role="alert">
          {formLabel(form.name)} did not load: {error.message}{' '}
          <button type="button" className="sev__print" onClick={reload}>Try again</button>
        </div>
      ) : loading && !data ? (
        <div className="sev__state"><Spinner size={16} /> Loading…</div>
      ) : (
        <div className="sev__scroll">
          <table className="sev__table">
            <thead>
              <tr>
                {columns.map(c => (
                  <th key={c.key}>
                    <button
                      type="button"
                      className="sev__sort"
                      onClick={() => setSort(s => ({ key: c.key, dir: s?.key === c.key ? (s.dir === 1 ? -1 : 1) : 1 }))}
                      aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                    >
                      {c.label || c.key}
                    </button>
                  </th>
                ))}
                <th className="sev__edit">Edit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(entry => (
                <tr key={entry.id} className="sev__row" onClick={e => { if (!(e.target as HTMLElement).closest('a,button')) navigate(`${base}/${encodeURIComponent(entry.id)}`) }}>
                  {columns.map(c => {
                    const f = entry.fields[c.key]
                    const text = classicText(f)
                    const kind = String(f?.type || '')
                    // Documents and photos keep their links; the rest is the classic list's text.
                    return (
                      <td key={c.key}>
                        {fieldKind(kind) === 'document' ? <FieldValue field={f} /> : text}
                      </td>
                    )
                  })}
                  <td className="sev__edit">
                    <a href={BASENAME + `${base}/${encodeURIComponent(entry.id)}`} onClick={e => open(e, entry)} title={canEdit ? 'Edit' : 'View'} aria-label={canEdit ? 'Edit' : 'View'}>
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12.1 1.3a1 1 0 0 1 1.4 0l1.2 1.2a1 1 0 0 1 0 1.4L5.4 13.2 1.5 14.5l1.3-3.9 9.3-9.3zM3.6 11.2l-.6 1.8 1.8-.6 8.4-8.4-1.2-1.2-8.4 8.4z" /></svg>
                    </a>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={columns.length + 1} className="sev__empty">No {title.toLowerCase()} yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
