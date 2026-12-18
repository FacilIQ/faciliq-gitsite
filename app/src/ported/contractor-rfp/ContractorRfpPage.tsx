import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, maestroGet, maestroPost } from '../../api'
import { Button, Card, DateInput, EmptyState, ErrorState, Modal, MoneyInput, Spinner, TextArea, Checkbox } from '../../ui'
import ChangeHistoryButton, { type ContractorTicket } from '../change-history/ChangeHistoryButton'
import { heicToJpeg } from '../../lib/heic'
import { contractorProjectsPath, rememberCompany } from '../../lib/contractorCompany'
import type { Entry, SignatureValue } from '../../lib/fields'
import { EntryEditor } from '../../routes/properties/EntryEditor'
import { ClassicSection, SlotHost } from '../../routes/properties/slots'
import { classicSigText, type MergeSlot } from '../../routes/properties/ClassicForm'
import { reportFid, StatusPill } from '../../routes/properties/mergeRows'
import { ClassicList } from '../../routes/properties/EntryAttachments'
import { Link, useNavigate } from 'react-router-dom'
import {
  changeOrder,
  clearStaleResponse,
  money,
  projectWorkBlocked,
  recordRfpBid,
  signAgreement,
  updateBid,
  uploadFiles,
  type RfpChangeOrder,
  type RfpContract,
  type RfpLine,
  type RfpPayload,
} from './api'
import ContractDialog from './ContractDialog'
import Invoices from './Invoices'
import { BidDialog, ClosedPill, RfpsSection, type BidDraft } from './Rfps'
import './styles.css'

/*
 * A contractor's project (one RFP or contract): the classic contractor edit page, the RFPs and
 * Contracts form with its report rows, drawn by the classic form renderer over the Maestro "self"
 * kind (the fields the contact sees; Status, Schedule date and Bid amount writable where their
 * field permission allows, as classic). Each report row draws what the classic report prints:
 * Status (next action), Notes and communication, Attached Documents / Photos (classic list HTML
 * from contractorRfpLists), RFPs, the Accept / Reject box (contractor-rfp-buttons), Attached
 * Change Orders, Attached Invoices with the Job complete box, and the Project summary.
 * Writes post what the classic page posts (see api.ts).
 */

const CONTRACTOR_TERMS =
  "Contract Terms and Conditions: The Contractor acknowledges and agrees that this Change Order is subject to, and governed by, all terms and conditions of the original contract for this project. All terms and conditions of the original contract shall remain in full force and effect unless expressly modified in writing by this Change Order."

const REVIEW_MESSAGE = 'Your vendor account is still under review. You cannot accept or bid on projects yet.'

/** contractor-next-action-item / sign-contracts-merge: the contractor's next action by status. */
const NEXT_ACTION: Record<string, string> = {
  rfpRequested: 'Submit bid',
  bidSubmitted: 'RFP submitted',
  contractAwarded: 'Sign contract / accept job',
  directlyAssigned: 'Accept / reject job',
  nteExceeded: 'Bid submitted',
  contractSigned: 'Contracted',
  invoiceSent: 'Invoice sent',
  pendingCompletionVerification: 'Pending completion verification',
  jobCompleted: 'Job complete',
  invoicePaid: 'Paid',
  contractLost: 'Contract lost',
  contractRejected: 'Rejected',
}

