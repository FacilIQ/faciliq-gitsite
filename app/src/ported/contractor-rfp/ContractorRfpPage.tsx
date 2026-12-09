import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../api'
import { Button, Card, EmptyState, ErrorState, Modal, MoneyInput, PageHeader, Pill, Spinner, TextArea, Checkbox } from '../../ui'
import type { PillTone } from '../../ui'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { contractorProjectsPath, rememberCompany } from '../../lib/contractorCompany'
import {
  changeOrder,
  clearStaleResponse,
  money,
  projectWorkBlocked,
  signAgreement,
  updateBid,
  uploadFiles,
  type RfpChangeOrder,
  type RfpContract,
  type RfpPayload,
} from './api'
import ContractDialog from './ContractDialog'
import Correspondence from './Correspondence'
import Invoices from './Invoices'
import './styles.css'

/*
 * A contractor's project (one RFP or contract), ported from the classic contractor edit page and
 * the merge reports on it: the response section (Submit bid, Accept / Reject job, bid change), the
 * attached documents, and change orders. Writes post what the classic page posts (see api.ts).
 * Invoices and lien releases: Invoices.tsx. Contract signing: ContractDialog.tsx. Photos and notes
 * still open on the classic page.
 */

const CONTRACTOR_TERMS =
  "Contract Terms and Conditions: The Contractor acknowledges and agrees that this Change Order is subject to, and governed by, all terms and conditions of the original contract for this project. All terms and conditions of the original contract shall remain in full force and effect unless expressly modified in writing by this Change Order."

const REVIEW_MESSAGE = 'Your vendor account is still under review. You cannot accept or bid on projects yet.'

