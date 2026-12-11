import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EntryEditor } from '../../routes/properties/EntryEditor'
import { ClassicSection, SlotHost } from '../../routes/properties/slots'
import type { MergeSlot } from '../../routes/properties/ClassicForm'
import { reportFid, type MergeCtx } from '../../routes/properties/mergeRows'
import { ClassicList } from '../../routes/properties/EntryAttachments'
import { ContractCard, LienNotice } from '../invoice-submit/InvoicePage'
import { uploadFiles } from './api'
import './styles.css'

/*
 * A contractor contact's invoice, as classic opens it from the job's Attached Invoices: the contractor
 * record's Invoices edit page (editdatarecord, inside the contractor record frame). The Maestro's "self"
 * kind serves the fields the contact sees (contract card, Service completion date ... Invoice amount,
 * Attached Invoices / Lien Release Documents, Invoice status, Submit invoice, Invoice approved / paid)
 * and saves through the contractor invoice gate (selfInvoiceSave). Save and Cancel return to the job,
 * as classic's _dest.
 */

const BLOCKED_EXTS = ['.xls', '.xlsx', '.xlsm', '.csv']

export function contractorDocumentPath(contractorId: string, docId: string): string {
  return `/contractor/${contractorId}/documents/${docId}`
}

export function contractorInvoicePath(contractorId: string, invoiceId: string): string {
  return `/contractor/${contractorId}/invoices/${invoiceId}`
}

function jobPath(contractorId: string, jobId: string): string {
  return `/contractor/${contractorId}/projects/${jobId}`
}

/** Attached Invoices / Lien Release Documents: the classic list, + Invoice and + Lien Release upload to this invoice. */
function InvoiceDocs({ contractorId, invoiceId, html, onUploaded }: { contractorId: string; invoiceId: string; html: string; onUploaded: () => void }) {
  const navigate = useNavigate()
  // The rows classic lists (their id cells): each one's Edit opens its document page.
  const rowIds = Array.from(html.matchAll(/<td class="id[^"]*">(1000201___[0-9]+_[0-9]+)</g)).map(m => m[1]).join(' ')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'good' | 'alert'; text: string } | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const kind = useRef('invoice')
  const start = (fileType: string) => {
    kind.current = fileType
    if (pick.current) {
      pick.current.value = ''
      pick.current.click()
    }
  }
  const onFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (!files.length) return
    const fileType = kind.current
    const ok = fileType === 'invoice' ? files.filter(f => !BLOCKED_EXTS.some(x => f.name.toLowerCase().endsWith(x))) : files
    if (!ok.length) {
      setMsg({ tone: 'alert', text: 'Spreadsheets (.xls, .xlsx, .xlsm, .csv) cannot be uploaded as an invoice. Save it as a PDF first.' })
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      const r = await uploadFiles({ curPropertyId: contractorId, entryId: invoiceId, fileType }, ok)
      if (r.failed) setMsg({ tone: 'alert', text: `${r.failed} of ${ok.length} file(s) did not upload. ${r.messages.join(' ')}` })
      else setMsg({ tone: 'good', text: `${fileType === 'invoice' ? 'Invoice' : 'Lien release'} uploaded. It can take up to a minute to appear in the list.` })
    } finally {
      setBusy(false)
      onUploaded()
    }
  }
  const actions = (
    <>
      <button type="button" className="btn btn-default" disabled={busy} onClick={() => start('invoice')}><span className="boldPlus">+</span> Invoice</button>
      <button type="button" className="btn btn-default" disabled={busy} onClick={() => start('Lien release')}><span className="boldPlus">+</span> Lien Release</button>
    </>
  )
  return (
    <ClassicSection title="Attached Invoices / Lien Release Documents" actions={actions}>
      <input ref={pick} type="file" multiple hidden onChange={e => void onFiles(e.target.files)} />
      {msg && <div className={`crfp__notice crfp__notice--${msg.tone}`} role={msg.tone === 'alert' ? 'alert' : 'status'}>{msg.text}</div>}
      <ClassicList html={html} label="Attached Invoices / Lien Release Documents" kind="document" rowIds={rowIds} canEdit canDelete={false} onAction={a => { if (a.act === 'edit') navigate(contractorDocumentPath(contractorId, a.id)) }} />
    </ClassicSection>
  )
}

