import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Card, ErrorState, Spinner } from '../../ui'
import { getDocs, uploadContractorFiles, type ContractorDocs, type StaffDoc } from './staffApi'

/*
 * Documents and the vendor packet on a contractor, for staff (the classic Documents and Vendor
 * packet docs fields on Vendor/Contractor Info). Documents lists every file filed under the
 * contractor's info entry; the packet has one table per packet type, each with its own upload, and
 * the packet status in the words the classic page uses for staff. Uploads go through the Maestro.
 * Deleting stays on the classic page (it needs the document-deletion endorsement).
 *
 * A contractor's own record uses the same tab with its own calls (`api`) and the vendor wording of
 * the classic banner; the property review shows as the read-only Property Review Status.
 */

export interface DocumentsApi {
  getDocs: () => Promise<ContractorDocs>
  upload: (vciEntryId: string, fileType: string, files: File[]) => Promise<{ failed: number; messages: string[] }>
}

function when(ms: number | null): string {
  return ms ? new Date(ms).toLocaleDateString() : ''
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

function DocList({ docs, showType }: { docs: StaffDoc[]; showType?: boolean }) {
  if (!docs.length) return <p className="muted">No entries found.</p>
  return (
    <table className="cdocs__table">
      <thead>
        <tr><th scope="col">Date</th><th scope="col">Document</th>{showType && <th scope="col">Type</th>}</tr>
      </thead>
      <tbody>
        {docs.map(d => (
          <tr key={d.id}>
            <td>{when(d.created)}</td>
            <td>{d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer">{d.filename}</a> : d.filename}</td>
            {showType && <td>{d.typeLabel}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The vendor wording of the classic packet banner (vendor-packet-documents, non-staff copy). */
function VendorPacketStatus({ status }: { status: ContractorDocs['status'] }) {
  if (status.active) return <div className="banner banner--good" role="status"><strong>Your account is active.</strong></div>
  if (status.rejected) {
    return <div className="banner banner--alert" role="status"><strong>Changes requested.</strong> Update your information or documents, then Save your info to resubmit your packet.</div>
  }
  if (status.missingRequired.length) {
    return <div className="banner banner--warn" role="status"><strong>Still required:</strong> {status.missingRequired.join(', ')}. Please upload one of each required document below.</div>
  }
  if (status.submitted) return <div className="banner banner--good" role="status"><strong>Your packet has been submitted for review.</strong> We'll email you once it has been approved.</div>
  return <div className="banner banner--info" role="status"><strong>All required documents are uploaded.</strong> Complete the required company fields, then Save your info to submit your packet for review.</div>
}

/** The contractor's read-only Property Review Status (vendor-packet-documents renderPropertyReview). */
function ReviewStatus({ review }: { review: ContractorDocs['review'] }) {
  if (review.national || !review.pool.length) return null
  const done = new Set(review.reviewed)
  return (
    <section className="fsection">
      <h3 className="fsection__title">Property Review Status</h3>
      <p className="muted">Properties still under review are listed below.</p>
      <ul className="cdocs__review">
        {review.pool.map(p => (
          <li key={p.id}>{done.has(p.id) ? <>&#10003; {p.name}</> : <>{p.name} <span className="muted">(under review)</span></>}</li>
        ))}
      </ul>
    </section>
  )
}

/** The staff wording of the classic packet banner (vendor-packet-documents, isGlobal copy). */
function PacketStatus({ status }: { status: ContractorDocs['status'] }) {
  if (status.active) return <div className="banner banner--good" role="status"><strong>This contractor is active.</strong> They can now access projects.</div>
  if (status.rejected) {
    return <div className="banner banner--alert" role="status"><strong>Changes requested.</strong> An approver rejected the packet; the reason is in Vendor Correspondence. It goes back to approval when the vendor saves their info again.</div>
  }
  if (status.missingRequired.length) {
    return <div className="banner banner--warn" role="status"><strong>Packet incomplete.</strong> The vendor has not uploaded: {status.missingRequired.join(', ')}.</div>
  }
  if (status.submitted) return <div className="banner banner--good" role="status"><strong>Packet submitted for review.</strong> Approvers act on it under Approvals → Contractors.</div>
  return <div className="banner banner--info" role="status"><strong>All required documents are uploaded.</strong> The vendor has not submitted yet: the packet submits when they save their info with the required company fields filled in.</div>
}

export default function DocumentsTab({ contractorId, api, vendor = false, part = 'all' }: {
  contractorId: string
  /** The vendor packet alone, in the Vendor/Contractor Info "Vendor packet docs" row. */
  part?: 'all' | 'packet'
  api?: DocumentsApi
  /** The contractor's own record: vendor banner wording and the read-only property review. */
  vendor?: boolean
}) {
  const [data, setData] = useState<ContractorDocs | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState<{ tone: 'good' | 'alert'; text: string } | null>(null)

  const calls: DocumentsApi = api ?? { getDocs: () => getDocs(contractorId), upload: (entryId, fileType, files) => uploadContractorFiles(contractorId, entryId, fileType, files) }
  const load = useCallback(() => {
    calls.getDocs()
      .then(d => { setData(d); setError('') })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [contractorId])
  useEffect(load, [load])

  if (error && !data) return <div className="tabpad"><ErrorState title="Documents did not load" message={error} onRetry={load} /></div>
  if (!data) return <div className="tabpad"><div className="dt__state"><Spinner /></div></div>

  const upload = async (fileType: string, files: File[]) => {
    setBusy(fileType || 'documents')
    setNotice(null)
    try {
      const r = await calls.upload(data.vciEntryId, fileType, files)
      if (r.failed) setNotice({ tone: 'alert', text: `${r.failed} of ${files.length} file(s) did not upload. ${r.messages.join(' ')}` })
      else setNotice({ tone: 'good', text: files.length === 1 ? 'Document uploaded.' : `${files.length} documents uploaded.` })
      load()
    } finally {
      setBusy('')
    }
  }

  const packet = (
    <>
      {vendor ? <VendorPacketStatus status={data.status} /> : <PacketStatus status={data.status} />}
      {data.packet.map(p => (
        <section key={p.type} className="fsection">
          <div className="cdocs__head">
            <h3 className="fsection__title">{p.type}{p.required ? ' (required)' : ''}</h3>
            <FilePick label={`+ ${p.type}`} busy={busy === p.type} onFiles={f => upload(p.type, f)} />
          </div>
          <DocList docs={p.docs} />
        </section>
      ))}
      {vendor && <ReviewStatus review={data.review} />}
    </>
  )
  if (part === 'packet') return (
    <div className="cdocs">
      {notice && <div className={`banner banner--${notice.tone}`} role={notice.tone === 'alert' ? 'alert' : 'status'}>{notice.text}</div>}
      {packet}
    </div>
  )
  return (
    <div className="tabpad cdocs">
      {notice && <div className={`banner banner--${notice.tone}`} role={notice.tone === 'alert' ? 'alert' : 'status'}>{notice.text}</div>}
      <Card title="Attached Documents" actions={<FilePick label="+ Document" busy={busy === 'documents'} onFiles={f => upload('', f)} />}>
        <DocList docs={data.documents} showType />
      </Card>
      <Card title="Vendor packet">{packet}</Card>
    </div>
  )
}
