/*
 * The classic edit page's form table, drawn the way editdatarecord.jsp draws it: a label column,
 * a help column (the orange ? for popup hints), a required column (*), the value; blue section
 * rules; grouped rows indented one step; Bootstrap 3 inputs; checkboxes as a box plus a
 * btn-default caption. Merge-report rows render whatever the page puts in their slot
 * (renderMerge), so a ported widget appears where classic shows it.
 */
import DocumentUpload, { type UploadTarget } from './DocumentUpload'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import type { ClassicRow, ViewItem } from '../../lib/manifest'
import { fieldKind, looksLikeHtml, type Field, type SignatureValue } from '../../lib/fields'
import { cleanHtml, setSafeHtml } from '../../lib/safeHtml'
import { StatusPill } from './mergeRows'
import { Modal } from '../../ui'
import './classic-form.css'
import { AutoHide } from './slots'
import { formatText } from '../../lib/textFormats'

const pad = (n: number) => String(n).padStart(2, '0')

/** yyyy-mm-dd (or an ISO time) → MM/DD/YYYY, as classic shows a date. */
export function classicDate(v: unknown): string {
  if (typeof v !== 'string' || !v) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.slice(0, 10))
  if (m && v.length <= 10) return `${m[2]}/${m[3]}/${m[1]}`
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return v
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`
}

/** A platform ZonedDateTime string ends with its zone id ("...-07:00[SystemV/MST7]"); Date cannot read that. */
function stripZone(v: string): string {
  return v.replace(/\[[^\]]*\]$/, '')
}

/** A Date/Time field (dateFormat DATE_TIME) as classic prints it read-only: MM/DD/YYYY h:mmAM. */
export function classicFieldDateTime(v: unknown): string {
  if (typeof v !== 'string' || !v) return ''
  const d = new Date(stripZone(v))
  if (Number.isNaN(d.getTime())) return v
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${d.getHours() % 12 || 12}:${pad(d.getMinutes())}${d.getHours() < 12 ? 'AM' : 'PM'}`
}