function plain(html: string): string {
  // Parsed inert (DOMParser runs nothing and loads nothing); only the text is used.
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

function classicHref(url: string): string {
  if (!url) return ''
  try {
    const u = new URL(url, CLASSIC_ORIGIN)
    for (const p of ['_dest', '_destId', '_postDestId']) u.searchParams.delete(p)
    return CLASSIC_ORIGIN + u.pathname + u.search
  } catch {
    return ''
  }
}

function statusTone(status: string): PillTone {
  if (['contractSigned', 'jobCompleted', 'invoicePaid', 'invoiceSent'].includes(status)) return 'good'
  if (['contractLost', 'contractRejected'].includes(status)) return 'alert'
  if (['directlyAssigned', 'contractAwarded', 'rfpRequested'].includes(status)) return 'pending'
  if (status === 'nteExceeded') return 'warning'
  return 'info'
}

function coTone(status: string): PillTone {
  if (status === 'approved') return 'good'
  if (status === 'rejectedByContractor' || status === 'rejectedByProperty') return 'alert'
  if (status === 'awaitingContractorAcceptance' || status === 'awaitingPropertyAcknowledgment' || status === 'pendingApproval') return 'pending'
  return 'neutral'
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

interface Ask {
  title: string
  body: ReactNode
  confirm: string
  danger?: boolean
  run: () => Promise<void>
}

export default function ContractorRfpPage({ contractorId, entryId }: { contractorId: string; entryId: string }) {
  const [data, setData] = useState<RfpPayload | null>(null)
  const [error, setError] = useState<ApiError | Error | null>(null)
  const [loading, setLoading] = useState(true)
  const [blocked, setBlocked] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'good' | 'alert'; text: string } | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await maestroGet<RfpPayload>('contractorRfp', { contractorId, entryId })
      setData(d)
      setError(null)
      rememberCompany(contractorId)
    } catch (e) {
      setError(e as Error)
    } finally {
      setLoading(false)
    }
  }, [contractorId, entryId])

  useEffect(() => {
    load()
    projectWorkBlocked(contractorId).then(setBlocked)
  }, [load, contractorId])

  /** Run a write, then re-read the page; the outcome shows as a notice. */
  const act = useCallback(async (run: () => Promise<string | void>) => {
    setBusy(true)
    setNotice(null)
    try {
      const msg = await run()
      setNotice(msg ? { tone: 'good', text: msg } : null)
    } catch (e) {
      setNotice({ tone: 'alert', text: errorText(e) })
    } finally {
      setBusy(false)
      setAsk(null)
      await load()
    }
  }, [load])

  if (loading && !data) return <Card><div className="dt__state"><Spinner /></div></Card>
  if (error && !data) {
    const err = error as ApiError
    if (err.code === 'NOT_ACTIVATED') return <Card><EmptyState icon="shield" title="Your account is not activated yet" message="Your projects show here once FacilIQ activates your account." /></Card>
    if (err.status === 404 || err.code === 'NOT_FOUND') return <Card><EmptyState icon="shield" title="Not available" message="This project is not available for your account." /></Card>
    return <Card><ErrorState message={err.message} onRetry={load} /></Card>
  }
  if (!data) return null

  const classic = classicHref(data.classicUrl)
  return (
    <div className="crfp">
      <PageHeader
        title={data.project || data.ticketNumber || 'Project'}
        subtitle={
          <span className="crfp__sub">
            <Link to={contractorProjectsPath(contractorId)}>Projects</Link>
            <span aria-hidden="true">/</span>
            <span>{data.propertyName || data.contractorName}</span>
            <Pill tone={statusTone(data.status)}>{data.statusLabel || data.status}</Pill>
          </span>
        }
        actions={classic ? <a className="btn btn--secondary" href={classic} target="_blank" rel="noopener noreferrer">Open in classic</a> : undefined}
      />
      {notice && <div className={`crfp__notice crfp__notice--${notice.tone}`} role={notice.tone === 'alert' ? 'alert' : 'status'}>{notice.text}</div>}
      <Details data={data} busy={busy} act={act} />
      <Respond data={data} blocked={blocked} busy={busy} act={act} setAsk={setAsk} />
      <MarkComplete data={data} contractorId={contractorId} busy={busy} act={act} setAsk={setAsk} />
      <Documents data={data} busy={busy} act={act} />
      <ChangeOrders data={data} busy={busy} act={act} setAsk={setAsk} />
      <Invoices data={data} busy={busy} act={act} reload={load} />
      <Correspondence contractorId={contractorId} />
      <Card title="Also on the classic page">
        <p className="crfp__muted">Photos and project notes for this job are still on the classic page.</p>
        {classic && <p><a href={classic} target="_blank" rel="noopener noreferrer">Open this job on the classic site</a></p>}
      </Card>
      <Modal
        open={!!ask}
        title={ask?.title || ''}
        onClose={() => { if (!busy) setAsk(null) }}
        footer={ask && (
          <>
            <Button variant="secondary" onClick={() => setAsk(null)} disabled={busy}>Cancel</Button>
            <Button variant={ask.danger ? 'danger' : 'primary'} loading={busy} onClick={() => ask.run()}>{ask.confirm}</Button>
          </>
        )}
      >
        {ask?.body}
      </Modal>
    </div>
  )
}

type Act = (run: () => Promise<string | void>) => Promise<void>

/**
 * The classic contractor page's completion box (Job complete, labelled "Submit Project as
 * Complete"): confirm, then save. The pre-save refuses it when completion photos or notes are
 * required and missing; that message shows as the notice.
 */
