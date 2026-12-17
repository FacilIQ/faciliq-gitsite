import { useRef, useState, type ReactNode } from 'react'
import { Modal } from '../../ui'
import { ClassicSection } from '../../routes/properties/slots'
import { StatusPill } from '../../routes/properties/mergeRows'
import { money, type RfpLine, type RfpPayload } from './api'
import ContractDialog from './ContractDialog'

/*
 * The RFPs section and the Submit bid dialog of the classic contractor page (global-rfpagreements,
 * contractor-rfp-buttons): the active RFP in its own box with Submit bid on its row, earlier RFPs
 * below it, each with its own bid, notes and bid documents.
 */

const ACCEPTED = ['contractAwarded', 'directlyAssigned', 'contractSigned', 'pendingCompletionVerification', 'jobCompleted', 'invoiceSent', 'invoicePaid']

/** The note icon beside a bid or a Rejected / Cancelled pill: opens the text in a dialog. */
export function NoteIcon({ text, title }: { text: string; title: string }) {
  const [open, setOpen] = useState(false)
  const t = (text || '').trim()
  if (!t) return null
  return (
    <>
      <button type="button" className="rfpBidNotesBtn" title={title} aria-label={title} onClick={() => setOpen(true)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /><path d="M8 13h8M8 17h5" />
        </svg>
      </button>
      <Modal open={open} title={title} width={480} onClose={() => setOpen(false)} footer={<button type="button" className="btn btn-default" onClick={() => setOpen(false)}>Close</button>}>
        <div className="rfpBidNotesText">{t}</div>
      </Modal>
    </>
  )
}

/** Rejected or Cancelled, with its reason. */
export function ClosedPill({ outcome, reason }: { outcome: string; reason?: string }) {
  const rejected = outcome === 'rejected'
  return (
    <span className="rfpBidNowrap">
      <StatusPill label={rejected ? 'rejected' : 'cancelled'} text={rejected ? 'Rejected' : 'Cancelled'} />
      <NoteIcon text={reason || ''} title={rejected ? 'Reason for rejection' : 'Reason for cancellation'} />
    </span>
  )
}

function blurb(line: RfpLine, status: string): string {
  if (ACCEPTED.includes(status)) return 'Your bid on this RFP was accepted.'
  if (status === 'nteExceeded') return 'Bid submitted. It is over the NTE, so the property must approve it before work starts.'
  if (line.bid != null && line.bidOn) return 'Bid submitted. The property is reviewing it.'
  return 'This is the RFP to bid on now. Select View to read it, then Submit bid.'
}

export function RfpsSection({ rows, status, submitBid }: { rows: RfpLine[]; status: string; submitBid: ReactNode }) {
  const [viewing, setViewing] = useState<RfpLine | null>(null)
  const active = rows.find(r => r.isActiveRfp)
  const earlier = rows.filter(r => !r.isActiveRfp)
  const row = (l: RfpLine) => {
    const bid = l.bidPending ? null : l.bid
    const outcome = l.outcome === 'replaced' ? '' : l.outcome
    return (
      <tr key={l.id}>
        <td>{l.templateName}</td>
        <td>{l.sentOn}</td>
        <td>
          {bid != null
            ? <><span className="rfpBidNowrap">{money(bid)}<NoteIcon text={l.notes} title="Bid notes" /></span>{l.bidOn && <><br /><span className="hint">Submitted {l.bidOn}</span></>}</>
            : <span className="hint">{l.isActiveRfp ? 'Not yet submitted' : 'Not submitted'}</span>}
          {outcome ? <><br /><ClosedPill outcome={outcome} reason={l.reason} /></> : !l.isActiveRfp && <><br /><span className="rfpReplacedPill">Replaced</span></>}
        </td>
        <td>{l.docs.length ? l.docs.map((d, i) => <div key={i}>{d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.filename}</a> : d.filename}</div>) : <span className="hint">None</span>}</td>
        <td>
          {l.active ? <a href="#" className="viewAgreementBtn" onClick={e => { e.preventDefault(); setViewing(l) }}>View</a> : <span className="hint agreementClosed">Unavailable</span>}
          {l.isActiveRfp && submitBid}
        </td>
      </tr>
    )
  }
  const table = (lines: RfpLine[]) => (
    <table className="table table-condensed rfpContractorTable">
      <thead><tr><th>RFP Name</th><th>Sent on</th><th>Bid</th><th>Bid documents</th><th></th></tr></thead>
      <tbody>{lines.map(row)}</tbody>
    </table>
  )
  return (
    <ClassicSection title="RFPs">
      {rows.length === 0 ? (
        <div className="cBox hint">No RFPs Found</div>
      ) : (
        <div id="rfpsTable" className="rfpGroups">
          <div className="rfpActiveBox">
            <div className="rfpGroupTitle">Active RFP</div>
            {active
              ? <><p className="rfpGroupBlurb">{blurb(active, status)}</p>{table([active])}</>
              : <p className="rfpGroupEmpty">No active RFP. The RFPs below are closed or were replaced.</p>}
          </div>
          {earlier.length > 0 && <div className="rfpEarlierBox"><div className="rfpGroupTitle">Earlier RFPs</div>{table(earlier)}</div>}
        </div>
      )}
      {viewing && <ContractDialog agreementId={viewing.id} title={viewing.name || viewing.templateName} busy={false} onClose={() => setViewing(null)} onConfirm={() => setViewing(null)} />}
    </ClassicSection>
  )
}

