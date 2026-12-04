import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import {
  fieldKind, formLabel, isEditableKind,
  type Entry, type Field, type FieldKind, type FormData, type SignatureValue,
} from '../../lib/fields'
import {
  Button, Card, Checkbox, DateInput, EmptyState, ErrorState, FormField, MoneyInput, NumberInput,
  PageHeader, Select, Spinner, TextArea, TextInput,
} from '../../ui'

type Values = Record<string, unknown>

/** Where Cancel and the back link go: the record, on this form's tab. */
export function recordTabPath(recordId: string, form: string): string {
  return `/properties/${encodeURIComponent(recordId)}?tab=${encodeURIComponent(form)}`
}

function entryPath(recordId: string, form: string, entryId: string): string {
  return `/properties/${encodeURIComponent(recordId)}/${encodeURIComponent(form)}/${encodeURIComponent(entryId)}`
}

// ------------------------------------------------------------------ value helpers

function blankValue(kind: FieldKind): unknown {
  if (kind === 'boolean') return false
  if (kind === 'multiselect' || kind === 'relationship') return []
  if (kind === 'number' || kind === 'money') return null
  return ''
}

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (v === null || v === undefined || v === '') return null
  const n = Number(String(v).replace(/[,$\s]/g, ''))
  return Number.isFinite(n) ? n : null
}