function MarkComplete({ data, contractorId, busy, act, setAsk }: { data: RfpPayload; contractorId: string; busy: boolean; act: Act; setAsk: (a: Ask | null) => void }) {
  if (data.status !== 'contractSigned' || data.jobComplete.signed) return null
  const waiting = (data.changeOrders || []).some(c => c.status === 'awaitingContractorAcceptance')
  return (
    <Card title="Job completion">
      <Button
        disabled={busy || waiting}
        title={waiting ? 'A change order on this project is waiting for your review. Accept or reject it before marking the job complete or adding an invoice.' : undefined}
        onClick={() => setAsk({
          title: 'Ready to mark complete?',
          body: 'This tells the property manager your work is finished. If completion verification is set up for this organization, it will be reviewed before the job counts as complete.',
          confirm: 'Confirm',
          run: () => act(async () => {
            await maestroPost('contractorJobComplete', { contractorId, entryId: data.id })
            return 'Marked complete.'
          }),
        })}
      >Submit Project as Complete</Button>
      <p className="crfp__muted">Final invoicing will be available after completion is approved</p>
      {waiting && <p className="crfp__muted">A change order on this project is waiting for your review. Accept or reject it before marking the job complete or adding an invoice.</p>}
    </Card>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="kv__row">
      <dt className="kv__label">{label}</dt>
      <dd className="kv__value">{children}</dd>
    </div>
  )
}

function Details({ data, busy, act }: { data: RfpPayload; busy: boolean; act: Act }) {
  const [editing, setEditing] = useState(false)
  const [bid, setBid] = useState<number | null>(data.bidAmount)
  const canChangeBid = data.bidAmount != null && !data.response.bidLocked && data.response.mode !== 'answered'
  return (
    <Card title="Job details">
      <dl className="kv">
        <Row label="Contractor">{data.contractorName || '—'}</Row>
        <Row label="Ticket #">{data.ticketNumber || '—'}</Row>
        <Row label="Property">{[data.propertyName, data.propertyAddress].filter(Boolean).join(', ') || '—'}</Row>
        {data.asset && <Row label="Asset">{data.asset}</Row>}
        <Row label="Job description">{plain(data.description) || '—'}</Row>
        {data.nteAmount != null && <Row label="NTE amount">{money(data.nteAmount)}</Row>}
        <Row label="Contract amount">{data.contractAmount != null ? money(data.contractAmount) : 'Not set'}</Row>
        <Row label="Bid amount">
          {editing ? (
            <span className="crfp__inline">
              <MoneyInput id="crfp-bid-change" label="New bid amount" value={bid} onChange={setBid} />
              <Button size="sm" loading={busy} disabled={bid == null || bid < 0} onClick={() => act(async () => {
                const r = await updateBid(data.id, Number(bid))
                setEditing(false)
                const over = data.nteAmount && Number(bid) > data.nteAmount ? ` It is over the NTE of ${money(data.nteAmount)}.` : ''
                return `The bid is now ${money(Number(bid))}.${over}${r.unchanged ? ' No change was made.' : r.notified ? ' The project supervisor has been notified.' : ''}`
              })}>Save bid</Button>
              <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setBid(data.bidAmount) }}>Cancel</Button>
            </span>
          ) : (
            <span className="crfp__inline">
              {data.bidAmount != null ? money(data.bidAmount) : 'Not submitted'}
              {canChangeBid && <Button size="sm" variant="ghost" onClick={() => setEditing(true)} title="The project supervisor is told about the change.">Change bid</Button>}
            </span>
          )}
        </Row>
        {data.scheduleDate && <Row label="Schedule date">{data.scheduleDate}</Row>}
        {data.expectedCompletion && <Row label="Expected completion">{data.expectedCompletion}</Row>}
        {data.dateOfCompletion && <Row label="Date of completion">{data.dateOfCompletion}</Row>}
        {data.jobComplete.signed && <Row label="Job complete">{`${data.jobComplete.by}${data.jobComplete.on ? ', ' + data.jobComplete.on : ''}`}</Row>}
        {data.cancellationReason && <Row label="Cancellation reason">{plain(data.cancellationReason)}</Row>}
      </dl>
    </Card>
  )
}

