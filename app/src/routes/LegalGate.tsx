import { useMemo, useState } from 'react'
import { cleanHtml } from '../lib/safeHtml'
import { useMaestro } from '../lib/useMaestro'
import { Button, Card, ErrorState, PageHeader, Spinner } from '../ui'
import './LegalGate.css'

/*
 * The contractor legal gate, as the classic Vendor Legal Onboarding page: open and read both
 * documents (Terms & Conditions, Vendor Code of Conduct), tick the box, "Acknowledge and
 * continue". The documents come from the Maestro (contractorLegal, the classic page's own text);
 * the acknowledgment posts to the classic endpoint the classic page uses
 * (/b/vendorOnboarding?action=signLegal), which signs the contact's Personal Info
 * "terms and conditions" signature. `onDone` re-reads the contractor home.
 */

interface LegalPayload {
  required: boolean
  signed: boolean
  terms: string
  conduct: string
}

const DOCS = [
  { id: 'terms', title: 'Terms & Conditions' },
  { id: 'conduct', title: 'Vendor Code of Conduct' },
] as const

export default function LegalGate({ onDone, fallback }: { onDone: () => void; fallback: React.ReactNode }) {
  const { data, error, loading, reload } = useMaestro<LegalPayload>('contractorLegal')
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const html = useMemo(() => ({
    terms: data ? cleanHtml(data.terms) : '',
    conduct: data ? cleanHtml(data.conduct) : '',
  }), [data])

  if (loading && !data) return <Card><div className="dt__state"><Spinner /></div></Card>
  if (error || !data) return <Card><ErrorState title="The documents did not load" message={error?.message} onRetry={reload} /></Card>
  if (!data.required || data.signed) return <>{fallback}</>

  function toggle(id: string, isOpen: boolean) {
    setOpen(prev => {
      const next = new Set(prev)
      if (isOpen) next.add(id)
      else next.delete(id)
      return next
    })
    if (isOpen) setOpened(prev => new Set(prev).add(id))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const firstUnread = DOCS.find(d => !opened.has(d.id))
    if (firstUnread) {
      setProblem('Open and review both documents before acknowledging.')
      toggle(firstUnread.id, true)
      return
    }
    if (!agree) {
      setProblem('Check the box after you have read both documents.')
      return
    }
    setBusy(true)
    setProblem('')
    try {
      const res = await fetch('/b/vendorOnboarding?action=signLegal', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        // The Personal Info post-save can answer with a redirect to the classic home, which is
        // another site from here: do not follow it (it means the signature saved).
        redirect: 'manual',
      })
      let body: any = null
      try { body = await res.json() } catch { body = null }
      // As classic: only an explicit failure stops; anything else usually means it signed.
      if (body && body.ok === false) {
        setProblem(body.error || 'Could not save your acknowledgment. Try again.')
        setBusy(false)
        return
      }
      onDone()
    } catch {
      // As classic (it reloads): re-read; the gate shows again if it did not save.
      onDone()
    }
  }

  return (
    <>
      <PageHeader title="Please read and acknowledge both documents" />
      <Card>
        <p className="lg__lead">You need to review the Terms &amp; Conditions and the Vendor Code of Conduct before using FacilIQ. One acknowledgment covers both.</p>
        {DOCS.map(d => (
          <details key={d.id} className="lg__doc" open={open.has(d.id)} onToggle={e => toggle(d.id, (e.currentTarget as HTMLDetailsElement).open)}>
            <summary>{d.title}</summary>
            <div className="lg__body" dangerouslySetInnerHTML={{ __html: html[d.id] }} />
          </details>
        ))}
        <form className="lg__ack" onSubmit={submit}>
          <label className="lg__check">
            <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />
            <span>I have read and agree to the Terms &amp; Conditions and the Vendor Code of Conduct.</span>
          </label>
          {problem && <p className="lg__error" role="alert">{problem}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Acknowledge and continue'}</Button>
        </form>
      </Card>
    </>
  )
}
