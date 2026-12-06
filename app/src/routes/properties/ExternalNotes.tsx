import { useCallback, useEffect, useState } from 'react'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { Button, Card, Checkbox, ErrorState, Modal, Select, Spinner, TextArea } from '../../ui'

/*
 * Vendor/Contractor Notes on a CapEx project or R&M item (the classic external-notes-merge section).
 * The Maestro (entryExternalNotes) reads, for each contractor on the entry, the notes filed under
 * that contractor's job (the same notes the contractor sees on the job), newest first. Note text is
 * shown as text. + Note follows the classic wizard: contractor, note, the contacts to notify (none
 * is allowed: nobody is emailed), review. entryExternalNote writes the note; when contacts were
 * picked, this page then asks /b/notifications emailToViewNote to email them, as the classic page
 * does. Editing a note stays on the classic page.
 */

interface ExtNote {
  id: string
  contractor: string
  when: string
  createdBy: string
  recipients: string
  note: string
}

interface ExtData {
  notes: ExtNote[]
  contractors: Array<{ rowId: string; name: string }>
  canAdd: boolean
}

interface Contact {
  id: string
  firstName: string
  lastName: string
  title: string
  email: string
}

interface Created {
  id: string
  contractor: string
  createdBy: string
  href: string
  unitId: string
  contacts: Array<{ id: string; email: string; fullName: string }>
}

type Step = 'write' | 'contacts' | 'review'

function contactLabel(c: Contact): string {
  const name = `${c.firstName} ${c.lastName}`.trim() || c.email || 'Contact'
  return [name, c.title, c.email].filter(Boolean).join(' · ')
}

/** The classic page's email request after the note is saved (same parameters). */
async function notify(created: Created, contractorName: string, note: string): Promise<boolean> {
  const emails = created.contacts.map(c => c.email).filter(Boolean).join(' ')
  if (!emails) return true
  const q = new URLSearchParams({
    action: 'emailToViewNote',
    href: created.href,
    emails,
    unitId: created.unitId,
    noteContent: note,
    noteCreatedBy: created.createdBy,
    recType: 'contractor',
    recordName: contractorName,
    recordNum: '',
    assetName: '',
    ticketNum: '',
    ticketDesc: '',
  })
  try {
    const res = await fetch('/b/notifications?' + q.toString(), { credentials: 'same-origin' })
    return res.ok
  } catch {
    return false
  }
}