function Respond({ data, blocked, busy, act, setAsk }: { data: RfpPayload; blocked: boolean; busy: boolean; act: Act; setAsk: (a: Ask | null) => void }) {
  const r = data.response
  const [bid, setBid] = useState<number | null>(data.bidAmount)
  const [problem, setProblem] = useState('')
  const [viewing, setViewing] = useState<RfpContract | null>(null)
  const nte = data.nteAmount || 0
  const unsigned = data.contracts.filter(c => c.active && !c.signed)

  const send = async (answer: 'submitBid' | 'accept' | 'reject', withBid: boolean) => {
    if (r.staleResponse) await clearStaleResponse(data.id)
    await maestroPost('contractorRfpRespond', {
      contractorId: data.contractorId,
      entryId: data.id,
      answer,
      ...(withBid && bid != null ? { bidAmount: bid } : {}),
    })
    return answer === 'submitBid' ? 'Bid submitted' : answer === 'accept' ? 'Job accepted' : r.mode === 'contracted' ? 'Contract rejected' : 'Job rejected'
  }
  const respond = (answer: 'submitBid' | 'accept' | 'reject', withBid: boolean) => act(() => send(answer, withBid))

  const amountKnown = () => data.contractAmount != null || data.bidAmount != null || bid != null

  /**
   * Classic: signing is accepting. Save each ticked signature; once the last contract is signed,
   * accept the job (signing was the confirmation). Otherwise say what is left.
   */
  const confirmContract = (contract: RfpContract, fieldIds: string[]) => {
    if (!fieldIds.length) { setViewing(null); return }
    act(async () => {
      for (const id of fieldIds) await signAgreement(contract.id, id)
      setViewing(null)
      if (r.mode !== 'contracted' || r.acceptJob.signed) return 'Agreement confirmed successfully'
      const left = unsigned.filter(c => c.id !== contract.id).length
      if (left) return `Contract signed. You have ${left} more contract${left > 1 ? 's' : ''} to sign before the job is accepted.`
      if (!amountKnown()) return 'Contract signed. Enter your bid amount, then click Sign contract to accept the job.'
      if (blocked) return 'Contract signed. ' + REVIEW_MESSAGE
      await send('accept', data.bidAmount == null && data.contractAmount == null)
      return 'Contract signed and job accepted'
    })
  }

  /** Classic Sign contract: open the next unsigned contract; with none left, accept the job. */
  const signContract = () => {
    setProblem('')
    if (blocked) { setProblem(REVIEW_MESSAGE); return }
    if (!amountKnown()) { setProblem('This contract has no amount. Enter your bid amount above before signing.'); return }
    if (unsigned.length) { setViewing(unsigned[0]); return }
    accept()
  }

  const guard = (): boolean => {
    setProblem('')
    if (blocked) { setProblem(REVIEW_MESSAGE); return false }
    if (r.unsignedContracts > 0) { setProblem(`You have ${r.unsignedContracts} unsigned contract${r.unsignedContracts > 1 ? 's' : ''}. All contracts must be signed before you can proceed.`); return false }
    return true
  }

  const submitBid = () => {
    if (!guard()) return
    if (!data.documents.length) { setProblem("You must submit a RFP document into the 'ATTACHED DOCUMENTS' section before you can submit the bid amount."); return }
    if (bid == null) { setProblem("Please input a 'Bid amount'"); return }
    const over = nte > 0 && bid > nte
    setAsk({
      title: over ? 'Bid Amount Exceeds NTE' : 'Are you sure you are ready to submit your bid?',
      body: <p>{over
        ? 'Your bid exceeds the not-to-exceed amount. You may still submit, but you will need to wait for project supervisor approval before proceeding.'
        : 'After you submit, you can still change the bid until the job is accepted. The project supervisor is notified of changes.'}</p>,
      confirm: over ? 'Submit bid anyway' : 'Submit bid',
      run: () => respond('submitBid', true),
    })
  }

  const accept = () => {
    if (!guard()) return
    const amount = data.contractAmount ?? bid
    if (amount == null) { setProblem("Please input a 'Bid amount'"); return }
    const over = nte > 0 && amount > nte
    setAsk({
      title: over ? 'Bid Amount Exceeds NTE' : 'Are you sure you are ready to accept this job?',
      body: <p>{over
        ? 'Your bid exceeds the not-to-exceed amount. You may still submit, but you will need to wait for project supervisor approval before proceeding.'
        : 'Once you accept, you will not be able to undo this action.'}</p>,
      confirm: over ? 'Accept job anyway' : 'Accept job',
      run: () => respond('accept', data.bidAmount == null && data.contractAmount == null),
    })
  }

  const reject = () => {
    setProblem('')
    if (blocked) { setProblem(REVIEW_MESSAGE); return }
    const what = r.mode === 'contracted' ? 'contract' : 'job'
    setAsk({
      title: `Are you sure you are ready to reject this ${what}?`,
      body: <p>The project supervisor is told that you rejected it.</p>,
      confirm: `Reject ${what}`,
      danger: true,
      run: () => respond('reject', false),
    })
  }

  let body: ReactNode = null
  if (r.mode === 'bid') {
    body = r.bidSubmitted.signed ? (
      <p>Bid submitted{r.bidSubmitted.on ? ` on ${r.bidSubmitted.on}` : ''}{r.bidSubmitted.by ? ` by ${r.bidSubmitted.by}` : ''}. You can change the bid above until the job is accepted.</p>
    ) : (
      <>
        <p>Enter your bid and submit it. Attach your RFP document under Attached documents first.</p>
        <div className="crfp__inline">
          <MoneyInput id="crfp-bid-submit" label="Bid amount" value={bid} onChange={setBid} required />
          <Button loading={busy} onClick={submitBid}>Submit bid</Button>
        </div>
      </>
    )
  } else if (r.mode === 'assigned' || r.mode === 'contracted') {
    const needsBid = data.bidAmount == null && data.contractAmount == null
    body = (
      <>
        <p><strong>{r.mode === 'assigned' ? 'This job has been assigned to you.' : 'A contract is waiting for your signature.'}</strong>{' '}
          {r.mode === 'assigned' ? 'Accept it to begin work, or reject it to return it.' : 'Review the contract, then sign or reject it.'}</p>
        {data.contracts.length > 0 && (
          <table className="crfp__table">
            <thead><tr><th>Contract</th><th>Contract amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.contracts.map(c => (
                <tr key={c.id}>
                  <td>{c.label || c.name}</td>
                  <td>{data.contractAmount != null ? money(data.contractAmount) : data.bidAmount != null ? money(data.bidAmount) : 'Not set'}</td>
                  <td><Pill tone={!c.active ? 'neutral' : c.signed ? 'good' : 'pending'}>{!c.active ? 'Cancelled' : c.signed ? 'Signed' : 'Awaiting signature'}</Pill></td>
                  <td>{c.active && <Button variant="secondary" size="sm" onClick={() => setViewing(c)}>View</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {needsBid && <MoneyInput id="crfp-bid-accept" label="Bid amount" value={bid} onChange={setBid} required />}
        <div className="crfp__actions">
          <Button variant="approve" loading={busy} onClick={r.mode === 'assigned' ? accept : signContract}>
            {r.mode === 'assigned' ? 'Accept job' : 'Sign contract'}
          </Button>
          <Button variant="danger" loading={busy} onClick={reject}>{r.mode === 'assigned' ? 'Reject job' : 'Reject contract'}</Button>
        </div>
      </>
    )
  } else if (r.mode === 'answered') {
    body = <p className={`crfp__answer crfp__answer--${r.answeredTone || 'info'}`}>{r.answeredText}</p>
  }
  if (!body) return null
  return (
    <Card title={r.mode === 'bid' ? 'Submit bid' : 'Accept or reject'}>
      {blocked && <p className="crfp__warn" role="alert">{REVIEW_MESSAGE}</p>}
      {body}
      {problem && <p className="crfp__warn" role="alert">{problem}</p>}
      {viewing && (
        <ContractDialog
          agreementId={viewing.id}
          title={viewing.name || viewing.label}
          busy={busy}
          onClose={() => setViewing(null)}
          onConfirm={ids => confirmContract(viewing, ids)}
        />
      )}
    </Card>
  )
}

function FilePick({ label, busy, onFiles }: { label: string; busy: boolean; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" multiple hidden onChange={e => {
        const files = Array.from((e.target as HTMLInputElement).files || [])
        ;(e.target as HTMLInputElement).value = ''
        if (files.length) onFiles(files)
      }} />
      <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>{label}</Button>
    </>
  )
}

function Documents({ data, busy, act }: { data: RfpPayload; busy: boolean; act: Act }) {
  const upload = (files: File[], fileType: string, entryId: string) =>
    act(async () => {
      const r = await uploadFiles({ curPropertyId: data.vendorInfoId, entryId, fileType }, files)
      if (r.failed) throw new Error(`${r.failed} of ${files.length} file(s) did not upload. ${r.messages.join(' ')}`)
      return files.length === 1 ? 'Document uploaded' : `${files.length} documents uploaded`
    })
  return (
    <Card
      title="Attached documents"
      actions={
        <>
          <FilePick label="+ Document" busy={busy} onFiles={f => upload(f, '', data.id)} />
          {data.projectEntryId && <FilePick label="+ Warranty" busy={busy} onFiles={f => upload(f, 'warranty', data.projectEntryId)} />}
        </>
      }
    >
      {data.documents.length === 0 ? (
        <p className="crfp__muted">No documents yet.</p>
      ) : (
        <ul className="crfp__docs">
          {data.documents.map(d => (
            <li key={d.id}>
              {d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.filename}</a> : d.filename}
              {d.type && d.type !== 'Generic' && <span className="crfp__muted"> · {d.type}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

interface CoView {
  id: string
  propertyId: string
  masterTicket: string
  description: string
  cost: number
  statusLabel: string
  rejectionReason?: string
  ownerTermsSignedBy?: string
  contractorTermsSignedBy?: string
  documents?: Array<{ id: string; filename: string; url: string }>
}

function ChangeOrders({ data, busy, act, setAsk }: { data: RfpPayload; busy: boolean; act: Act; setAsk: (a: Ask | null) => void }) {
  const [form, setForm] = useState<{ id?: string; description: string; cost: number | null; files: File[]; terms: boolean; error: string } | null>(null)
  const [view, setView] = useState<{ co: CoView; review: boolean; terms: boolean; reason: string; rejecting: boolean; error: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const upload = async (propertyId: string, id: string, files: File[]): Promise<string> => {
    if (!files.length) return ''
    const r = await uploadFiles({ curPropertyId: propertyId, entryId: id, fileType: 'Change order document' }, files)
    await changeOrder('attachDocuments', { id })
    return r.failed ? ` ${r.failed === 1 ? 'One document' : `${r.failed} documents`} did not upload. Add ${r.failed === 1 ? 'it' : 'them'} from the project's documents.` : ''
  }

  const saveForm = () => {
    if (!form) return
    if (!form.description.trim()) return setForm({ ...form, error: 'Describe the change.' })
    if (form.cost == null) return setForm({ ...form, error: 'Enter the additional cost.' })
    if (!form.terms) return setForm({ ...form, error: 'Please accept the terms to submit' })
    const f = form
    act(async () => {
      let id = f.id || ''
      let propertyId = ''
      if (id) {
        const v = (await changeOrder('view', { id })).changeOrder as CoView
        propertyId = v.propertyId
        await changeOrder('updateDraft', { id, description: f.description.trim(), cost: f.cost })
        const note = await upload(propertyId, id, f.files)
        await changeOrder('submit', { id })
        setForm(null)
        return 'Change order submitted. The property has been asked to acknowledge it.' + note
      }
      const created = (await changeOrder('create', { rfpEntryId: data.id, side: 'contractor', description: f.description.trim(), cost: f.cost })).changeOrder
      id = created.id
      propertyId = created.propertyId
      const note = await upload(propertyId, id, f.files)
      setForm(null)
      return 'Change order submitted. The property has been asked to acknowledge it.' + note
    })
  }

  const open = async (co: RfpChangeOrder, review: boolean) => {
    try {
      const v = (await changeOrder('view', { id: co.id })).changeOrder as CoView
      setView({ co: v, review, terms: false, reason: '', rejecting: false, error: '' })
    } catch (e) {
      setAsk({ title: 'Change order', body: <p>{errorText(e)}</p>, confirm: 'Close', run: async () => setAsk(null) })
    }
  }

  const editDraft = async (co: RfpChangeOrder) => {
    try {
      const v = (await changeOrder('view', { id: co.id })).changeOrder as CoView
      setForm({ id: co.id, description: v.description || '', cost: v.cost ?? null, files: [], terms: false, error: '' })
    } catch (e) {
      setAsk({ title: 'Change order', body: <p>{errorText(e)}</p>, confirm: 'Close', run: async () => setAsk(null) })
    }
  }

  const actions = (co: RfpChangeOrder): ReactNode[] => {
    const out: ReactNode[] = []
    if (co.status === 'notSubmitted' && co.createdByContractor) {
      out.push(<Button key="e" size="sm" variant="secondary" onClick={() => editDraft(co)}>Edit</Button>)
      out.push(<Button key="d" size="sm" variant="danger" onClick={() => setAsk({ title: 'Delete this change order draft?', body: <p>It was never submitted.</p>, confirm: 'Delete', danger: true, run: () => act(async () => { await changeOrder('deleteDraft', { id: co.id }); return 'Change order deleted' }) })}>Delete</Button>)
    } else if (co.status === 'awaitingContractorAcceptance') {
      out.push(<Button key="r" size="sm" onClick={() => open(co, true)}>Review</Button>)
    } else {
      out.push(<Button key="v" size="sm" variant="secondary" onClick={() => open(co, false)}>View</Button>)
      if (co.createdByContractor && (co.status === 'awaitingPropertyAcknowledgment' || co.status === 'pendingApproval')) {
        out.push(<Button key="c" size="sm" variant="danger" onClick={() => setAsk({ title: 'Cancel this change order?', body: <p>Nothing on the project changes.</p>, confirm: 'Cancel change order', danger: true, run: () => act(async () => { await changeOrder('cancel', { id: co.id }); return 'Change order cancelled' }) })}>Cancel</Button>)
      }
    }
    return out
  }

  const decide = (accept: boolean) => {
    if (!view) return
    if (accept && !view.terms) return setView({ ...view, error: 'Please accept the terms to accept the change order' })
    if (!accept && !view.reason.trim()) return setView({ ...view, error: 'Please give a reason' })
    const v = view
    act(async () => {
      if (accept) {
        const after = await changeOrder('accept', { id: v.co.id })
        setView(null)
        return `Change order accepted. Status: ${after.changeOrder?.statusLabel || ''}`
      }
      await changeOrder('reject', { id: v.co.id, reason: v.reason.trim() })
      setView(null)
      return 'Change order rejected. The property has been told why.'
    })
  }

  const add = () => {
    if (!data.changeOrderActive) {
      setAsk({ title: 'Change orders', body: <p>A change order can only be raised on an accepted assignment or contract.</p>, confirm: 'OK', run: async () => setAsk(null) })
      return
    }
    setForm({ description: '', cost: null, files: [], terms: false, error: '' })
  }

  return (
    <Card title="Change orders" actions={data.propertyId ? <Button size="sm" variant="secondary" onClick={add}>+ Change order</Button> : undefined}>
      {data.changeOrders.length === 0 ? (
        <p className="crfp__muted">No change orders.</p>
      ) : (
        <table className="crfp__table">
          <thead><tr><th>Description</th><th>Additional cost</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.changeOrders.map(co => (
              <tr key={co.id}>
                <td>{co.description}</td>
                <td>{money(co.cost)}</td>
                <td><Pill tone={coTone(co.status)}>{co.statusLabel}</Pill></td>
                <td className="crfp__rowActions">{actions(co)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal open={!!form} title={form?.id ? 'Change order' : 'New change order'} width={560} onClose={() => { if (!busy) setForm(null) }}
        footer={form && (<>
          <Button variant="secondary" onClick={() => setForm(null)} disabled={busy}>Cancel</Button>
          <Button loading={busy} onClick={saveForm}>Submit change order</Button>
        </>)}
      >
        {form && (
          <div className="crfp__form">
            <TextArea id="crfp-co-desc" label="Description of the change" value={form.description} onChange={v => setForm({ ...form, description: v })} required />
            <MoneyInput id="crfp-co-cost" label="Additional cost" value={form.cost} onChange={v => setForm({ ...form, cost: v })} required hint="Use a negative amount for a credit." />
            <div>
              <input ref={fileInput} type="file" multiple hidden onChange={e => {
                const files = Array.from((e.target as HTMLInputElement).files || [])
                ;(e.target as HTMLInputElement).value = ''
                setForm({ ...form, files: [...form.files, ...files] })
              }} />
              <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>Attach documents</Button>
              {form.files.length > 0 && <ul className="crfp__docs">{form.files.map((f, i) => <li key={i}>{f.name}</li>)}</ul>}
            </div>
            <div className="crfp__terms">{CONTRACTOR_TERMS}</div>
            <Checkbox id="crfp-co-terms" label="I accept these terms" checked={form.terms} onChange={v => setForm({ ...form, terms: v })} />
            {form.error && <p className="crfp__warn" role="alert">{form.error}</p>}
          </div>
        )}
      </Modal>

      <Modal open={!!view} title={view?.review ? 'Review change order' : 'Change order'} width={560} onClose={() => { if (!busy) setView(null) }}
        footer={view && (view.review ? (
          view.rejecting ? (<>
            <Button variant="secondary" onClick={() => setView({ ...view, rejecting: false, error: '' })} disabled={busy}>Back</Button>
            <Button variant="danger" loading={busy} onClick={() => decide(false)}>Reject</Button>
          </>) : (<>
            <Button variant="danger" onClick={() => setView({ ...view, rejecting: true, error: '' })} disabled={busy}>Reject this change order</Button>
            <Button variant="approve" loading={busy} onClick={() => decide(true)}>Accept</Button>
          </>)
        ) : <Button variant="secondary" onClick={() => setView(null)}>Close</Button>)}
      >
        {view && (
          <div className="crfp__form">
            <dl className="kv">
              <Row label="Project">{view.co.masterTicket || '—'}</Row>
              <Row label="Status">{view.co.statusLabel}</Row>
              {view.co.rejectionReason && <Row label="Reason">{view.co.rejectionReason}</Row>}
              <Row label="Description">{view.co.description}</Row>
              <Row label="Additional cost">{money(view.co.cost)}</Row>
              <Row label="Owner's Acknowledgment">{view.co.ownerTermsSignedBy ? `Signed by ${view.co.ownerTermsSignedBy}` : 'Not signed yet'}</Row>
              <Row label="Contract Terms">{view.co.contractorTermsSignedBy ? `Signed by ${view.co.contractorTermsSignedBy}` : 'Not signed yet'}</Row>
            </dl>
            {(view.co.documents || []).length > 0 && (
              <ul className="crfp__docs">{(view.co.documents || []).map(d => <li key={d.id}><a href={d.url} target="_blank" rel="noopener noreferrer">{d.filename}</a></li>)}</ul>
            )}
            {view.review && !view.rejecting && (<>
              <div className="crfp__terms">{CONTRACTOR_TERMS}</div>
              <Checkbox id="crfp-co-review-terms" label="I accept these terms" checked={view.terms} onChange={v => setView({ ...view, terms: v })} />
            </>)}
            {view.review && view.rejecting && (
              <TextArea id="crfp-co-reason" label="Reason for rejecting" value={view.reason} onChange={v => setView({ ...view, reason: v })} required />
            )}
            {view.error && <p className="crfp__warn" role="alert">{view.error}</p>}
          </div>
        )}
      </Modal>
    </Card>
  )
}
