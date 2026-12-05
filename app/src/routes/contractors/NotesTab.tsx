import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Checkbox, Modal, Spinner, TextArea } from '../../ui'
import { listNotes, noteRecipients, postNote, type Note, type NoteAudience, type NoteGroup } from './staffApi'

/*
 * Notes on a contractor, for staff (the classic contractor-notes merge report on Vendor/Contractor
 * Info): Internal Notes (never shown to the contractor) and Vendor Correspondence (visible to the
 * contractor). Each has "+ Note" with the people to notify. Reads and writes go to
 * /b/contractorNotes, as the classic page does; notes are never edited or deleted.
 */

const SECTIONS: Array<{ audience: NoteAudience; title: string; hint: string }> = [
  { audience: 'internal', title: 'Internal Notes', hint: 'Not visible to the contractor.' },
  { audience: 'vendor', title: 'Vendor Correspondence', hint: 'Visible to the contractor.' },
]

function when(ms: number | null): string {
  if (!ms) return ''
  const d = new Date(ms)
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export default function NotesTab({ contractorId }: { contractorId: string }) {
  return (
    <div className="tabpad cnotes">
      {SECTIONS.map(s => <NoteSection key={s.audience} contractorId={contractorId} {...s} />)}
    </div>
  )
}

function NoteSection({ contractorId, audience, title, hint }: { contractorId: string; audience: NoteAudience; title: string; hint: string }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [groups, setGroups] = useState<{ org: NoteGroup; contractor: NoteGroup } | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [flash, setFlash] = useState('')

  const load = useCallback(() => {
    listNotes(contractorId, audience)
      .then(n => { setNotes(n); setError('') })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [contractorId, audience])
  useEffect(load, [load])

  const compose = async () => {
    setOpen(true)
    setText('')
    setPicked([])
    setFormError('')
    setFlash('')
    if (!groups) {
      try {
        setGroups(await noteRecipients(contractorId, audience))
      } catch (e) {
        setFormError(e instanceof Error ? e.message : String(e))
      }
    }
  }

  const send = async () => {
    if (!text.trim()) return setFormError('Write the note first.')
    // The endpoint requires someone to notify on correspondence; an internal note may notify nobody.
    if (audience === 'vendor' && !picked.length) return setFormError('Pick at least one person to notify.')
    setBusy(true)
    setFormError('')
    try {
      const { note, warning } = await postNote(contractorId, audience, text, picked)
      setNotes(cur => [note, ...(cur || []).filter(n => n.id !== note.id)])
      setOpen(false)
      setFlash(warning || 'Note added.')
    } catch (e) {
      setFormError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string, on: boolean) => setPicked(cur => (on ? [...cur, id] : cur.filter(x => x !== id)))

  const group = (g: NoteGroup, prefix: string) => (
    <fieldset className="field optgroup" key={prefix}>
      <legend className="field__label">{g.label}</legend>
      {g.people.length === 0
        ? <p className="muted">Nobody to notify here.</p>
        : g.people.map(p => (
          <Checkbox
            key={p.id}
            id={`cnote-${audience}-${prefix}-${p.id}`}
            label={p.title ? `${p.name} (${p.title})` : p.name}
            checked={picked.includes(`${prefix}:${p.id}`)}
            onChange={on => toggle(`${prefix}:${p.id}`, on)}
          />
        ))}
    </fieldset>
  )

  return (
    <Card title={title} actions={<Button size="sm" variant="secondary" onClick={compose}>+ Note</Button>}>
      <p className="muted">{hint}</p>
      {flash && <div className="banner banner--good" role="status">{flash}</div>}
      {error
        ? <div className="banner banner--alert" role="alert">{error}</div>
        : notes == null
          ? <Spinner />
          : notes.length === 0
            ? <p className="muted">No notes yet.</p>
            : (
              <ul className="cnotes__list">
                {notes.map(n => (
                  <li key={n.id}>
                    <div className="cnotes__head">
                      <strong>{n.author || (n.authorSide === 'contractor' ? 'Contractor' : 'Staff')}</strong>
                      <span className="muted">{n.authorSide === 'contractor' ? 'Contractor' : 'Staff'} · {when(n.createdAt)}</span>
                      {n.decision && <span className="muted">· {n.decision}</span>}
                    </div>
                    <div className="cnotes__text">{n.text}</div>
                    {n.notified && <div className="muted">Notified: {n.notified}</div>}
                  </li>
                ))}
              </ul>
            )}
      <Modal
        open={open}
        title={audience === 'internal' ? 'New internal note' : 'New correspondence'}
        width={560}
        onClose={() => { if (!busy) setOpen(false) }}
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button loading={busy} onClick={send}>Save note</Button>
        </>}
      >
        <div className="cnotes__form">
          <p className="muted">{hint}</p>
          <TextArea id={`cnote-${audience}-text`} label="Note" value={text} onChange={setText} required />
          <p className="field__label">{audience === 'internal' ? 'Notify (optional)' : 'Notify'}</p>
          {groups ? (<>{group(groups.org, 'org')}{audience === 'vendor' && group(groups.contractor, 'contractor')}</>) : !formError && <Spinner />}
          {formError && <div className="banner banner--alert" role="alert">{formError}</div>}
        </div>
      </Modal>
    </Card>
  )
}
