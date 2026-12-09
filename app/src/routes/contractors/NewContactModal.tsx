import { useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../../lib/useMaestro'
import { fieldKind, isEditableKind, type Field } from '../../lib/fields'
import { FieldInput, badKeys, outgoing } from '../properties/EntryEditor'
import { Button, Modal, Spinner } from '../../ui'
import type { EditForm } from './InfoEditor'

/*
 * The classic + Contact page as a dialog (staff contractor record and the contractor's own
 * Contacts tab): first and last name, title, phone, location and email. Saving runs the classic
 * contact post-save, which links an existing login by email or sends the FacilIQ invite.
 */

const isBlank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '')

export default function NewContactModal({ load, create, onClose }: {
  load: () => Promise<EditForm>
  create: (values: Record<string, unknown>) => Promise<unknown>
  /** `saved` when the contact was stored (the list reloads). */
  onClose: (saved: boolean) => void
}) {
  const [form, setForm] = useState<EditForm | null>(null)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    load()
      .then(f => { if (live) setForm(f) })
      .catch(e => { if (live) setLoadError(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [])

  const fields = form ? form.editKeys.map(k => form.entry.fields[k]).filter((f): f is Field => !!f) : []
  const editable = (f: Field) => f.writable && isEditableKind(fieldKind(f.type), f)
  const filled = fields.some(f => !isBlank(draft[f.key]))

  async function save(e?: FormEvent) {
    e?.preventDefault()
    if (!form) return
    const missing = fields.filter(f => f.required && editable(f) && isBlank(draft[f.key]))
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map(f => [f.key, 'Required.'])))
      return setBanner(`Not saved. Fill in: ${missing.map(f => f.label).join(', ')}.`)
    }
    const values: Record<string, unknown> = {}
    for (const f of fields) if (!isBlank(draft[f.key])) values[f.key] = outgoing(fieldKind(f.type), draft[f.key])
    setSaving(true)
    setBanner('')
    try {
      await create(values)
      onClose(true)
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : 'Save failed.')
      const keys = badKeys(apiErr.message, form.entry)
      if (keys.length) setErrors(Object.fromEntries(keys.map(k => [k, apiErr.code === 'REQUIRED' ? 'Required.' : 'Check this field.'])))
      setBanner(apiErr.code === 'REQUIRED' ? `Not saved. Fill in: ${keys.map(k => form.entry.fields[k]?.label || k).join(', ')}.` : apiErr.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title="New contact"
      onClose={() => onClose(false)}
      footer={(
        <>
          <Button variant="secondary" onClick={() => onClose(false)}>Cancel</Button>
          <Button loading={saving} disabled={!form || !filled} onClick={() => save()}>Save</Button>
        </>
      )}
    >
      {loadError ? (
        <p role="alert">{loadError}</p>
      ) : !form ? (
        <div className="dt__state"><Spinner /></div>
      ) : (
        <form onSubmit={save} noValidate>
          {banner && <div className="banner banner--alert" role="alert">{banner}</div>}
          <div className="formgrid">
            {fields.map(f => (
              <FieldInput
                key={f.key}
                field={f}
                value={draft[f.key]}
                error={errors[f.key]}
                editable={editable(f)}
                required={!!f.required}
                onChange={v => {
                  setDraft(d => ({ ...d, [f.key]: v }))
                  if (errors[f.key]) setErrors(es => { const n = { ...es }; delete n[f.key]; return n })
                }}
              />
            ))}
          </div>
          <p className="muted">Saving sends this contact the FacilIQ invite, or links their existing login, as the classic page does.</p>
        </form>
      )}
    </Modal>
  )
}
