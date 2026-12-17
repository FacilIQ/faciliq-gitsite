import { useMemo, useState } from 'react'
import { maestroGet } from '../../lib/useMaestro'
import { Button, Modal, Spinner, TextArea } from '../../ui'

/*
 * Send Notes as Email (send-notes-as-email), the note page's Send email row: Share and Reply.
 * Share lists the recipients /b/notifications offers (getManagementEmails), as classic's picker,
 * and sends with emailToViewNote; Reply emails the note's author (emailToViewReplyNote). Both are
 * the classic calls to the classic endpoint; the page values come from the Maestro
 * (noteEmailContext), as the classic report writes them into the page. After a Share the picked
 * names are added to the note's Recipients and the note is saved, as classic does.
 */

interface Ctx {
  unitId: string
  noteEntryId: string
  noteContent: string
  noteCreatedBy: string
  noteCreatedByEmail: string
  href: string
  contractorHref: string
  linkedItemEntryId: string
  propId: string
  contractorId: string
  recType: string
  recordName: string
  recordNum: string
  assetName: string
  ticketNum: string
  ticketDesc: string
}

interface Person { fullName: string; email: string; userId: string; title?: string; canEmail?: boolean; contractorContact?: boolean }

export interface NoteTarget { recordId: string; noteId: string; form?: string; entryId?: string }

function context(t: NoteTarget): Promise<Ctx> {
  return maestroGet<Ctx>('noteEmailContext', { recordId: t.recordId, noteId: t.noteId, ...(t.form ? { form: t.form, entryId: t.entryId || '' } : {}) })
}

function detailParams(c: Ctx): Record<string, string> {
  return { recType: c.recType, recordName: c.recordName, recordNum: c.recordNum, assetName: c.assetName, ticketNum: c.ticketNum, ticketDesc: c.ticketDesc }
}

async function notifications(params: Record<string, string>): Promise<string> {
  const r = await fetch('/b/notifications?' + new URLSearchParams(params), { credentials: 'same-origin' })
  return r.text()
}

export default function NoteEmail({ target, hasNote, noteText, createdBy, onShared }: {
  target: NoteTarget
  hasNote: boolean
  /** The note text and author on the page (classic reads them from the form when the stored ones are blank). */
  noteText?: string
  createdBy?: string
  /** Names just shared with, to add to the note's Recipients and save. */
  onShared: (names: string[]) => void
}) {
  const [mode, setMode] = useState<'' | 'share' | 'reply'>('')
  const [ctx, setCtx] = useState<Ctx | null>(null)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const close = () => { setMode(''); setPeople(null); setPicked([]); setSearch(''); setReply(''); setError(''); setBusy(false) }

  const openShare = async () => {
    setDone('')
    setError('')
    setMode('share')
    try {
      const c = ctx ?? await context(target)
      setCtx(c)
      if (!c.propId) { setError('This note is not linked to a property, so recipients cannot be resolved.'); return }
      const text = await notifications({ action: 'getManagementEmails', href: c.href, linkedItemEntryId: c.linkedItemEntryId, contractorId: c.contractorId, propertyId: c.propId })
      let data: unknown
      try { data = JSON.parse(text || '[]') } catch { setError('Could not load recipients.'); return }
      if (!Array.isArray(data)) { setError('Could not load recipients.'); return }
      setPeople(data as Person[])
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const openReply = async () => {
    setDone('')
    setError('')
    setMode('reply')
    try { setCtx(ctx ?? await context(target)) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const key = (p: Person, i: number) => `${i}:${p.email}`
  const shown = useMemo(() => (people ?? []).map((p, i) => ({ p, k: key(p, i) })).filter(({ p, k }) => !search || picked.includes(k) || `${p.fullName} ${p.title ?? ''} ${p.email}`.toLowerCase().includes(search.toLowerCase())), [people, search, picked])

  const share = async () => {
    if (!ctx || !people) return
    setBusy(true)
    setError('')
    const chosen = people.map((p, i) => ({ p, k: key(p, i) })).filter(({ p, k }) => picked.includes(k) && p.canEmail !== false).map(x => x.p)
    const groups = [
      { link: ctx.href, people: chosen.filter(p => !p.contractorContact) },
      { link: ctx.contractorHref, people: chosen.filter(p => p.contractorContact) },
    ].filter(g => g.people.length)
    try {
      const answers = await Promise.all(groups.map(g => notifications({
        action: 'emailToViewNote',
        href: g.link,
        emails: g.people.map(p => p.email).join(' '),
        userIds: JSON.stringify(g.people.map(p => p.userId).filter(Boolean)),
        unitId: ctx.unitId,
        // The endpoint checks the chosen people against this property's note rules.
        propertyId: ctx.propId,
        contractorId: ctx.contractorId || '',
        noteContent: ctx.noteContent || noteText || '',
        noteCreatedBy: ctx.noteCreatedBy || createdBy || '',
        ...detailParams(ctx),
      })))
      if (!answers.every(a => a === 'Success')) { setError('The note was not shared: ' + (answers.find(a => a !== 'Success') || '').slice(0, 200)); setBusy(false); return }
      onShared(chosen.map(p => p.fullName).filter(Boolean))
      close()
      setDone('Note Shared Successfully')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }
  const sendReply = async () => {
    if (!ctx || !reply.trim()) return
    setBusy(true)
    setError('')
    try {
      const a = await notifications({
        action: 'emailToViewReplyNote',
        emails: ctx.noteCreatedByEmail,
        unitId: ctx.unitId,
        propertyId: ctx.propId,
        formEntryId: ctx.linkedItemEntryId,
        noteContent: reply,
        ...detailParams(ctx),
      })
      if (a !== 'Success') { setError('The reply was not sent: ' + a.slice(0, 200)); setBusy(false); return }
      onShared([])
      close()
      setDone('Note Shared Successfully')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <div>
      <button type="button" className="btn btn-default" onClick={() => void openShare()}>Share</button>
      {hasNote && <> <button type="button" className="btn btn-default" onClick={() => void openReply()}>Reply</button></>}
      {done && <span className="muted" role="status"> {done}</span>}
      <Modal
        open={mode === 'share'}
        title="Recipients:"
        onClose={close}
        width={520}
        footer={<>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={!picked.length || !people} onClick={() => void share()}>Confirm</Button>
        </>}
      >
        {error && <div className="banner banner--bad" role="alert">{error}</div>}
        {!people ? (!error && <Spinner />) : (
          <>
            <input className="input" placeholder="search" aria-label="Search recipients" value={search} onChange={e => setSearch(e.target.value)} />
            <div style={{ marginTop: 10, maxHeight: 360, overflowY: 'auto' }}>
              {shown.map(({ p, k }) => {
                const can = p.canEmail !== false
                return (
                  <div key={k}>
                    <label>
                      <input type="checkbox" disabled={!can} checked={picked.includes(k)} onChange={e => setPicked(x => (e.target.checked ? [...x, k] : x.filter(y => y !== k)))} />
                      {p.fullName}{p.title ? <> &mdash; {p.title}</> : null}{can ? '' : ' (no email)'}
                    </label>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </Modal>
      <Modal
        open={mode === 'reply'}
        title="Message"
        onClose={close}
        width={480}
        footer={<>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={!reply.trim() || !ctx} onClick={() => void sendReply()}>Send</Button>
        </>}
      >
        {error && <div className="banner banner--bad" role="alert">{error}</div>}
        <p><strong>Replying to: {ctx?.noteCreatedBy || createdBy}</strong></p>
        <TextArea label="Message" value={reply} onChange={setReply} rows={3} />
      </Modal>
    </div>
  )
}
