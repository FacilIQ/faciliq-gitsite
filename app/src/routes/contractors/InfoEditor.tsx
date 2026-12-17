import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '../../lib/useMaestro'
import { controlLock, fieldKind, isEditableKind, type Entry, type Field, type SignatureValue } from '../../lib/fields'
import { viewSections } from '../../lib/manifest'
import { FieldInput, badKeys, initialValues, outgoing, same } from '../properties/EntryEditor'
import { Button, Checkbox, ErrorState, Spinner } from '../../ui'
import { ENTRY_LOCK_CODES, keepTyping, rebase, refusals, refusedFor } from '../../lib/rebase'
import EditClashes, { ValueText, type Clash } from '../properties/EditClashes'
import { getInfoForm, saveInfo } from './staffApi'

/*
 * Edit Vendor/Contractor Info as staff, with the rules of the classic edit page: the tenant's
 * Required (lifted while Archive Contractor is ticked), field controls on the stored values
 * (Address, City, … are read-only once the contractor is archived), and only the fields staff type
 * there. Selected Properties is edited on its own tab. The Maestro re-checks everything.
 */

const FORM = 'vendorContractorInfo'
type Values = Record<string, unknown>

/** What the editor needs from the server: the entry, the keys it may type, what stays classic. */
export interface EditForm {
  entry: Entry
  editKeys: string[]
  classicOnly: string[]
}

/** Load and save calls; staff by default, the contractor's own record passes its own. */
export interface InfoEditorApi {
  load: () => Promise<EditForm>
  /** `seen`: what the form loaded for those keys; the Maestro refuses a save over a value it no longer holds. */
  save: (values: Values, seen: Values) => Promise<EditForm>
}

/**
 * A signature the caller may sign here (Authorized Signature), as the classic signature box: tick
 * to sign as yourself on Save, untick to clear. The draft holds true / false.
 */
function SignField({ field, checked, onChange, error }: { field: Field; checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  const s = (field.value || {}) as SignatureValue
  return (
    <div className="field">
      <span className="field__label">{field.label}</span>
      <Checkbox label={checked && s.signed ? `Signed${s.by ? ` by ${s.by}` : ''}${s.at ? ` on ${new Date(s.at).toLocaleString()}` : ''}` : 'Sign'} name={field.key} error={error} checked={checked} onChange={v => onChange(v === true)} />
    </div>
  )
}

const isBlank = (v: unknown) =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)

/** What differs between the forms this editor serves (Vendor/Contractor Info by default). */
export interface InfoEditorForm {
  /** Manifest name (sections, showWhen). */
  form: string
  /** Checkbox that lifts Required while checked (AGENTS.md "Archiving"); none when absent. */
  archiveKey?: string
  /** Banner while the archive box is being ticked. */
  archiveNote?: string
  /** Fields never shown here (edited elsewhere). */
  excludeKeys?: string[]
  /** The form's sections, for a form without a manifest: fields they do not name follow unlabelled. */
  sections?: Array<{ label: string; keys: string[]; hidden?: (draft: Values) => boolean }>
}

/** The form's fields in spec.sections; a section whose rule hides it is left out, as on the classic page. */
function specSections(spec: InfoEditorForm, fields: Field[], draft: Values) {
  const list = spec.sections || []
  const named = new Set(list.flatMap(s => s.keys))
  const byKey = new Map(fields.map(f => [f.key, f]))
  return [
    ...list.filter(s => !s.hidden?.(draft)).map((s, i) => ({
      id: `s${i}`, label: s.label, nested: false,
      items: s.keys.flatMap(k => { const field = byKey.get(k); return field ? [{ field }] : [] }),
    })),
    { id: 'rest', label: '', nested: false, items: fields.filter(f => !named.has(f.key)).map(field => ({ field })) },
  ]
}

const VCI_FORM: InfoEditorForm = {
  form: FORM,
  archiveKey: 'archived',
  archiveNote: 'Archiving: required fields are not checked while Archive Contractor is ticked.',
  excludeKeys: ['selProperties'],
}