/** "$1,234.50" or "1234.5"; NaN when unreadable or negative. */
function parseBidAmount(raw: string): number {
  const s = raw.replace(/[$,\s]/g, '')
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN
}

export interface BidDraft { amount: number; notes: string; files: File[] }

/** Submit bid: amount, optional notes and the bid document; a bid over the NTE asks once more. */
export function BidDialog({ data, busy, problem, onClose, onSubmit }: { data: RfpPayload; busy: boolean; problem: string; onClose: () => void; onSubmit: (bid: BidDraft) => void }) {
  const [raw, setRaw] = useState('')
  const [notes, setNotes] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [over, setOver] = useState<BidDraft | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const nte = data.nteAmount || 0
  const add = (list: FileList | null | undefined) => {
    const got = Array.from(list || [])
    if (got.length) setFiles(f => [...f, ...got])
  }
  const check = () => {
    const amount = parseBidAmount(raw.trim())
    if (!raw.trim() || !Number.isFinite(amount)) return setError('Enter a valid bid amount')
    if (!files.length) return setError('Add your bid document')
    setError('')
    const bid = { amount, notes: notes.trim(), files }
    if (nte > 0 && amount > nte) return setOver(bid)
    onSubmit(bid)
  }
  const shown = error || problem
  return (
    <Modal
      open
      title={over ? 'Bid amount exceeds NTE' : 'Submit bid'}
      width={480}
      onClose={() => { if (!busy) onClose() }}
      footer={over ? (
        <>
          <button type="button" className="btn btn-default" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="btn rfpSubmitBidBtn" disabled={busy} onClick={() => onSubmit(over)}>{busy ? 'Submitting your bid…' : 'Submit bid anyway'}</button>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-default" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="btn rfpSubmitBidBtn" disabled={busy} onClick={check}>{busy ? 'Submitting your bid…' : 'Submit bid'}</button>
        </>
      )}
    >
      {over ? (
        <>
          <p>Your bid of {money(over.amount)} is over the not-to-exceed amount of {money(nte)}. You may still submit, but the project supervisor must approve it before work starts.</p>
          {shown && <p className="crfp__warn" role="alert">{shown}</p>}
        </>
      ) : (
        <div className="rfpBidForm">
          <label htmlFor="bidDlgAmount">Bid amount <span className="rfpBidRequired">*</span></label>
          <input id="bidDlgAmount" type="text" inputMode="decimal" placeholder="$0.00" autoComplete="off" value={raw} onChange={e => setRaw((e.target as HTMLInputElement).value)} />
          {nte > 0 && <div className="rfpBidHelp">Not-to-exceed amount: {money(nte)}</div>}
          <label htmlFor="bidDlgNotes">Notes <span className="rfpBidOptional">(optional)</span></label>
          <textarea id="bidDlgNotes" rows={3} value={notes} onChange={e => setNotes((e.target as HTMLTextAreaElement).value)} />
          <label htmlFor="bidDlgFile">Bid document <span className="rfpBidRequired">*</span></label>
          <input id="bidDlgFile" ref={input} type="file" multiple hidden onChange={e => { const el = e.target as HTMLInputElement; add(el.files); el.value = '' }} />
          <button
            type="button"
            className="rfpBidDropzone"
            aria-label="Bid document: drop a file here or click to choose one"
            onClick={() => input.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); add(e.dataTransfer?.files) }}
          >Drop your bid document here or click to add it</button>
          {files.length > 0 && (
            <ul className="crfp__docs">
              {files.map((f, i) => <li key={i}>{f.name} <button type="button" className="rfpBidRemove" onClick={() => setFiles(all => all.filter((_, n) => n !== i))}>Remove</button></li>)}
            </ul>
          )}
          <div className="rfpBidHelp">You can change the amount with the edit pencil until the job is accepted.</div>
          {shown && <p className="crfp__warn" role="alert">{shown}</p>}
        </div>
      )}
    </Modal>
  )
}
