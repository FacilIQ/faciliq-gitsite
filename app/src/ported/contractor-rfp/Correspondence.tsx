import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Checkbox, Modal, Spinner, TextArea } from '../../ui'
import { correspondenceRecipients, listCorrespondence, postCorrespondence, type Note, type NoteGroup } from './api'

/*
 * Vendor Correspondence for the contractor (ported from the classic contractor-notes merge report):
 * every note on the company, newest first, and "+ Note" with the people to notify. Same calls as
 * the classic page (/b/contractorNotes list, recipients, create); notes are never edited.
 */

function when(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export default function Correspondence({ contractorId }: { contractorId: string }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [groups, setGroups] = useState<{ org: NoteGroup; contractor: NoteGroup } | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(() => {
    listCorrespondence(contractorId).then(n => { setNotes(n); setError('') }).catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [contractorId])
  useEffect(load, [load])

  const compose = async () => {
    setOpen(true)
    setText('')
    setPicked([])
    setFormError('')
    if (!groups) {
      try {
        setGroups(await correspondenceRecipients(contractorId))
      } catch (e) {
        setFormError(e instanceof Error ? e.message : String(e))
      }
    }
  }

  const send = async () => {
    if (!text.trim()) return setFormError('Write the note first.')
    if (!picked.length) return setFormError('Pick at least one person to notify.')
    setBusy(true)
    setFormError('')
    try {
      const note = await postCorrespondence(contractorId, text, picked)
      setNotes(cur => [note, ...(cur || []).filter(n => n.id !== note.id)])
      setOpen(false)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string, on: boolean) => setPicked(cur => (on ? [...cur, id] : cur.filter(x => x !== id)))

  const group = (g: NoteGroup, prefix: string) => (
    <fieldset className="crfp__group" key={prefix}>
      <legend>{g.label}</legend>
      {g.people.length === 0 ? <p className="crfp__muted">Nobody is set up to receive vendor correspondence here yet.</p> : g.people.map(p => (
        <Checkbox key={p.id} id={`crfp-note-${prefix}-${p.id}`} label={p.title ? `${p.name} (${p.title})` : p.name} checked={picked.includes(`${prefix}:${p.id}`)} onChange={on => toggle(`${prefix}:${p.id}`, on)} />
      ))}
    </fieldset>
  )

  return (
    <Card title="Correspondence" actions={<Button size="sm" variant="secondary" onClick={compose}>+ Note</Button>}>
      <p className="crfp__muted">Visible to the contractor and to the property team.</p>
      {error ? <p className="crfp__warn" role="alert">{error}</p> : notes == null ? <Spinner /> : notes.length === 0 ? <p className="crfp__muted">No correspondence yet.</p> : (
        <ul className="crfp__notes">
          {notes.map(n => (
            <li key={n.id}>
              <div className="crfp__noteHead"><strong>{n.author || (n.authorSide === 'contractor' ? 'Contractor' : 'Property team')}</strong> <span className="crfp__muted">{when(n.createdAt)}</span></div>
              <div className="crfp__noteText">{n.text}</div>
              {n.notified && <div className="crfp__muted">Notified: {n.notified}</div>}
            </li>
          ))}
        </ul>
      )}
      <Modal open={open} title="New note" width={560} onClose={() => { if (!busy) setOpen(false) }}
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button loading={busy} onClick={send}>Send</Button>
        </>}
      >
        <div className="crfp__form">
          <TextArea id="crfp-note-text" label="Note" value={text} onChange={setText} required />
          {groups ? (<>{group(groups.org, 'org')}{group(groups.contractor, 'contractor')}</>) : !formError && <Spinner />}
          {formError && <p className="crfp__warn" role="alert">{formError}</p>}
        </div>
      </Modal>
    </Card>
  )
}