function AddDialog({ data, target, onClose, onDone }: {
  data: ExtData
  target: { recordId: string; form: string; entryId: string }
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [step, setStep] = useState<Step>('write')
  const [contractor, setContractor] = useState(data.contractors.length === 1 ? data.contractors[0].rowId : '')
  const [note, setNote] = useState('')
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const name = data.contractors.find(c => c.rowId === contractor)?.name || ''

  const toContacts = async () => {
    setError('')
    if (!contractor) return setError('Choose the contractor.')
    if (!note.trim()) return setError('Enter the note.')
    setBusy(true)
    try {
      const r = await maestroGet<{ contacts: Contact[] }>('entryExternalContacts', { ...target, contractorEntryId: contractor })
      setContacts(r.contacts)
      setPicked(p => p.filter(id => r.contacts.some(c => c.id === id)))
      setStep('contacts')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    setError('')
    setBusy(true)
    let created: Created
    try {
      created = await maestroPost<Created>('entryExternalNote', { ...target, contractorEntryId: contractor, note, contactIds: picked })
    } catch (e) {
      setBusy(false)
      if (e instanceof ApiError && e.code === 'PARTIAL') return onDone(e.message)
      return setError(e instanceof Error ? e.message : String(e))
    }
    const sent = created.contacts.length ? await notify(created, name, note) : true
    setBusy(false)
    onDone(!created.contacts.length ? 'Note added. Nobody was emailed.' : sent ? `Note added and emailed to ${created.contacts.length} contact${created.contacts.length === 1 ? '' : 's'}.` : 'Note added, but the email could not be sent.')
  }

  const chosen = (contacts || []).filter(c => picked.includes(c.id))
  return (
    <Modal
      open
      title={step === 'write' ? 'Add a vendor/contractor note' : step === 'contacts' ? 'Notify contacts' : 'Review note'}
      onClose={onClose}
      width={560}
      footer={<>
        {step !== 'write' && <Button variant="secondary" onClick={() => setStep(step === 'review' ? 'contacts' : 'write')} disabled={busy}>Back</Button>}
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        {step === 'write' && <Button loading={busy} onClick={() => void toContacts()}>Next</Button>}
        {step === 'contacts' && <Button onClick={() => setStep('review')}>Next</Button>}
        {step === 'review' && <Button loading={busy} onClick={() => void save()}>Confirm</Button>}
      </>}
    >
      <div className="eatt__form">
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
        {step === 'write' && (
          <>
            <Select
              label="Contractor"
              required
              value={contractor}
              onChange={setContractor}
              placeholder="Choose"
              options={data.contractors.map(c => ({ value: c.rowId, label: c.name }))}
            />
            <TextArea label="Note" required value={note} onChange={setNote} rows={5} />
          </>
        )}
        {step === 'contacts' && (
          <>
            <p>Choose who to email about this note (optional).</p>
            {contacts && contacts.length === 0 && <p className="muted">This contractor has no contacts.</p>}
            {(contacts || []).map(c => (
              <Checkbox
                key={c.id}
                checked={picked.includes(c.id)}
                onChange={on => setPicked(p => (on ? [...p, c.id] : p.filter(x => x !== c.id)))}
                label={contactLabel(c)}
              />
            ))}
          </>
        )}
        {step === 'review' && (
          <dl className="eatt__review">
            <dt>Contractor</dt>
            <dd>{name}</dd>
            <dt>Note</dt>
            <dd className="eatt__pre">{note}</dd>
            <dt>Notify</dt>
            <dd>{chosen.length ? chosen.map(c => contactLabel(c)).join('; ') : 'No contacts will be notified.'}</dd>
          </dl>
        )}
      </div>
    </Modal>
  )
}

export default function ExternalNotes({ recordId, form, entryId }: { recordId: string; form: string; entryId: string }) {
  const [data, setData] = useState<ExtData | null>(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(() => {
    maestroGet<ExtData>('entryExternalNotes', { recordId, form, entryId })
      .then(d => { setData(d); setError('') })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [recordId, form, entryId])
  useEffect(load, [load])

  if (error && !data) return <ErrorState title="Vendor/Contractor Notes did not load" message={error} onRetry={load} />
  if (!data) return <div className="dt__state"><Spinner /></div>

  return (
    <Card
      title="Vendor/Contractor Notes"
      actions={data.canAdd && data.contractors.length > 0 ? <Button size="sm" variant="secondary" onClick={() => { setNotice(''); setAdding(true) }}>+ Note</Button> : undefined}
    >
      {notice && <div className="banner banner--good" role="status">{notice}</div>}
      <div className="eatt__list">
        {data.notes.length === 0 ? (
          <p className="cBox">No Entries Found</p>
        ) : (
          <table>
            <thead>
              <tr><th>Contractor</th><th>Date/Time</th><th>Created By</th><th>Recipients</th><th>Note</th></tr>
            </thead>
            <tbody>
              {data.notes.map(n => (
                <tr key={n.id}>
                  <td>{n.contractor}</td>
                  <td>{n.when}</td>
                  <td>{n.createdBy}</td>
                  <td>{n.recipients || <span className="inactive">[no data]</span>}</td>
                  <td className="eatt__pre">{n.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {adding && (
        <AddDialog
          data={data}
          target={{ recordId, form, entryId }}
          onClose={() => setAdding(false)}
          onDone={msg => {
            setAdding(false)
            setNotice(msg)
            load()
          }}
        />
      )}
    </Card>
  )
}