function NextAction({ status }: { status: string }) {
  if (!status || !NEXT_ACTION[status]) return <div>No action available</div>
  return <div><StatusPill kind="contractor" label={status} text={NEXT_ACTION[status]} /></div>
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

interface RfpLists {
  /** global-invoices on the job, as the contact sees it. */
  invoices?: string
  notes: string
  documents: string
  photos: string
  rfps: RfpLine[]
  errors: string[]
}

type Act = (run: () => Promise<string | void>) => Promise<void>

export default function ContractorRfpPage({ contractorId, entryId }: { contractorId: string; entryId: string }) {
  const [data, setData] = useState<RfpPayload | null>(null)
  const [lists, setLists] = useState<RfpLists | null>(null)
  const [error, setError] = useState<ApiError | Error | null>(null)
  const [loading, setLoading] = useState(true)
  const [blocked, setBlocked] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'good' | 'alert'; text: string } | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [busy, setBusy] = useState(false)
  const [noteForm, setNoteForm] = useState<NoteForm | null>(null)
  const [bidDialog, setBidDialog] = useState<{ problem: string } | null>(null)
  const navigate = useNavigate()
  /** Re-reads the form after an action (status, amounts and signatures change). */
  const [formKey, setFormKey] = useState(0)
  const [ticket, setTicket] = useState<ContractorTicket | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [d, l] = await Promise.all([
        maestroGet<RfpPayload>('contractorRfp', { contractorId, entryId }),
        maestroGet<RfpLists>('contractorRfpLists', { contractorId, entryId }).catch(() => null),
      ])
      setData(d)
      setLists(l)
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
  const act = useCallback<Act>(async (run) => {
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
      setFormKey(n => n + 1)
    }
  }, [load])

  /** Submit bid: upload the document, record the bid on the active RFP, then sign Submit bid. */
  const finishBid = useCallback(async (d: RfpPayload) => {
    await maestroPost('contractorRfpRespond', { contractorId, entryId: d.id, answer: 'submitBid' })
  }, [contractorId])
  const submitBid = async (d: RfpPayload, agreementId: string, bid: BidDraft) => {
    setBusy(true)
    let recorded = false
    try {
      const up = await uploadFiles({ curPropertyId: d.vendorInfoId, entryId: d.id, fileType: 'RFP', showInRfp: true }, bid.files)
      if (up.failed) throw new Error('The bid document could not be uploaded. ' + up.messages.join(' '))
      await recordRfpBid(d.id, agreementId, bid.amount, bid.notes, bid.files.map(f => f.name))
      recorded = true
      await finishBid(d)
      setBidDialog(null)
      setNotice({ tone: 'good', text: 'Bid submitted' })
    } catch (e) {
      // Recorded but not signed: the page offers "Finish submitting bid", so the files are not sent twice.
      if (recorded) { setBidDialog(null); setNotice({ tone: 'alert', text: errorText(e) }) } else setBidDialog({ problem: errorText(e) })
    } finally {
      setBusy(false)
      if (recorded) {
        await load()
        setFormKey(n => n + 1)
      }
    }
  }

  if (loading && !data) return <Card><div className="dt__state"><Spinner /></div></Card>
  if (error && !data) {
    const err = error as ApiError
    if (err.code === 'NOT_ACTIVATED') return <Card><EmptyState icon="shield" title="Your account is not activated yet" message="Your projects show here once FacilIQ activates your account." /></Card>
    if (err.status === 404 || err.code === 'NOT_FOUND') return <Card><EmptyState icon="shield" title="Not available" message="This project is not available for your account." /></Card>
    return <Card><ErrorState message={err.message} onRetry={load} /></Card>
  }
  if (!data) return null

  const activeRfp = (lists?.rfps ?? []).find(r => r.isActiveRfp) ?? null
  const bidOpen = data.response.mode === 'bid' && !data.response.bidSubmitted.signed && !!activeRfp
  const openBid = () => {
    if (blocked) return setNotice({ tone: 'alert', text: REVIEW_MESSAGE })
    const n = data.response.unsignedContracts
    if (n > 0) return setNotice({ tone: 'alert', text: `You have ${n} unsigned contract${n > 1 ? 's' : ''}. All contracts must be signed before you can proceed.` })
    setBidDialog({ problem: '' })
  }
  const finishPending = () => {
    if (blocked) return setNotice({ tone: 'alert', text: REVIEW_MESSAGE })
    void act(async () => { await finishBid(data); return 'Bid submitted' })
  }

  const renderMerge = (r: Parameters<NonNullable<Parameters<typeof EntryEditor>[0]['renderMerge']>>[0], entry: Entry): MergeSlot | null => {
    const fid = reportFid(r.mf)
    switch (fid) {
      case 'contractorProjectAddress':
        return { node: <PropertyCard data={data} onSendNote={() => setNoteForm({ date: todayIso(), note: '', error: '' })} /> }
      case 'contractorProjectName':
        // Classic Config hides this row (the card shows the name).
        return null
      case 'contractorNextActionItem':
        return {
          label: r.mf.label,
          node: <>{<NextAction status={data.status} />}{data.response.recordedOutside && <span className="sourceBadge crfp__outside">Outside FacilIQ</span>}</>,
        }
      case 'globalFormsMerge':
        return { node: <NotesSection data={data} html={lists?.notes ?? ''} busy={busy} act={act} form={noteForm} setForm={setNoteForm} /> }
      case 'rfpDocuments':
        return { node: <DocumentsSection data={data} html={lists?.documents ?? ''} busy={busy} act={act} /> }
      case 'rfpPhotos':
        return { node: <PhotosSection data={data} html={lists?.photos ?? ''} busy={busy} act={act} /> }
      case 'globalRFPAgreements':
        return {
          node: (
            <RfpsSection
              rows={lists?.rfps ?? []}
              status={data.status}
              submitBid={bidOpen && !activeRfp?.bidPending ? <button type="button" className="rfpSubmitBidBtn" disabled={busy} onClick={openBid}>Submit bid</button> : null}
            />
          ),
        }
      case 'contractorRfpButtons':
        return { node: <Respond data={data} activeRfp={activeRfp} onFinishBid={finishPending} blocked={blocked} busy={busy} act={act} setAsk={setAsk} /> }
      case 'contractorChangeOrders':
        return { node: <ChangeOrders data={data} busy={busy} act={act} setAsk={setAsk} /> }
      case 'GlobalInvoices':
        return {
          node: (
            <>
              <Invoices data={data} html={lists?.invoices ?? ''} busy={busy} act={act} reload={load} setAsk={setAsk} />
              <JobComplete data={data} sig={entry.fields.jobComplete?.value as SignatureValue | undefined} contractorId={contractorId} busy={busy} act={act} setAsk={setAsk} />
            </>
          ),
        }
      case 'signContractsMerge':
        return { node: <ProjectSummary data={data} status={data.status} entry={entry} /> }
      case 'changeHistoryRfpsContracts':
        return { node: <ChangeHistoryButton recordId={contractorId} form="rfpsAndContracts" entryId={entryId} onTicket={setTicket} onChanged={() => { load(); setFormKey(n => n + 1) }} /> }
      default:
        return null
    }
  }

  return (
    <div className="crfp">
      <p className="crfp__crumb"><Link to={contractorProjectsPath(contractorId)}>Projects</Link></p>
      {notice && <div className={`crfp__notice crfp__notice--${notice.tone}`} role={notice.tone === 'alert' ? 'alert' : 'status'}>{notice.text}</div>}
      <div className="crfp__form">
        <SlotHost key={formKey}>
          <EntryEditor
            kind="self"
            recordId={contractorId}
            form="rfpsAndContracts"
            entryId={entryId}
            renderMerge={renderMerge}
            rowsAbove={ticketRow(ticket)}
            onCancel={() => navigate(contractorProjectsPath(contractorId))}
            onSaved={() => { load() }}
          />
        </SlotHost>
      </div>
      {bidDialog && activeRfp && <BidDialog data={data} busy={busy} problem={bidDialog.problem} onClose={() => setBidDialog(null)} onSubmit={bid => { void submitBid(data, activeRfp.id, bid) }} />}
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

/**
 * change-history-rfps-contracts: "Formerly <number>" and the Ticket number history card, above the
 * job's current number, once it has changed (the org side's card, project conversion).
 */
function ticketRow(t: ContractorTicket | null): Record<string, ReactNode> | undefined {
  if (!t || (!t.formers.length && t.rows.length < 2)) return undefined
  return {
    projectTitle: (
      <tr key="chTicketBlock" className="rform__row">
        <td colSpan={4} className="crfp__ticket">
          {t.formers.length > 0 && <div className="crfp__formerly" title={`Formerly: ${t.formers.join(', ')}`}>Formerly {t.formers[t.formers.length - 1]}</div>}
          {t.rows.length > 1 && (
            <div id="pcvHistory">
              <details className="pcvCard">
                <summary className="pcvTitle">Ticket number history</summary>
                <table className="pcvTable">
                  <thead><tr><th>Ticket #</th><th>Date</th><th>By</th><th>Reason</th></tr></thead>
                  <tbody>{t.rows.map((r, i) => <tr key={i}><td>{r.ticketNumber}</td><td>{r.date}</td><td>{r.by}</td><td>{r.reason}</td></tr>)}</tbody>
                </table>
              </details>
            </div>
          )}
        </td>
      </tr>
    ),
  }
}

/** contractor-project-address: the Property information card (name, address, phone, cell, email, supervisor). */
function PropertyCard({ data, onSendNote }: { data: RfpPayload; onSendNote: () => void }) {
  const c = data.propertyCard || { phone: '', cell: '', email: '', supervisor: '' }
  const tel = (phone: string) => {
    const [main, ext = ''] = phone.split(/\s*(?:ext\.?|x|#)\s*(?=\d)/i)
    const digits = main.replace(/\D/g, '')
    if (!digits) return phone
    const e = ext.replace(/\D/g, '')
    return <a className="vpiLink" href={`tel:${/^\s*\+/.test(main) ? '+' : ''}${digits}${e ? `,${e}` : ''}`}>{phone}</a>
  }
  const field = (label: string, value: ReactNode) => (
    <div className="vpiField" key={label}><div className="vpiLabel">{label}</div><div className="vpiValue">{value}</div></div>
  )
  const rows: ReactNode[] = []
  if (data.propertyName) rows.push(field('Property name', data.propertyName))
  if (c.legalName) rows.push(field('Legal entity name', c.legalName))
  if (data.propertyAddress) rows.push(field('Property address', data.propertyAddress))
  if (c.phone) rows.push(field('Property phone number', tel(c.phone)))
  if (c.cell) rows.push(field('Property cell number', tel(c.cell)))
  if (c.email) rows.push(field('Property email', <a className="vpiLink" href={`mailto:${encodeURIComponent(c.email).replace(/%40/g, '@')}`}>{c.email}</a>))
  if (c.supervisor) rows.push(field('Project supervisor', <><span>{c.supervisor}</span><a className="vpiSendNote" href="#" onClick={e => { e.preventDefault(); onSendNote() }}>Send note</a></>))
  if (!rows.length) return null
  return <PlacedCard>{rows}</PlacedCard>
}

/**
 * Classic's card.js moves the labelled rows below the card (Project ... Schedule date) into a two-
 * column layout: rows on the left, the card on the right (stacked under 1100px). Here the rows stay
 * where the form draws them; the card sits over the right of their cells and they leave it room.
 */
function PlacedCard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useLayoutEffect(() => {
    const card = ref.current
    const tr = card?.closest('tr')
    if (!card || !tr) return
    const rows: HTMLElement[] = []
    let n = tr.nextElementSibling as HTMLElement | null
    while (n && n.querySelector(':scope > td.rform__label, :scope > td.crfp__ticket')) {
      rows.push(n)
      n = n.nextElementSibling as HTMLElement | null
    }
    tr.classList.add('vpiCardRow')
    rows.forEach(x => x.classList.add('vpiRow'))
    const last = rows[rows.length - 1]
    const fit = () => {
      if (!last) return
      last.style.height = ''
      if (getComputedStyle(card).position !== 'absolute') return
      const extra = card.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom + 12
      if (extra > 0) last.style.height = last.offsetHeight + extra + 'px'
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(card)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
      tr.classList.remove('vpiCardRow')
      rows.forEach(x => x.classList.remove('vpiRow'))
      if (last) last.style.height = ''
    }
  }, [])
  return (
    <details ref={ref} className="vpiCard" open>
      <summary className="vpiTitle">Property information</summary>
      <div className="vpiGrid">{children}</div>
    </details>
  )
}

type NoteForm = { date: string; note: string; error: string }

function todayIso(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** global-forms-merge on the job: + Note opens the classic note (Date, Note); saved on the contractor's Global Notes. */
function NotesSection({ data, html, busy, act, form, setForm }: { data: RfpPayload; html: string; busy: boolean; act: Act; form: NoteForm | null; setForm: (f: NoteForm | null) => void }) {
  const save = () => {
    if (!form) return
    if (!form.date) return setForm({ ...form, error: 'Date is required.' })
    if (!form.note.trim()) return setForm({ ...form, error: 'Note is required.' })
    const f = form
    act(async () => {
      await maestroPost('contractorRfpNote', { contractorId: data.contractorId, entryId: data.id, date: f.date, note: f.note.trim() })
      setForm(null)
      return 'Note added'
    })
  }
  return (
    <>
      <ListSection
        title="Notes and communication"
        kind="note"
        html={html}
        actions={<button type="button" className="btn btn-default" disabled={busy} onClick={() => setForm({ date: todayIso(), note: '', error: '' })}><span className="boldPlus">+</span> Note</button>}
      />
      <Modal open={!!form} title="Global Notes" width={560} onClose={() => { if (!busy) setForm(null) }}
        footer={form && (<>
          <Button variant="secondary" onClick={() => setForm(null)} disabled={busy}>Cancel</Button>
          <Button loading={busy} onClick={save}>Save</Button>
        </>)}
      >
        {form && (
          <div className="crfp__form">
            <DateInput id="crfp-note-date" label="Date" value={form.date} onChange={v => setForm({ ...form, date: v })} required />
            <TextArea id="crfp-note-text" label="Note" value={form.note} onChange={v => setForm({ ...form, note: v })} required />
            {form.error && <p className="crfp__warn" role="alert">{form.error}</p>}
          </div>
        )}
      </Modal>
    </>
  )
}

/** A classic list section (its own heading and add buttons) with the classic table or "No Entries Found". */
function ListSection({ title, kind, html, actions }: { title: string; kind: 'note' | 'document' | 'photo'; html: string; actions?: ReactNode }) {
  return (
    <ClassicSection title={title} actions={actions}>
      {html ? <ClassicList html={html} label={title} kind={kind} rowIds="" canEdit={false} canDelete={false} onAction={() => {}} /> : <div className="cBox hint">No Entries Found</div>}
    </ClassicSection>
  )
}

function FilePick({ label, busy, accept, onFiles }: { label: ReactNode; busy: boolean; accept?: string; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" multiple hidden accept={accept} onChange={e => {
        const files = Array.from((e.target as HTMLInputElement).files || [])
        ;(e.target as HTMLInputElement).value = ''
        if (files.length) onFiles(files)
      }} />
      <button type="button" className="btn btn-default" disabled={busy} onClick={() => input.current?.click()}>{label}</button>
    </>
  )
}

/** rfp-documents: + Document (the contractor's file, on the job) and + Warranty (on the linked project). */
function DocumentsSection({ data, html, busy, act }: { data: RfpPayload; html: string; busy: boolean; act: Act }) {
  const upload = (files: File[], fileType: string, entryId: string) =>
    act(async () => {
      const r = await uploadFiles({ curPropertyId: data.vendorInfoId, entryId, fileType }, files)
      if (r.failed) throw new Error(`${r.failed} of ${files.length} file(s) did not upload. ${r.messages.join(' ')}`)
      return files.length === 1 ? 'Document uploaded' : `${files.length} documents uploaded`
    })
  return (
    <ListSection
      title="Attached Documents"
      kind="document"
      html={html}
      actions={data.vendorInfoId ? (
        <>
          <FilePick label={<><span className="boldPlus">+</span> Document</>} busy={busy} onFiles={f => upload(f, '', data.id)} />
          <FilePick label={<><span className="boldPlus">+</span> Warranty</>} busy={busy} onFiles={f => upload(f, 'warranty', data.projectEntryId || data.id)} />
        </>
      ) : undefined}
    />
  )
}

/** rfp-photos: + Photo uploads to the job (the classic photo dropzone). */
function PhotosSection({ data, html, busy, act }: { data: RfpPayload; html: string; busy: boolean; act: Act }) {
  const upload = (files: File[]) =>
    act(async () => {
      const r = await uploadFiles({ curPropertyId: data.vendorInfoId, entryId: data.id, fileType: '', documentType: 'photo' }, await Promise.all(files.map(heicToJpeg)))
      if (r.failed) throw new Error(`${r.failed} of ${files.length} file(s) did not upload. ${r.messages.join(' ')}`)
      return files.length === 1 ? 'Photo uploaded' : `${files.length} photos uploaded`
    })
  return (
    <ListSection
      title="Attached Photos"
      kind="photo"
      html={html}
      actions={data.vendorInfoId ? <FilePick label={<><span className="boldPlus">+</span> Photo</>} busy={busy} accept="image/*" onFiles={upload} /> : undefined}
    />
  )
}

/** sign-contracts-merge: the read-only Project summary. */
function ProjectSummary({ data, status, entry }: { data: RfpPayload; status: string; entry: Entry }) {
  const showNte = entry.fields.showNteAmount?.value === true
  const row = (label: string, value: ReactNode) => (
    <div className="psRow"><span className="psLabel">{label}</span><span className="psValue">{value}</span></div>
  )
  return (
    <div className="projectSummary">
      {row('Status', status && NEXT_ACTION[status] ? <NextAction status={status} /> : 'No action available')}
      {row('Scheduled date', data.scheduleDate || '—')}
      {showNte && row('NTE amount', data.nteAmount != null ? money(data.nteAmount) : '—')}
      {row('Bid amount', data.bidAmount != null ? money(data.bidAmount) : '—')}
      {row('Contract amount', data.contractAmount != null ? money(data.contractAmount) : 'No contract')}
    </div>
  )
}

/**
 * Global Invoices' contractor box: the Job complete signature, or (Contracted, not yet signed) the
 * "Submit Project as Complete" confirm-and-save. The pre-save refuses it when completion photos
 * or notes are required and missing; that message shows as the notice.
 */
function JobComplete({ data, sig, contractorId, busy, act, setAsk }: { data: RfpPayload; sig: SignatureValue | undefined; contractorId: string; busy: boolean; act: Act; setAsk: (a: Ask | null) => void }) {
  if (sig?.signed) return <div className="crfp__sig">{classicSigText(sig)}</div>
  if (data.status !== 'contractSigned') return null
  const waiting = (data.changeOrders || []).some(c => c.status === 'awaitingContractorAcceptance')
  return (
    <div className="crfp__complete">
      <button
        type="button"
        className="btn btn-default"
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
      >Submit Project as Complete</button>
      <p className="hint">Final invoicing will be available after completion is approved</p>
      {waiting && <p className="hint">A change order on this project is waiting for your review. Accept or reject it before marking the job complete or adding an invoice.</p>}
    </div>
  )
}

function contractPill(c: RfpContract, rejected: boolean): ReactNode {
  if (!c.active) return <ClosedPill outcome={c.outcome || 'cancelled'} reason={c.reason} />
  if (c.signed) return <span className="rfpPill rfpPillGood">Signed</span>
  if (rejected) return <span className="rfpPill rfpPillBad">Rejected</span>
  return <span className="rfpPill rfpPillWait">Awaiting signature</span>
}

/** contractor-rfp-buttons: Submit bid, Accept / Reject job, Sign / Reject contract, or how it was answered. */
function Respond({ data, activeRfp, onFinishBid, blocked, busy, act, setAsk }: { data: RfpPayload; activeRfp: RfpLine | null; onFinishBid: () => void; blocked: boolean; busy: boolean; act: Act; setAsk: (a: Ask | null) => void }) {
  const r = data.response
  const [bid, setBid] = useState<number | null>(data.bidAmount)
  const [problem, setProblem] = useState('')
  const [viewing, setViewing] = useState<RfpContract | null>(null)
  const nte = data.nteAmount || 0
  const unsigned = data.contracts.filter(c => c.active && !c.signed)
  const sent = (data as RfpPayload & { agreementSent?: { on: string; by: string } }).agreementSent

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

  const amountCell = data.contractAmount != null ? money(data.contractAmount) : data.bidAmount != null ? money(data.bidAmount) : 'Not set'
  const contractsTable = data.contracts.length > 0 && (
    <table id="contractsTable" className="table table-condensed rfpContractsTable">
      <thead><tr><th>Contractor</th><th>Contract</th><th>Contract amount</th><th>Sent on</th><th>Sent by</th><th>Status</th><th></th></tr></thead>
      <tbody>
        {data.contracts.map(c => (
          <tr key={c.id}>
            <td>{data.contractorName}</td>
            <td>{c.label}</td>
            <td>{amountCell}</td>
            <td>{sent?.on ?? ''}</td>
            <td>{sent?.by ?? ''}</td>
            <td>{contractPill(c, data.status === 'contractRejected' && r.bidRejected.signed)}</td>
            <td>{c.active ? <a href="#" className="viewAgreementBtn" onClick={e => { e.preventDefault(); setViewing(c) }}>View</a> : <span className="hint agreementClosed">Unavailable</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  const live = data.contracts.filter(c => c.active)

  let body: ReactNode = null
  if (r.mode === 'bid') {
    body = r.bidSubmitted.signed ? (
      <div className="rfpBidPanel"><p className="rfpResponseBlurb"><strong>Bid submitted{data.bidAmount != null ? ` for ${money(data.bidAmount)}` : ''}{r.bidSubmitted.on ? ` on ${r.bidSubmitted.on}` : ''}.</strong></p></div>
    ) : activeRfp?.bidPending ? (
      <div className="rfpBidPanel">
        <p className="rfpResponseBlurb">Your bid of {money(activeRfp.bid)} was recorded but not submitted yet.</p>
        <button type="button" className="rfpSubmitBidBtn rfpFinishBidBtn" disabled={busy} onClick={onFinishBid}>Finish submitting bid</button>
      </div>
    ) : activeRfp ? null : (
      <div className="crfp__sigRow">
        <span>Submit bid</span>
        <span className="crfp__inline">
          <MoneyInput id="crfp-bid-submit" label="Bid amount" value={bid} onChange={setBid} required />
          <button type="button" className="btn btn-default" disabled={busy} onClick={submitBid}>Submit bid</button>
        </span>
      </div>
    )
  } else if (r.mode === 'assigned' || r.mode === 'contracted') {
    const needsBid = data.bidAmount == null && data.contractAmount == null
    body = (
      <div className="rfpResponse" data-mode={r.mode}>
        <p className="rfpResponseBlurb"><strong>{r.mode === 'assigned' ? 'This job has been assigned to you.' : 'A contract is waiting for your signature.'}</strong>{' '}
          {r.mode === 'assigned' ? 'Accept it to begin work, or reject it to return it.' : 'Review the contract, then sign or reject it.'}</p>
        {r.mode === 'contracted' && contractsTable}
        {needsBid && <MoneyInput id="crfp-bid-accept" label="Bid amount" value={bid} onChange={setBid} required />}
        <div className="rfpResponseActions">
          <button type="button" className="btn btn-default rfpPrimaryBtn" disabled={busy} onClick={r.mode === 'assigned' ? accept : signContract}>
            {r.mode === 'assigned' ? 'Accept job' : 'Sign contract'}
          </button>
          <button type="button" className="btn btn-default rfpRejectBtn" disabled={busy} onClick={reject}>{r.mode === 'assigned' ? 'Reject job' : 'Reject contract'}</button>
        </div>
      </div>
    )
  } else if (r.mode === 'answered') {
    const kind = r.answeredTone === 'done' ? 'Done' : r.answeredTone === 'rejected' ? 'Rejected' : 'Info'
    body = (
      <div className="rfpResponse rfpResponseAnswered" data-mode="answered">
        <p className={`rfpResponseBlurb rfpResponse${kind}`}><strong>{r.answeredText}</strong></p>
        {contractsTable}
        {live.length > 0 && (
          <div className="rfpResponseActions"><button type="button" className="btn btn-default rfpViewContractBtn" onClick={() => setViewing(live[0])}>View contract</button></div>
        )}
      </div>
    )
  }
  if (!body) return null
  return (
    <div className="contractorRfpButtons">
      {blocked && r.mode !== 'answered' && <p className="crfp__warn" role="alert">{REVIEW_MESSAGE}</p>}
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
    </div>
  )
}

/** Bid change on an answered bid (classic Edit work details → Bid amount). */
export function ChangeBid({ data, busy, act }: { data: RfpPayload; busy: boolean; act: Act }) {
  const [editing, setEditing] = useState(false)
  const [bid, setBid] = useState<number | null>(data.bidAmount)
  const canChangeBid = data.bidAmount != null && !data.response.bidLocked && data.response.mode !== 'answered'
  if (!canChangeBid) return null
  return editing ? (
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
    <button type="button" className="btn btn-default" onClick={() => setEditing(true)} title="The project supervisor is told about the change.">Change bid</button>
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

function coPill(status: string): string {
  if (status === 'approved') return 'rfpPillGood'
  if (status === 'rejectedByContractor' || status === 'rejectedByProperty') return 'rfpPillBad'
  if (status === 'awaitingContractorAcceptance' || status === 'awaitingPropertyAcknowledgment' || status === 'pendingApproval') return 'rfpPillWait'
  return 'rfpPillMuted'
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="kv__row">
      <dt className="kv__label">{label}</dt>
      <dd className="kv__value">{children}</dd>
    </div>
  )
}

/** contractor-change-orders (contractor side): + Change Order, the job's change orders and their review. */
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
    <ClassicSection
      title="Attached Change Orders"
      actions={data.propertyId ? <button type="button" className="btn btn-default" onClick={add}><span className="boldPlus">+</span> Change Order</button> : undefined}
    >
      {data.changeOrders.length === 0 ? (
        <div className="cBox hint">No Entries Found</div>
      ) : (
        <table className="table table-striped table-condensed">
          <thead><tr><th>Description</th><th>Additional cost</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.changeOrders.map(co => (
              <tr key={co.id}>
                <td>{co.description}</td>
                <td>{co.cost != null ? money(co.cost) : ''}</td>
                <td><span className={`rfpPill ${coPill(co.status)}`}>{co.statusLabel}</span></td>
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
    </ClassicSection>
  )
}