export default function ContractorInvoice({ contractorId, invoiceId }: { contractorId: string; invoiceId: string }) {
  const navigate = useNavigate()
  const [key, setKey] = useState(0)
  const jobRef = useRef('')
  const back = () => navigate(jobRef.current ? jobPath(contractorId, jobRef.current) : `/contractor/${contractorId}/projects`)

  const renderMerge = (r: Parameters<NonNullable<Parameters<typeof EntryEditor>[0]['renderMerge']>>[0], _entry: unknown, facts: Record<string, string>, draft: Record<string, unknown>): MergeSlot | null => {
    jobRef.current = facts.linkedJob || jobRef.current
    const fid = reportFid(r.mf) || (/^invoice breadcrumb$/i.test(r.mf.mergeReport?.label ?? '') ? 'invoiceBreadcrumb' : '')
    switch (fid) {
      case 'invoiceBreadcrumb':
        // invoice-breadcrumb (contractor side): the job's project title, linking to the job.
        return {
          node: (
            <>
              <ol className="breadcrumb">
                <li>{facts.linkedJob ? <Link to={jobPath(contractorId, facts.linkedJob)}>{facts.linkedTicket ?? ''}</Link> : null}</li>
              </ol>
              <ContractCard json={facts.invoiceCard} />
            </>
          ),
        }
      case 'invoiceLienUpload':
        return {
          label: r.mf.label,
          help: true,
          node: (
            <>
              <LienNotice ctx={{ facts, draft } as unknown as MergeCtx} />
              <InvoiceDocs contractorId={contractorId} invoiceId={invoiceId} html={facts.invoiceDocsHtml ?? ''} onUploaded={() => setTimeout(() => setKey(n => n + 1), 5000)} />
            </>
          ),
        }
      case 'approvalSignaturesMerge':
        // Classic prints no approval rows to the contractor.
        return { node: null }
      default:
        return null
    }
  }

  return (
    <SlotHost key={key}>
      <EntryEditor
        kind="self"
        recordId={contractorId}
        form="propertyInvoices"
        entryId={invoiceId}
        renderMerge={renderMerge}
        onCancel={back}
        onSaved={() => setKey(n => n + 1)}
      />
    </SlotHost>
  )
}

/**
 * A document on one of the company's invoices, as classic's All Documents page shows it to the
 * contact (the invoice's documents list Edit pencil): Date, Document, Document name, Entry id, Linked
 * item, Show on contractor projects, Contractor, the warranty and lien release fields. Entry id and
 * Contractor are read-only here (the Maestro refuses them). Save and Cancel return to the invoice.
 */
export function ContractorDocument({ contractorId, docId }: { contractorId: string; docId: string }) {
  const navigate = useNavigate()
  const invoiceRef = useRef('')
  const back = () => navigate(invoiceRef.current ? contractorInvoicePath(contractorId, invoiceRef.current) : `/contractor/${contractorId}/projects`)
  const renderMerge = (r: Parameters<NonNullable<Parameters<typeof EntryEditor>[0]['renderMerge']>>[0], _entry: unknown, facts: Record<string, string>): MergeSlot | null => {
    invoiceRef.current = facts.linkedInvoice || invoiceRef.current
    if (reportFid(r.mf) === 'globalFormsLinkedItemMerge') {
      return { label: r.mf.label, node: facts.linkedInvoice ? <Link to={contractorInvoicePath(contractorId, facts.linkedInvoice)}>{facts.linkedLabel || 'View Linked Item'}</Link> : null }
    }
    // Document Upload and the PDF view print nothing on the contact's page.
    return { node: null }
  }
  return (
    <EntryEditor
      kind="self"
      recordId={contractorId}
      form="globalDocuments"
      entryId={docId}
      renderMerge={renderMerge}
      onCancel={back}
      onSaved={back}
    />
  )
}