export default function InfoEditor({ contractorId, classicUrl, onDone, api, spec = VCI_FORM }: {
  contractorId: string
  classicUrl: string
  spec?: InfoEditorForm
  /** Leave edit mode; `saved` when something was stored (the record view reloads). No button when absent. */
  onDone?: (saved: boolean) => void
  api?: InfoEditorApi
}) {
  const [form, setForm] = useState<EditForm | null>(null)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [base, setBase] = useState<Values>({})
  const [draft, setDraft] = useState<Values>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [banner, setBanner] = useState<{ tone: 'good' | 'alert'; text: ReactNode } | null>(null)
  const [clashes, setClashes] = useState<Clash[]>([])
  // Keys refused as changed that read back the same: not compared again, so the save cannot loop.
  const uncompared = useRef<string[]>([])
  const draftRef = useRef<Values>({})
  draftRef.current = draft
  const [errors, setErrors] = useState<Record<string, string>>({})

  const calls: InfoEditorApi = api ?? { load: () => getInfoForm(contractorId), save: (values, seen) => saveInfo(contractorId, values, seen) }

  const valuesOf = (f: EditForm) => {
    const v = initialValues(f.entry, false)
    // Signatures edit as a box: signed or not.
    for (const fl of Object.values(f.entry.fields)) {
      if (fieldKind(fl.type) === 'signature') v[fl.key] = !!(fl.value as SignatureValue | null)?.signed
    }
    return v
  }

  const adopt = (f: EditForm) => {
    const v = valuesOf(f)
    uncompared.current = []
    setClashes([])
    setForm(f)
    setBase(v)
    setDraft(v)
    setErrors({})
  }

  useEffect(() => {
    let live = true
    setLoadError(null)
    calls.load()
      .then(f => { if (live) adopt(f) })
      .catch(e => { if (live) setLoadError(e instanceof ApiError ? e : new ApiError(String(e))) })
    return () => { live = false }
  }, [contractorId, attempt])

  if (loadError) return <ErrorState title="The edit form did not load" message={loadError.message} onRetry={() => setAttempt(n => n + 1)} />
  if (!form) return <div className="dt__state"><Spinner /></div>

  const entry: Entry = form.entry
  const exclude = spec.excludeKeys || []
  const fields = Object.values(entry.fields).filter(f => !exclude.includes(f.key))
  const ak = spec.archiveKey
  const archiving = !!ak && (base[ak] === true || draft[ak] === true)
  const signable = (f: Field) => fieldKind(f.type) === 'signature'
  const editable = (f: Field) => f.writable && form.editKeys.includes(f.key) && (isEditableKind(fieldKind(f.type), f) || signable(f)) && !controlLock(f, base)
  const required = (f: Field) => !!f.required && !archiving
  const changed = fields.filter(f => !same(draft[f.key], base[f.key]))
  const sections = (spec.sections
    ? specSections(spec, fields, draft)
    : viewSections(spec.form, { ...entry, fields: Object.fromEntries(fields.map(f => [f.key, f])) }, draft).map(s => ({ id: s.id, label: s.label, nested: s.nested, items: s.items.map(i => ({ field: i.field })) })))
    .map(s => ({ ...s, items: s.items.filter(i => controlLock(i.field, base) !== 'hidden') }))
    .filter(s => s.items.length > 0)

  /** Refused because the entry changed or locked meanwhile: read it again and put the user's edits on top. */
  async function mergeFresh(err: ApiError): Promise<boolean> {
    const whole = ENTRY_LOCK_CODES.includes(err.code)
    const refused = refusedFor(err.code === 'BAD_FIELDS' ? refusals(err.message) : {})
    if (!whole && !refused.changed.length && !refused.locked.length) return false
    const next = await calls.load()
    const nextBase = valuesOf(next)
    const now = draftRef.current
    const r = rebase(base, now, nextBase, k => {
      const fl = next.entry.fields[k]
      return !whole && !!fl && fl.writable && next.editKeys.includes(k) && !refused.locked.includes(k) && !controlLock(fl, nextBase)
    })
    uncompared.current = refused.changed.filter(k => same(base[k], nextBase[k]))
    const nameOf = (k: string) => entry.fields[k]?.label || k
    const signed = (k: string, v: unknown) => (fieldKind(entry.fields[k]?.type) === 'signature' ? { signed: v === true } : v)
    setForm(next)
    setBase(nextBase)
    setDraft(r.draft)
    setErrors({})
    setClashes(r.clashes.map(k => ({ key: k, label: nameOf(k), field: next.entry.fields[k], mine: signed(k, now[k]), theirs: nextBase[k] })))
    const left = Object.keys(r.draft).some(k => !same(r.draft[k], nextBase[k]))
    setBanner({ tone: 'alert', text: <>
      {whole && <div>{err.message}</div>}
      {r.lost.map(k => <div key={k}>{nameOf(k)} was locked while you were editing. Your change to it (<ValueText field={entry.fields[k]} value={signed(k, now[k])} />) was not saved.</div>)}
      {r.clashes.length > 0 && <div>Not saved. {r.clashes.map(nameOf).join(', ')} changed while you were editing. Choose which to keep below, then save.</div>}
      {!r.clashes.length && left && <div>{r.lost.length || whole ? 'Your other changes are still here and not saved yet. Save again to keep them.' : 'Not saved: this was updated while you were editing. Your changes are still here. Save again.'}</div>}
    </> })
    return true
  }

  function settle(c: Clash, keepMine: boolean) {
    if (!keepMine) setDraft(d => ({ ...d, [c.key]: c.theirs }))
    const rest = clashes.filter(x => x.key !== c.key)
    setClashes(rest)
    if (!rest.length) setBanner(null)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (clashes.length) return setBanner({ tone: 'alert', text: `Not saved. Choose which to keep for: ${clashes.map(c => c.label).join(', ')}.` })
    if (!changed.length) return setBanner({ tone: 'good', text: 'Nothing changed.' })
    // Every Required field on the page, as the classic Save checks them (not only the changed ones);
    // a field the form hides (showWhen, field control) is not required there.
    const shown = new Set(sections.flatMap(s => s.items.map(i => i.field.key)))
    const missing = fields.filter(f => shown.has(f.key) && required(f) && editable(f) && fieldKind(f.type) !== 'boolean' && isBlank(draft[f.key]))
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map(f => [f.key, 'Required.'])))
      return setBanner({ tone: 'alert', text: `Not saved. Fill in: ${missing.map(f => f.label).join(', ')}.` })
    }
    const values: Values = {}
    const seen: Values = {}
    for (const f of changed) {
      values[f.key] = outgoing(fieldKind(f.type), draft[f.key])
      if (!uncompared.current.includes(f.key)) seen[f.key] = base[f.key] ?? null
    }
    const sent = draft
    setSaving(true)
    setBanner(null)
    setErrors({})
    try {
      const next = await calls.save(values, seen)
      const typing = draftRef.current
      adopt(next)
      // Typed while the save was running: still there, still unsaved.
      setDraft(d => keepTyping(d, sent, typing))
      setSaved(true)
      setBanner({ tone: 'good', text: 'Saved.' })
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : 'Save failed.')
      if (await mergeFresh(apiErr).catch(() => false)) return
      const keys = badKeys(apiErr.message, entry)
      const labels = keys.map(k => entry.fields[k]?.label || k)
      if (apiErr.code === 'REQUIRED') {
        setErrors(Object.fromEntries(keys.map(k => [k, 'Required.'])))
        setBanner({ tone: 'alert', text: `Not saved. Fill in: ${labels.join(', ')}.` })
      } else if (apiErr.code === 'BAD_FIELDS' || apiErr.code === 'READ_ONLY') {
        setErrors(Object.fromEntries(keys.map(k => [k, 'This field could not be saved.'])))
        setBanner({ tone: 'alert', text: labels.length ? `Not saved. Check: ${labels.join(', ')}.` : apiErr.message })
      } else {
        setBanner({ tone: 'alert', text: apiErr.message })
      }
    } finally {
      setSaving(false)
    }
  }

  function change(key: string, v: unknown) {
    setDraft(d => ({ ...d, [key]: v }))
    if (errors[key]) setErrors(es => { const n = { ...es }; delete n[key]; return n })
  }

  return (
    <form onSubmit={save} noValidate>
      {banner && <div className={`banner banner--${banner.tone}`} role={banner.tone === 'alert' ? 'alert' : 'status'}>{banner.text}</div>}
      <EditClashes clashes={clashes} onPick={settle} />
      {ak && spec.archiveNote && draft[ak] === true && base[ak] !== true && (
        <div className="banner banner--warn" role="status">{spec.archiveNote}</div>
      )}
      {sections.map(s => (
        <section key={s.id} className="fsection">
          {s.label && <h3 className={`fsection__title${s.nested ? ' fsection__title--nested' : ''}`}>{s.label}</h3>}
          <div className="formgrid">
            {s.items.map(({ field }) => signable(field) && editable(field) ? (
              <SignField key={field.key} field={field} checked={draft[field.key] === true} error={errors[field.key]} onChange={v => change(field.key, v)} />
            ) : (
              <FieldInput
                key={field.key}
                field={field}
                value={draft[field.key]}
                error={errors[field.key]}
                editable={editable(field)}
                required={required(field)}
                onChange={v => change(field.key, v)}
              />
            ))}
          </div>
        </section>
      ))}
      {form.classicOnly.length > 0 && (
        <p className="muted">
          Edited on the classic page: {form.classicOnly.join(', ')}.{' '}
          {classicUrl && <a href={classicUrl} target="_blank" rel="noopener noreferrer">Open in classic</a>}
        </p>
      )}
      <div className="formactions">
        <Button type="submit" loading={saving} disabled={!changed.length}>Save</Button>
        {changed.length > 0 && !saving && <Button variant="ghost" onClick={() => { setDraft(base); setErrors({}); setClashes([]); setBanner(null) }}>Undo changes</Button>}
        {onDone && <Button variant="secondary" onClick={() => onDone(saved)}>{saved ? 'Done' : 'Cancel'}</Button>}
        {changed.length > 0 && <span className="muted">{changed.length} unsaved change{changed.length === 1 ? '' : 's'}</span>}
      </div>
    </form>
  )
}