/** MM/DD/YYYY hh:mm:ssAM TZ, as classic shows a time stamp. */
export function classicDateTime(v: unknown): string {
  if (typeof v !== 'string' || !v) return ''
  const d = new Date(stripZone(v))
  if (Number.isNaN(d.getTime())) return v
  const h = d.getHours() % 12 || 12
  const tz = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName')?.value ?? ''
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${pad(h)}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${d.getHours() < 12 ? 'AM' : 'PM'}${tz ? ` ${tz}` : ''}`
}

/** A signed signature as classic prints it: "Name, 10/14/2026 9:41:20AM MDT" (hour unpadded). */
export function classicSigText(s: SignatureValue | undefined): string {
  if (!s?.signed) return ''
  if (s.system) return '[System]'
  let when = ''
  const d = s.at ? new Date(s.at) : null
  if (d && !Number.isNaN(d.getTime())) {
    const h = d.getHours() % 12 || 12
    const tz = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName')?.value ?? ''
    when = `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${h}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${d.getHours() < 12 ? 'AM' : 'PM'}${tz ? ` ${tz}` : ''}`
  } else if (s.at) when = s.at
  return [s.by, when].filter(Boolean).join(', ')
}

const money = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''
}

function toIds(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(x => String(x))
  if (v === null || v === undefined || v === '') return []
  return [String(v)]
}

/** The read-only text classic shows for a stored value. */
export function classicText(field: Field, value: unknown, rawType?: string, dateFormat?: string): string {
  const kind = fieldKind(field.type)
  // A money field (the entry read may type it as a plain number): $1,234.50.
  if (/NumberMoneyField$/.test(rawType ?? '')) return value === null || value === undefined || value === '' ? '' : money(value)
  // A float field prints as Java does: at least one decimal (1.0, 2.5).
  if (kind === 'number' && /NumberFloatField$/.test(rawType ?? '') && value !== null && value !== undefined && value !== '') {
    const n = Number(value)
    if (isFinite(n)) return Number.isInteger(n) ? n.toFixed(1) : String(n)
  }
  if (kind === 'date') return classicDate(value)
  if (kind === 'datetime') return dateFormat === 'DATE_TIME' ? classicFieldDateTime(value) : classicDateTime(value)
  if (kind === 'money') return value === null || value === undefined || value === '' ? '' : money(value)
  if (kind === 'boolean') return value === true ? 'Yes' : ''
  if (kind === 'select' || kind === 'multiselect' || kind === 'relationship') {
    const ids = toIds(value)
    const labels = ids.map(id => field.options?.find(o => o.value === id)?.label).filter((l): l is string => !!l)
    // Classic prints a relationship's entries sorted by name, case ignored (building Asset).
    if (kind === 'relationship') labels.sort((a, b) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0 })
    return labels.length === ids.length && labels.length ? labels.join(', ') : (field.display ?? '')
  }
  if (field.display && !looksLikeHtml(field.display)) return field.display
  return value === null || value === undefined ? '' : String(value)
}

function HelpIcon({ label, html }: { label: string; html: string }) {
  const [open, setOpen] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open && body.current) setSafeHtml(body.current, html) }, [open, html])
  return (
    <>
      <button type="button" className="rform__helpbtn" aria-label={`Help: ${label}`} title="Help" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="#c47d12" /><text x="8" y="12" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" fontFamily="Arial">?</text></svg>
      </button>
      <Modal open={open} title={label} onClose={() => setOpen(false)}>
        <div ref={body} className="rform__helpbody" />
      </Modal>
    </>
  )
}

function Signature({ field, value, editable, onChange, caption: boxLabel }: { field: Field; value: unknown; editable: boolean; onChange: (v: unknown) => void; caption?: string }) {
  const s = (value || {}) as SignatureValue & { pending?: boolean }
  // pending: the box as ticked here (a box signature can be unticked to clear it, as classic).
  const on = s.pending ?? !!s.signed
  // A signed box: only its signer (or a super) may untick it; everyone else sees the signer's name.
  const locked = !!s.signed && (s as { canClear?: boolean }).canClear === false
  const caption = s.signed && on
    ? classicSigText(s)
    : boxLabel || field.label
  return (
    <label className={`rform__btn rform__sig${!editable ? ' rform__btn--off' : ''}`}>
      <input
        type="checkbox"
        checked={on}
        disabled={!editable || locked}
        onChange={e => onChange({ ...s, pending: e.target.checked })}
      />
      {caption}
    </label>
  )
}

/**
 * A number or money input as classic draws it: the stored value formatted in the box ($1,234.50;
 * a float as Java prints it, 4.0) until it is focused, then the plain number to type over.
 */
function NumberInput({ id, className, value, onChange, money: isMoney, float }: { id: string; className: string; value: unknown; onChange: (v: unknown) => void; money: boolean; float: boolean }) {
  const [editing, setEditing] = useState<string | null>(null)
  const blank = value === null || value === undefined || value === ''
  const n = typeof value === 'number' ? value : Number(value)
  const shown = editing !== null ? editing
    : blank ? ''
    : !Number.isFinite(n) ? String(value)
    : isMoney ? money(n)
    : float && Number.isInteger(n) ? n.toFixed(1) : String(value)
  return (
    <input id={id} type="text" inputMode="decimal" className={className} value={shown}
      onFocus={() => setEditing(blank ? '' : String(value))}
      onBlur={() => setEditing(null)}
      onChange={e => {
        setEditing(e.target.value)
        const t = e.target.value.replace(/[,$\s]/g, '')
        onChange(t === '' ? null : Number.isFinite(Number(t)) ? Number(t) : t)
      }} />
  )
}

export interface ClassicInputProps {
  item: ViewItem
  /** Option ids or labels a classic page script hides (Maestro hiddenOptions). */
  hiddenOptions?: string[]
  value: unknown
  error?: string
  editable: boolean
  onChange: (v: unknown) => void
  /** Show a read-only Status as the classic status pill (Projects, R&M). */
  pillStatus?: boolean
  /** Unsigned signature buttons print nothing (a cancelled incident report, as classic). */
  hideUnsignedButtons?: boolean
}

/** One field's value cell: an input when editable, else the value as classic prints it. */
export function ClassicInput({ item, value, error, editable, onChange, hiddenOptions, pillStatus, hideUnsignedButtons }: ClassicInputProps) {
  const { field, mf } = item
  const kind = fieldKind(field.type)
  const id = `rf-${field.key}`
  const invalid = error ? ' rform__invalid' : ''
  const errEl = error ? <div className="rform__err" role="alert">{error}</div> : null

  if (kind === 'signature') {
    // An unsigned signature the viewer cannot sign prints the platform's placeholder.
    if (!editable && !(value as SignatureValue | null)?.signed) return <div className="rform__static"><span className="inactive">[<i>no data</i>]</span></div>
    // A cancelled incident report hides its unsigned signature buttons; made signatures stay (classic cancel.ts).
    if (hideUnsignedButtons && !(value as SignatureValue | null)?.signed) return null
    return <><Signature field={field} value={value} editable={editable} onChange={onChange} caption={mf?.checkboxLabel} />{errEl}</>
  }

  // A radio Yes / No field: two labelled radios (labels and order from the field), read-only as
  // the chosen label or the platform's placeholder.
  if (kind === 'boolean' && mf?.boolFormat === 'RADIO') {
    const yes = mf.trueLabel || 'Yes'
    const no = mf.falseLabel || 'No'
    if (!editable) {
      if (value !== true && value !== false) return <div className="rform__static"><span className="inactive">[<i>no data</i>]</span></div>
      return <div className="rform__static">{value ? yes : no}</div>
    }
    const opts: Array<[boolean, string]> = mf.trueFirst === false ? [[false, no], [true, yes]] : [[true, yes], [false, no]]
    return (
      <div className="rform__opts" role="radiogroup" aria-label={field.label}>
        {opts.map(([v, label]) => (
          <span key={String(v)} className="rform__opt">
            <input id={`${id}-${v}`} type="radio" name={id} checked={value === v} onChange={() => onChange(v)} />
            <label htmlFor={`${id}-${v}`}>{label}</label>
          </span>
        ))}
        {errEl}
      </div>
    )
  }

  if (!editable) {
    if (kind === 'boolean') {
      return (
        <div className="rform__opts">
          <span className="rform__opt">
            <input type="checkbox" checked={value === true} disabled aria-label={field.label} />
            {mf?.checkboxLabel && <span className="rform__offtext">{mf.checkboxLabel}</span>}
          </span>
        </div>
      )
    }
    const text = classicText(field, value, mf?.rawType, mf?.dateFormat)
    // The status reports (view-only capex / R&M project status) badge the read-only Status field.
    if (pillStatus && field.key === 'status' && text) return <div className="rform__static"><StatusPill label={text} /></div>
    if (pillStatus && field.key === 'irStatus' && text) return (
      <div className="rform__static">
        <StatusPill label={text} kind="incident" />
        {text === 'Cancelled' && <div className="irCancel-note">This incident report was cancelled and cannot be edited.</div>}
      </div>
    )
    // An empty read-only field prints the platform's placeholder.
    if (!text) return <div className="rform__static"><span className="inactive">[<i>no data</i>]</span></div>
    // An HTML memo prints its markup on classic (RFPs and Contracts "Job description"); cleaned here.
    if (/HtmlMemoField$/.test(mf?.rawType ?? '') && typeof value === 'string' && looksLikeHtml(value)) {
      return <div className="rform__static" dangerouslySetInnerHTML={{ __html: cleanHtml(value) }} />
    }
    return <div className="rform__static">{text}</div>
  }

  switch (kind) {
    case 'boolean':
      return (
        <div className="rform__opts">
          <span className="rform__opt">
            <input id={id} type="checkbox" checked={value === true} onChange={e => onChange(e.target.checked)} aria-label={mf?.checkboxLabel ? undefined : field.label} />
            {mf?.checkboxLabel && <label className="rform__btn" htmlFor={id}>{mf.checkboxLabel}</label>}
          </span>
          {errEl}
        </div>
      )
    case 'select': {
      const current = value === null || value === undefined ? '' : String(value)
      // hiddenOptions: an id or label hides an option; "~label" greys it out (still listed, not pickable);
      // "!text" is a note under the select (invoice-lien-upload's Invoice type lock).
      const hid = (hiddenOptions ?? []).filter(h => !/^[~!]/.test(h)).map(h => h.toLowerCase())
      const greyed = (hiddenOptions ?? []).filter(h => h.startsWith('~')).map(h => h.slice(1).toLowerCase())
      const notes = (hiddenOptions ?? []).filter(h => h.startsWith('!')).map(h => h.slice(1))
      const options = (field.options ?? []).filter(o => o.value === current || !(o.inactive || hid.includes(o.value.toLowerCase()) || hid.includes(o.label.toLowerCase())))
      if (current && !options.some(o => o.value === current)) options.unshift({ value: current, label: field.display || current })
      if (mf?.selectFormat === 'RADIO_BUTTONS' || mf?.selectFormat === 'RADIO') {
        return (
          <div className="rform__opts" role="radiogroup" aria-label={field.label}>
            {options.map(o => (
              <span key={o.value} className="rform__opt">
                <input id={`${id}-${o.value}`} type="radio" name={id} checked={current === o.value} onChange={() => onChange(o.value)} />
                <label className="rform__btn" htmlFor={`${id}-${o.value}`}>{o.label}</label>
              </span>
            ))}
            {errEl}
          </div>
        )
      }
      return (
        <>
          <select id={id} className={`rform__select${invalid}`} value={current} onChange={e => onChange(e.target.value)}>
            <option value="" />
            {options.map(o => {
              const off = o.value !== current && greyed.includes(o.label.toLowerCase())
              return <option key={o.value} value={o.value} disabled={off} style={off ? { color: '#8A97A5' } : undefined}>{o.label}</option>
            })}
          </select>
          {notes.length > 0 && <div className="invoiceTypeNote">{notes.map(n => <div key={n}>{n}</div>)}</div>}
          {errEl}
        </>
      )
    }
    case 'multiselect': {
      const ids = toIds(value)
      return (
        <div className="rform__opts" role="group" aria-label={field.label}>
          {(field.options ?? []).filter(o => ids.includes(o.value) || !(o.inactive || (hiddenOptions ?? []).some(h => h.toLowerCase() === o.value.toLowerCase() || h.toLowerCase() === o.label.toLowerCase()))).map(o => (
            <span key={o.value} className="rform__opt">
              <input
                id={`${id}-${o.value}`}
                type="checkbox"
                checked={ids.includes(o.value)}
                onChange={e => onChange(e.target.checked ? [...ids, o.value] : ids.filter(x => x !== o.value))}
              />
              <label className="rform__btn" htmlFor={`${id}-${o.value}`}>{o.label}</label>
            </span>
          ))}
          {(field.options ?? []).length === 0 && <span className="rform__muted">{field.display || ''}</span>}
          {errEl}
        </div>
      )
    }
    case 'relationship': {
      const ids = toIds(value)
      // A foreign key's entries read "Form: Entry"; classic's picker lists the entry name.
      const fk = !!mf?.rawType?.startsWith('FOREIGN_KEY')
      const options = (field.options ?? []).map(o => fk ? { ...o, label: o.label.replace(/^[^:]+: /, '') } : o)
      if (!field.multiple) {
        const current = ids[0] ?? ''
        // The stored entry when the picker does not list it: its name, as classic prints it (the
        // display reads "Record → Entry" for a relationship, "Form: Entry" for a foreign key).
        if (current && !options.some(o => o.value === current)) options.unshift({ value: current, label: (field.display || current).replace(/^.* → /, '').replace(mf?.rawType?.startsWith('FOREIGN_KEY') ? /^[^:]+: / : /$^/, '') })
        return (
          <>
            <select id={id} className={`rform__select${invalid}`} value={current} onChange={e => onChange(e.target.value ? [e.target.value] : [])}>
              <option value="" />
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {errEl}
          </>
        )
      }
      return (
        <div className="rform__opts" role="group" aria-label={field.label}>
          {options.map(o => (
            <span key={o.value} className="rform__opt">
              <input
                id={`${id}-${o.value}`}
                type="checkbox"
                checked={ids.includes(o.value)}
                onChange={e => onChange(e.target.checked ? [...ids, o.value] : ids.filter(x => x !== o.value))}
              />
              <label htmlFor={`${id}-${o.value}`}>{o.label}</label>
            </span>
          ))}
          {errEl}
        </div>
      )
    }
    case 'date':
      return (
        <>
          <input id={id} type="date" className={`rform__input rform__input--date${invalid}`} value={typeof value === 'string' ? value.slice(0, 10) : ''} onChange={e => onChange(e.target.value)} />
          {errEl}
        </>
      )
    case 'datetime': {
      const local = (() => {
        if (typeof value !== 'string' || !value) return ''
        const d = new Date(value)
        return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      })()
      return (
        <>
          <input id={id} type="datetime-local" className={`rform__input${invalid}`} value={local}
            onChange={e => { const d = new Date(e.target.value); onChange(e.target.value && !Number.isNaN(d.getTime()) ? d.toISOString() : null) }} />
          {errEl}
        </>
      )
    }
    case 'money':
    case 'number':
      return (
        <>
          <NumberInput id={id} className={`rform__input rform__input--num${invalid}`} value={value} onChange={onChange}
            money={kind === 'money' || /NumberMoneyField$/.test(mf?.rawType ?? '')} float={/NumberFloatField$/.test(mf?.rawType ?? '')} />
          {mf?.suffix && <span> {mf.suffix}</span>}
          {errEl}
        </>
      )
    case 'memo':
      return (
        <>
          <textarea id={id} className={`rform__textarea${invalid}`} rows={4} placeholder={mf?.placeholder} value={value === null || value === undefined ? '' : String(value)} onChange={e => onChange(e.target.value)} />
          {errEl}
        </>
      )
    default: {
      const size = mf?.size && mf.size > 0 ? mf.size : 40
      return (
        <>
          <input id={id} type="text" className={`rform__input${invalid}`} style={{ width: `${Math.min(Math.round(size * 7.06 + 36.5), 640)}px` }}
            placeholder={mf?.placeholder} value={value === null || value === undefined ? '' : String(value)} onChange={e => onChange(e.target.value)}
            onBlur={mf?.textFormat && mf.textFormat !== 'NONE' ? e => {
              // Classic reformats a phone / state / zip / URL / email field when it changes (FormValidator).
              const f = formatText(mf.textFormat, e.target.value)
              if (f.value !== e.target.value) onChange(f.value)
            } : undefined} />
          {errEl}
        </>
      )
    }
  }
}

/** A merge-report row: `label` draws it in the label column (classic's labelled rows), else full width. */
export interface MergeSlot {
  node: ReactNode
  label?: string
  /** Print the row's help under its label, as classic does on an editable page (invoice upload). */
  help?: boolean
  /** Keep the row when the report prints nothing (classic still draws its label). */
  keep?: boolean
  /** Table rows drawn right after this one. */
  after?: ReactNode
}

export interface ClassicFormProps {
  rows: ClassicRow[]
  draft: Record<string, unknown>
  errors: Record<string, string>
  editable: (item: ViewItem) => boolean
  required: (item: ViewItem) => boolean
  onChange: (key: string, v: unknown) => void
  /** What a merge-report row shows: the ported widget, or null when the row has nothing to show. */
  renderMerge?: (row: Extract<ClassicRow, { kind: 'merge' }>) => MergeSlot | null
  /** Buttons classic puts at the right of a section rule (Projects: Convert to R&M). */
  sectionTools?: (label: string) => ReactNode
  /** What a report adds to the form's first section (project conversion): at the right of its header, a row under it, a card beside its rows. */
  firstSection?: { tools?: ReactNode; lead?: ReactNode; aside?: ReactNode; endsAt?: (row: ClassicRow) => boolean } | null
  /** Full-width rows drawn just above a field's row, by field key. */
  rowsAbove?: Record<string, ReactNode>
  hiddenOptions?: Record<string, string[]>
  /** Read-only Status prints as the classic status pill (Projects, R&M). */
  pillStatus?: boolean
  /** Unsigned signature buttons print nothing (a cancelled incident report, as classic). */
  hideUnsignedButtons?: boolean
  /** Whether the label cell prints the field help (classic: the field is writable, even when a field control locks it). Default: editable. */
  helpShown?: (item: ViewItem) => boolean
  /** Document fields drawn as the classic upload box (Maestro fieldUpload). */
  upload?: UploadTarget | null
}

function StaticContent({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (ref.current) setSafeHtml(ref.current, html) }, [html])
  return <div ref={ref} />
}

export default function ClassicForm({ rows, draft, errors, editable, required, onChange, renderMerge, sectionTools, firstSection, rowsAbove, hiddenOptions, pillStatus, helpShown, upload, hideUnsignedButtons }: ClassicFormProps) {
  const first = firstSection ? rows.findIndex(r => r.kind === 'section') : -1
  const next = rows.findIndex((r, i) => i > first && (r.kind === 'section' || !!firstSection?.endsAt?.(r)))
  const end = next < 0 ? rows.length : next
  const draw = (list: ClassicRow[]) => list.map(r => {
            if (r.kind === 'section') {
              return (
                <tr key={r.id} className={`rform__sect${r.nested ? ' rform__sect--nested' : ''}`}>
                  <td colSpan={4}>
                    <div className="rform__header"><span>{r.label}</span>{sectionTools?.(r.label)}{first >= 0 && r === rows[first] && firstSection?.tools}</div>
                  </td>
                </tr>
              )
            }
            if (r.kind === 'static') {
              return (
                <tr key={r.id} className={`rform__row rform__row--d${r.depth}`} data-key={r.id} data-topid={r.mf.topId}>
                  <td colSpan={4}><StaticContent html={r.mf.staticContent || ''} /></td>
                </tr>
              )
            }
            if (r.kind === 'merge') {
              const slot = renderMerge?.(r)
              if (!slot) return null
              const mergeRow = (
                <tr key={r.id} className={`rform__row rform__slot rform__row--d${r.depth}`} data-key={r.id} data-topid={r.mf.topId} data-kind="merge">
                  {slot.label
                    ? <>
                        <td className="rform__label"><span className="rform__lbl">{slot.label}</span>{slot.help && r.mf.help && !r.mf.popupHint ? <><br /><span className="hint" dangerouslySetInnerHTML={{ __html: cleanHtml(r.mf.help) }} /></> : null}</td>
                        <td className="rform__help" />
                        <td className="rform__req" />
                        <td className="rform__val">{slot.keep ? <div className="rform__mergebody">{slot.node}</div> : <AutoHide>{slot.node}</AutoHide>}</td>
                      </>
                    : <td colSpan={4}><AutoHide>{slot.node}</AutoHide></td>}
                </tr>
              )
              return slot.after ? <Fragment key={r.id}>{mergeRow}{slot.after}</Fragment> : mergeRow
            }
            const { item } = r
            const f = item.field
            const mf = item.mf
            const isEditable = editable(item)
            const isReq = required(item) && isEditable
            const kind = fieldKind(f.type)
            const wide = mf?.longLabel
            const cell = upload && upload.keys.includes(f.key) ? (
              <DocumentUpload target={upload} fieldKey={f.key} value={draft[f.key]} />
            ) : (
              <ClassicInput item={item} value={draft[f.key]} error={errors[f.key]} editable={isEditable} onChange={v => onChange(f.key, v)} hiddenOptions={hiddenOptions?.[f.key]} pillStatus={pillStatus} hideUnsignedButtons={hideUnsignedButtons} />
            )
            if (wide) {
              return (
                <tr key={r.id} className={`rform__row rform__long rform__row--d${r.depth}`} data-key={f.key} data-topid={mf?.topId}>
                  <td colSpan={4}>
                    <div><label className="rform__lbl" htmlFor={`rf-${f.key}`} style={{ fontWeight: 700 }}>{f.label}</label>{isReq && ' *'}</div>
                    {cell}
                  </td>
                </tr>
              )
            }
            const above = rowsAbove?.[f.key]
            const row = (
              <tr key={r.id} className={`rform__row rform__row--d${r.depth}`} data-key={f.key} data-topid={mf?.topId} data-kind={kind}>
                <td className="rform__label"><label htmlFor={`rf-${f.key}`}>{f.label}</label>{mf?.help && !mf.popupHint && (helpShown ? helpShown(item) : isEditable) ? <><br /><span className="hint" dangerouslySetInnerHTML={{ __html: cleanHtml(mf.help) }} /></> : null}</td>
                <td className="rform__help">{mf?.help && mf.popupHint && (helpShown ? helpShown(item) : isEditable) ? <HelpIcon label={f.label} html={mf.help} /> : null}</td>
                <td className="rform__req">{isReq ? '*' : ''}</td>
                <td className="rform__val">{cell}</td>
              </tr>
            )
            return above ? <Fragment key={r.id}>{above}{row}</Fragment> : row
          })
  return (
    <div className="rform">
      <table className="rform__table">
        <tbody>
          {first < 0 ? draw(rows) : (
            <>
              {draw(rows.slice(0, first + 1))}
              {firstSection?.aside ? (
                // The section's rows in a nested table, the card at their right (classic's #pjLinkedRow).
                <tr id="pjLinkedRow">
                  <td colSpan={4} style={{ padding: 0 }}>
                    <div className="pjLinked-split">
                      <table className="rform__table pjLinked-form"><tbody>{firstSection.lead}{draw(rows.slice(first + 1, end))}</tbody></table>
                      {firstSection.aside}
                    </div>
                  </td>
                </tr>
              ) : <>{firstSection?.lead}{draw(rows.slice(first + 1, end))}</>}
              {draw(rows.slice(end))}
            </>
          )}
        </tbody>
      </table>
    </div>
  )
}