function toIds(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(x => String(x))
  if (v === null || v === undefined || v === '') return []
  return [String(v)]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** ISO → the `yyyy-MM-ddTHH:mm` a datetime-local input wants, in the browser's zone. */
function isoToLocal(v: unknown): string {
  if (typeof v !== 'string' || !v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function localToIso(s: string): string | null {
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** What the Maestro is sent for one key: blanks become null except for text. */
function outgoing(kind: FieldKind, v: unknown): unknown {
  if (v === '' && kind !== 'text' && kind !== 'memo') return null
  return v
}

function initialValues(entry: Entry, blank: boolean): Values {
  const out: Values = {}
  for (const f of Object.values(entry.fields)) {
    out[f.key] = blank ? blankValue(fieldKind(f.type)) : f.value ?? null
  }
  return out
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** BAD_FIELDS detail names the keys; pick out the ones this entry has. */
function badKeys(message: string, entry: Entry): string[] {
  const keys = Object.keys(entry.fields)
  const tokens = new Set(message.split(/[^A-Za-z0-9_]+/).filter(Boolean))
  return keys.filter(k => tokens.has(k))
}

// ------------------------------------------------------------------ field inputs

function ReadOnlyField({ field }: { field: Field }) {
  const kind = fieldKind(field.type)
  let body = <FieldValue field={field} empty="—" />
  if (kind === 'signature') {
    const s = (field.value || {}) as SignatureValue
    body = s.signed
      ? <>Signed{s.by ? ` by ${s.by}` : ''}{s.at ? ` on ${new Date(s.at).toLocaleString()}` : ''}</>
      : <span className="muted">Not signed</span>
  }
  return (
    <div className={`field${kind === 'memo' || kind === 'json' ? ' formgrid__wide' : ''}`}>
      <span className="field__label">{field.label}</span>
      <div className="field__static">{body}</div>
    </div>
  )
}

function FieldInput({ field, value, onChange, error }: {
  field: Field
  value: unknown
  onChange: (v: unknown) => void
  error?: string
}) {
  const kind = fieldKind(field.type)
  if (!field.writable || !isEditableKind(kind)) return <ReadOnlyField field={field} />

  const common = { label: field.label, name: field.key, error }
  switch (kind) {
    case 'boolean':
      return <Checkbox {...common} checked={value === true} onChange={onChange} />
    case 'select': {
      const current = value === null || value === undefined ? '' : String(value)
      const options = [...(field.options ?? [])]
      if (current && !options.some(o => o.value === current)) {
        options.unshift({ value: current, label: field.display || current })
      }
      return <Select {...common} value={current} onChange={onChange} options={options} placeholder="" />
    }
    case 'multiselect': {
      const ids = toIds(value)
      const options = field.options ?? []
      return (
        <fieldset className={`field optgroup${error ? ' field--error' : ''}`}>
          <legend className="field__label">{field.label}</legend>
          {options.length === 0 && <p className="field__hint">{field.display || 'No options available.'}</p>}
          {options.map(o => (
            <Checkbox
              key={o.value}
              label={o.label}
              checked={ids.includes(o.value)}
              onChange={on => onChange(on ? [...ids, o.value] : ids.filter(id => id !== o.value))}
            />
          ))}
          {error && <p className="field__error">{error}</p>}
        </fieldset>
      )
    }
    case 'date':
      return <DateInput {...common} value={typeof value === 'string' ? value.slice(0, 10) : ''} onChange={onChange} />
    case 'datetime':
      return (
        <FormField {...common}>
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              name={field.key}
              className="input"
              type="datetime-local"
              value={isoToLocal(value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={e => onChange(localToIso(e.target.value))}
            />
          )}
        </FormField>
      )
    case 'money':
      return <MoneyInput {...common} value={toNumber(value)} onChange={onChange} />
    case 'number':
      return <NumberInput {...common} value={toNumber(value)} onChange={onChange} />
    case 'memo':
      return (
        <TextArea
          {...common}
          className="formgrid__wide"
          value={value === null || value === undefined ? '' : String(value)}
          onChange={onChange}
        />
      )
    default:
      return <TextInput {...common} value={value === null || value === undefined ? '' : String(value)} onChange={onChange} />
  }
}

// ------------------------------------------------------------------ the editor

type Load =
  | { state: 'loading' }
  | { state: 'error'; error: ApiError }
  | { state: 'none'; reason: string }
  | { state: 'ready'; entry: Entry }

export interface EntryEditorProps {
  recordId: string
  form: string
  /** An entry id, 'new' for a new entry on a multi form, or omitted for a single-entry form. */
  entryId?: string
  /** Shown above the form after a redirect (e.g. "Saved." after creating). */
  flash?: string
  /** Cancel's destination; omit to hide Cancel (inline use). */
  onCancel?: () => void
  /** Called with the saved entry; `created` when it did not exist before. */
  onSaved?: (entry: Entry, created: boolean) => void
}

export function EntryEditor({ recordId, form, entryId, flash, onCancel, onSaved }: EntryEditorProps) {
  const isNew = entryId === 'new'
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [base, setBase] = useState<Values>({})
  const [draft, setDraft] = useState<Values>({})
  const [saving, setSaving] = useState(false)
  const [banner, setBanner] = useState<{ tone: 'good' | 'alert'; text: string } | null>(flash ? { tone: 'good', text: flash } : null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const seq = useRef(0)

  const adopt = useCallback((source: Entry, blank: boolean) => {
    // A new entry borrows an existing entry's fields for their types and options only:
    // strip its values so nothing of that entry shows, read-only fields included.
    const entry: Entry = blank
      ? {
          id: 'new',
          fields: Object.fromEntries(Object.values(source.fields).map(f => [
            f.key, { ...f, value: blankValue(fieldKind(f.type)), display: '' },
          ])),
        }
      : source
    const values = initialValues(entry, blank)
    setBase(values)
    setDraft(values)
    setFieldErrors({})
    setLoad({ state: 'ready', entry })
  }, [])

  useEffect(() => {
    const mine = ++seq.current
    setLoad({ state: 'loading' })
    const run = async () => {
      if (entryId && !isNew) {
        const data = await maestroGet<FormData>('form', { recordId, form, entryId })
        const entry = data.entries[0]
        return entry ? { entry, blank: false } : { none: 'This entry was not found.' }
      }
      const list = await maestroGet<FormData>('form', { recordId, form })
      const first = list.entries[0]
      if (!isNew) {
        return first ? { entry: first, blank: false } : { none: 'This form has no entry for this property yet.' }
      }
      // A new entry needs the form's fields and options; borrow them from an existing entry.
      if (!first) return { none: 'The first entry on this form cannot be added here yet. Use the classic FacilIQ page.' }
      const one = await maestroGet<FormData>('form', { recordId, form, entryId: first.id })
      return { entry: one.entries[0] ?? first, blank: true }
    }
    run()
      .then(r => {
        if (mine !== seq.current) return
        if ('none' in r) setLoad({ state: 'none', reason: r.none as string })
        else adopt(r.entry as Entry, r.blank as boolean)
      })
      .catch((e: unknown) => {
        if (mine !== seq.current) return
        setLoad({ state: 'error', error: e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.') })
      })
    return () => { if (mine === seq.current) seq.current++ }
  }, [recordId, form, entryId, isNew, attempt, adopt])

  if (load.state === 'loading') return <div className="dt__state"><Spinner /></div>
  if (load.state === 'error') {
    const title = load.error.code === 'NOT_FOUND' ? 'Not found' : 'This entry did not load'
    return <ErrorState title={title} message={load.error.message} onRetry={() => setAttempt(n => n + 1)} />
  }
  if (load.state === 'none') {
    return <EmptyState title="Nothing to edit" message={load.reason} action={onCancel && <Button variant="secondary" onClick={onCancel}>Back</Button>} />
  }

  const entry = load.entry
  const fields = Object.values(entry.fields)
  const changed = fields.filter(f => !same(draft[f.key], base[f.key]))
  const anyWritable = fields.some(f => f.writable && isEditableKind(fieldKind(f.type)))

  async function save(e: FormEvent) {
    e.preventDefault()
    if (changed.length === 0) {
      setBanner({ tone: 'good', text: 'Nothing changed.' })
      return
    }
    const values: Values = {}
    for (const f of changed) values[f.key] = outgoing(fieldKind(f.type), draft[f.key])
    setSaving(true)
    setBanner(null)
    setFieldErrors({})
    try {
      const saved = await maestroPost<Entry>('save', {
        recordId,
        form,
        ...(isNew ? {} : { entryId: entry.id }),
        values,
      })
      adopt(saved, false)
      setBanner({ tone: 'good', text: 'Saved.' })
      onSaved?.(saved, isNew)
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : 'Save failed.')
      if (apiErr.code === 'BAD_FIELDS') {
        const keys = badKeys(apiErr.message, entry)
        const errs: Record<string, string> = {}
        for (const k of keys) errs[k] = 'This field could not be saved.'
        setFieldErrors(errs)
        const labels = keys.map(k => entry.fields[k]?.label || k)
        setBanner({ tone: 'alert', text: labels.length ? `Not saved. Check: ${labels.join(', ')}.` : 'Not saved. Some fields could not be set.' })
      } else {
        setBanner({ tone: 'alert', text: apiErr.message })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} noValidate>
      {banner && (
        <div className={`banner banner--${banner.tone}`} role={banner.tone === 'alert' ? 'alert' : 'status'}>
          {banner.text}
        </div>
      )}
      <div className="formgrid">
        {fields.map(f => (
          <FieldInput
            key={f.key}
            field={f}
            value={draft[f.key]}
            error={fieldErrors[f.key]}
            onChange={v => setDraft(d => ({ ...d, [f.key]: v }))}
          />
        ))}
      </div>
      {(anyWritable || onCancel) && (
        <div className="formactions">
          {anyWritable && (
            <Button type="submit" loading={saving} disabled={changed.length === 0}>
              {isNew ? 'Create' : 'Save'}
            </Button>
          )}
          {anyWritable && changed.length > 0 && !saving && (
            <Button variant="ghost" onClick={() => { setDraft(base); setFieldErrors({}) }}>Undo changes</Button>
          )}
          {onCancel && <Button variant="secondary" onClick={onCancel}>Cancel</Button>}
          {changed.length > 0 && <span className="muted">{changed.length} unsaved change{changed.length === 1 ? '' : 's'}</span>}
        </div>
      )}
    </form>
  )
}

/** Route: /properties/:id/:form/:entryId ('new' creates on a multi form). */
export default function EntryEditorPage() {
  const { id = '', form = '', entryId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const flash = (location.state as { flash?: string } | null)?.flash
  const back = recordTabPath(id, form)
  const label = formLabel(form)

  return (
    <>
      <PageHeader
        title={entryId === 'new' ? `New ${label} entry` : label}
        subtitle={<Link to={back}>Back to the property</Link>}
      />
      <Card>
        <EntryEditor
          key={`${id}|${form}|${entryId}`}
          recordId={id}
          form={form}
          entryId={entryId}
          flash={flash}
          onCancel={() => navigate(back)}
          onSaved={(saved, created) => {
            if (created) navigate(entryPath(id, form, saved.id), { replace: true, state: { flash: 'Created.' } })
          }}
        />
      </Card>
    </>
  )
}
