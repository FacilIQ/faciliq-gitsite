import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { controlLock, fieldKind, isEditableKind, shortRelationship, type Field } from '../../lib/fields'
import { viewSections } from '../../lib/manifest'
import { FieldInput, badKeys, initialValues, outgoing, same } from '../properties/EntryEditor'
import { Button, Card, ErrorState, PageHeader, Spinner } from '../../ui'
import type { EditForm } from '../contractors/InfoEditor'
import { Back, Gate } from './SettingsPages'

/*
 * Add Property (Settings): the classic Add Property wizard, one step of Property Information.
 * Maestro `addPropertyForm` answers the wizard's inputs with their options, Required and defaults;
 * `addPropertySave` checks everything, then creates the property (Properties Post-Save adds its
 * default assets) and answers its record id. The Maestro gates both (top level admins, supers).
 */

const FORM = 'propertyInformation'
type Values = Record<string, unknown>

const isBlank = (v: unknown) =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)

export function AddPropertyPage() {
  return <Gate title="Add Property"><AddProperty /></Gate>
}

function AddProperty() {
  const navigate = useNavigate()
  const [form, setForm] = useState<EditForm | null>(null)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [base, setBase] = useState<Values>({})
  const [draft, setDraft] = useState<Values>({})
  const [saving, setSaving] = useState(false)
  // The create may have happened even though no answer came back: no second try from this page.
  const [unsure, setUnsure] = useState(false)
  const [banner, setBanner] = useState<string>('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let live = true
    setLoadError(null)
    maestroGet<EditForm>('addPropertyForm', {})
      .then(raw => {
        if (!live) return
        // Picker labels as the wizard shows them ("Self Storage", not the unit path before it).
        const f: EditForm = { ...raw, entry: { ...raw.entry, fields: Object.fromEntries(Object.entries(raw.entry.fields).map(([k, fl]) => [k, /Relationship/.test(fl.type) && fl.options ? { ...fl, options: fl.options.map(o => ({ ...o, label: shortRelationship(o.label) })) } : fl])) } }
        setForm(f)
        setBase(initialValues(f.entry, true))
        setDraft(initialValues(f.entry, false))
      })
      .catch(e => { if (live) setLoadError(e instanceof ApiError ? e : new ApiError(String(e))) })
    return () => { live = false }
  }, [attempt])

  const header = <><Back /><PageHeader title="Add Property" subtitle="Creates a property with its default assets." /></>
  if (loadError) return <>{header}<ErrorState title="The form did not load" message={loadError.message} onRetry={() => setAttempt(n => n + 1)} /></>
  if (!form) return <>{header}<Card><div className="dt__state"><Spinner /></div></Card></>

  const entry = form.entry
  const fields = Object.values(entry.fields)
  const editable = (f: Field) => f.writable && form.editKeys.includes(f.key) && isEditableKind(fieldKind(f.type), f) && !controlLock(f, base)
  const sections = viewSections(FORM, entry, draft)
    .map(s => ({ ...s, items: s.items.filter(i => controlLock(i.field, base) !== 'hidden') }))
    .filter(s => s.items.length > 0)
  const shown = new Set(sections.flatMap(s => s.items.map(i => i.field.key)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving || unsure) return
    // Every Required field on the page, as the wizard checks them; a field the form hides is not.
    const missing = fields.filter(f => shown.has(f.key) && f.required && editable(f) && fieldKind(f.type) !== 'boolean' && isBlank(draft[f.key]))
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map(f => [f.key, 'Required.'])))
      return setBanner(`Not saved. Fill in: ${missing.map(f => f.label).join(', ')}.`)
    }
    // What differs from a blank entry (defaults included), on the fields the page shows.
    const values: Values = {}
    for (const f of fields) {
      if (shown.has(f.key) && editable(f) && !same(draft[f.key], base[f.key]) && !(isBlank(draft[f.key]) && isBlank(base[f.key]))) values[f.key] = outgoing(fieldKind(f.type), draft[f.key])
    }
    setSaving(true)
    setBanner('')
    setErrors({})
    try {
      const r = await maestroPost<{ recordId: string }>('addPropertySave', { values })
      navigate(`/properties/${encodeURIComponent(r.recordId)}`, { replace: true })
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : 'Save failed.')
      // Created, but some fields were not set: never offer Add again; open the new property.
      if (apiErr.code === 'PARTIAL' && typeof apiErr.data.recordId === 'string' && apiErr.data.recordId) {
        setUnsure(true)
        navigate(`/properties/${encodeURIComponent(apiErr.data.recordId)}`, { replace: true, state: { notice: apiErr.message } })
        return
      }
      if (apiErr.code === 'PARTIAL') {
        setUnsure(true)
        setBanner(apiErr.message)
        return
      }
      const keys = badKeys(apiErr.message, entry)
      const labels = keys.map(k => entry.fields[k]?.label || k)
      if (apiErr.code === 'REQUIRED') {
        setErrors(Object.fromEntries(keys.map(k => [k, 'Required.'])))
        setBanner(`Not saved. Fill in: ${labels.join(', ')}.`)
      } else if (apiErr.code === 'BAD_FIELDS' || apiErr.code === 'READ_ONLY') {
        setErrors(Object.fromEntries(keys.map(k => [k, 'This field could not be saved.'])))
        setBanner(labels.length ? `Not saved. Check: ${labels.join(', ')}.` : apiErr.message)
      } else if (apiErr.code === 'FORBIDDEN' || apiErr.code === 'NOT_SAVED' || apiErr.needsLogin) {
        setBanner(apiErr.message)
      } else {
        setUnsure(true)
        setBanner('No answer from the server. The property may have been added: check the Properties list before trying again.')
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
    <>
      {header}
      <Card>
        <form onSubmit={submit} noValidate>
          {banner && <div className="banner banner--alert" role="alert">{banner}{unsure && <> <Link to="/properties">Properties</Link></>}</div>}
          {sections.map(s => (
            <section key={s.id} className="fsection">
              {s.label && <h3 className={`fsection__title${s.nested ? ' fsection__title--nested' : ''}`}>{s.label}</h3>}
              <div className="formgrid">
                {s.items.map(({ field }) => (
                  <FieldInput
                    key={field.key}
                    field={field}
                    value={draft[field.key]}
                    error={errors[field.key]}
                    editable={editable(field) && !saving}
                    required={!!field.required}
                    onChange={v => change(field.key, v)}
                  />
                ))}
              </div>
            </section>
          ))}
          <div className="formactions">
            <Button type="submit" loading={saving} disabled={saving || unsure}>Add property</Button>
            <Button variant="secondary" onClick={() => navigate('/settings')} disabled={saving}>Cancel</Button>
          </div>
        </form>
      </Card>
    </>
  )
}
