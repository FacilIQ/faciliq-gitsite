import { ApiError } from '../../api'

/*
 * Contractor project page: the calls the classic contractor page makes, sent the same way.
 *
 * - Submit bid, Accept job and Reject: the classic page ticks a signature and saves the form. That
 *   has no JSON endpoint, so it goes through the Maestro (contractorRfpRespond), which runs the
 *   same checks and the same RFP pre-save and post-save.
 * - Bid change, stale-answer reset, vendor review status, change orders and correspondence: the
 *   classic page already posts JSON to its own endpoints; these post the same bodies there.
 * - Files: the classic dropzone carries a shared key, which this public bundle must not. Uploads
 *   go to the Maestro (contractorUpload) with the dropzone's query parameters; it checks the
 *   caller owns the row and then runs the dropzone's own code.
 */

export type Tone = 'done' | 'rejected' | 'info' | ''

export interface SigState {
  signed: boolean
  on: string
  by: string
  /** Classic merge tag text (Name, date time zone; or [System]). */
  tag?: string
}

export interface RfpDocument {
  id: string
  filename: string
  type: string
  url: string
}

export interface RfpChangeOrder {
  id: string
  status: string
  statusLabel: string
  description: string
  cost: number | null
  createdByContractor: boolean
  approvedDate: string
}

export interface RfpContract {
  id: string
  name: string
  label: string
  active: boolean
  signed: boolean
  /** rejected | cancelled once closed, with its reason. */
  outcome?: string
  reason?: string
}

/** One RFP on the job (global-rfpagreements), with its own bid. */
export interface RfpLine {
  id: string
  name: string
  templateName: string
  active: boolean
  /** The newest RFP still active: the one to bid on now. */
  isActiveRfp: boolean
  sentOn: string
  bid: number | null
  bidOn: string
  /** The bid is recorded on the RFP but Submit bid never saved. */
  bidPending: boolean
  notes: string
  /** rejected | cancelled | replaced | '' */
  outcome: string
  reason: string
  docs: Array<{ filename: string; url: string }>
}

export interface RfpResponse {
  mode: 'bid' | 'assigned' | 'contracted' | 'answered' | 'none'
  answeredText: string
  answeredTone: Tone
  staleResponse: boolean
  recordedOutside: boolean
  bidSubmitted: SigState
  acceptJob: SigState
  bidRejected: SigState
  unsignedContracts: number
  bidLocked: boolean
}

export interface RfpPayload {
  id: string
  contractorId: string
  contractorName: string
  vendorInfoId: string
  project: string
  ticketNumber: string
  propertyName: string
  propertyAddress: string
  /** contractor-project-address: values the Property Settings checkboxes leave visible (blank = hidden). */
  propertyCard?: { legalName?: string; phone: string; cell: string; email: string; supervisor: string }
  propertyId: string
  projectEntryId: string
  projectKind: 'capex' | 'rm' | ''
  asset: string
  status: string
  statusLabel: string
  description: string
  nteAmount: number | null
  contractAmount: number | null
  bidAmount: number | null
  scheduleDate: string
  expectedCompletion: string
  dateOfCompletion: string
  cancellationReason: string
  jobComplete: SigState
  response: RfpResponse
  contracts: RfpContract[]
  documents: RfpDocument[]
  changeOrders: RfpChangeOrder[]
  changeOrderActive: boolean
  classicUrl: string
  invoices: RfpInvoice[]
  invoicePolicy: InvoicePolicy
}

export interface RfpInvoice {
  id: string
  invoiceNum: string
  invoiceType: string
  invoiceTypeLabel: string
  amount: number | null
  /** yyyy-MM-dd or '' */
  invoiceDate: string
  serviceCompletionDate: string
  statusLabel: string
  submitted: SigState
  rejected: boolean
  approved: boolean
  /** A draft, or rejected since its last submit. */
  editable: boolean
  invoiceDocs: RfpDocument[]
  lienDocs: RfpDocument[]
}

/** What the classic invoice section offers on this job. Hints only: Invoice Pre-save decides. */
export interface InvoicePolicy {
  canAdd: boolean
  blockedReason: string
  types: Array<{ value: string; label: string; locked: boolean }>
  typeMessages: string[]
  allowance: { percent: number; cap: number; invoiced: number; remaining: number } | null
  lienThreshold: number | null
  requireInvoiceNum: boolean
  approvalMode: string
}

export interface InvoiceFields {
  serviceCompletionDate: string
  invoiceDate: string
  invoiceNum: string
  invoiceType: string
  invoiceAmount: number | null
}

async function readJson(res: Response): Promise<any> {
  try {
    return await res.json()
  } catch {
    return {}
  }
}

/** POST JSON to a classic endpoint (same origin, the session cookie rides along). */
async function postJson(url: string, body: unknown): Promise<any> {
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', { code: 'NETWORK' })
  }
  return { res, body: await readJson(res) }
}

const usd = (n: number) => '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
export const money = (n: number | null | undefined) => (n == null || !isFinite(Number(n)) ? '' : usd(Number(n)))

/**
 * Change a saved bid (the classic edit pencil): /b/agreements updateBid. One retry after a
 * "version mismatch", as the classic page does.
 */
export async function updateBid(rfpEntryId: string, bidAmount: number): Promise<{ unchanged?: boolean; notified?: boolean }> {
  const once = () => postJson('/b/agreements?action=updateBid', { rfpEntryId, bidAmount })
  let r = await once()
  if (r.body && !r.body.success && /version mismatch/i.test(r.body.error || '')) {
    await new Promise(done => setTimeout(done, 1500))
    r = await once()
  }
  if (!r.body || !r.body.success) throw new Error((r.body && r.body.error) || 'The bid could not be saved.')
  return r.body
}

/** Record the bid on the active RFP (amount, notes, the uploaded files' names): /b/agreements recordRfpBid. */
export async function recordRfpBid(rfpEntryId: string, agreementId: string, bidAmount: number, notes: string, docNames: string[]): Promise<void> {
  const r = await postJson('/b/agreements?action=recordRfpBid', { rfpEntryId, agreementId, bidAmount, notes, docNames })
  if (!r.body || !r.body.success) throw new Error((r.body && r.body.error) || 'The bid could not be recorded on the RFP.')
}

/** The offer was sent again but this row still has the earlier answer: clear it first. */
export async function clearStaleResponse(rfpId: string): Promise<void> {
  const r = await postJson('/b/agreements?action=clearStaleResponse', { rfpId })
  if (!r.body || r.body.success !== true) throw new Error((r.body && r.body.error) || 'Could not get this job ready for your answer.')
}

export interface AgreementSignature {
  fieldId: string
  fieldLabel: string
  signatureType: 'contractor' | 'staff' | string
  isSigned: boolean
  required: boolean
}

export interface Agreement {
  agreementId: string
  agreementName: string
  mergedContent: string
  signatureMetadata: AgreementSignature[]
}

/** The contract as the classic View/Sign dialog shows it: /b/agreements getAgreement. */
export async function getAgreement(agreementId: string): Promise<Agreement> {
  let res: Response
  try {
    res = await fetch('/b/agreements?action=getAgreement&agreementId=' + encodeURIComponent(agreementId), { credentials: 'same-origin', cache: 'no-store' })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', { code: 'NETWORK' })
  }
  const body = await readJson(res)
  if (!res.ok || !body || typeof body.mergedContent !== 'string') throw new Error('Failed to load agreement')
  return body as Agreement
}

/** Sign one contractor signature on a contract (classic: one POST per ticked signature). */
export async function signAgreement(agreementId: string, fieldId: string): Promise<void> {
  const r = await postJson('/b/agreements?action=signAgreement&agreementId=' + encodeURIComponent(agreementId) + '&fieldId=' + encodeURIComponent(fieldId), {})
  if (!r.body || r.body.success !== true) throw new Error((r.body && r.body.error) || 'Some signatures failed to save')
}

/** True while the vendor account is still under review for this contractor (classic: blocks answers). */
export async function projectWorkBlocked(contractorId: string): Promise<boolean> {
  try {
    const res = await fetch('/b/vendorOnboarding?action=status&contractorId=' + encodeURIComponent(contractorId), { credentials: 'same-origin' })
    const data = await readJson(res)
    return !!(data && data.canDoProjectWork === false)
  } catch {
    return false
  }
}

/** /b/changeOrders, as the classic change-order table posts: { action, ...data } → { ok, ... }. */
export async function changeOrder<T = any>(action: string, data: Record<string, unknown>): Promise<T> {
  const r = await postJson('/b/changeOrders', { action, ...data })
  if (!r.res.ok || !r.body || !r.body.ok) throw new Error(r.body?.error || `${action} failed (${r.res.status})`)
  return r.body as T
}

export interface UploadTarget {
  /** The record (or an entry on it) the file is filed on: the contractor's info entry or a property. */
  curPropertyId: string
  entryId: string
  documentType?: 'document' | 'photo'
  fileType?: string
  showInRfp?: boolean
}

/** Upload files one per request (as the classic change-order dialog does). Returns how many failed and why. */
export async function uploadFiles(target: UploadTarget, files: File[]): Promise<{ failed: number; messages: string[] }> {
  const qs = new URLSearchParams({
    action: 'contractorUpload',
    curPropertyId: target.curPropertyId,
    entryId: target.entryId,
    documentType: target.documentType || 'document',
  })
  if (target.fileType) qs.set('fileType', target.fileType)
  if (target.showInRfp) qs.set('showInRfp', 'true')
  let failed = 0
  const messages: string[] = []
  for (const file of files) {
    try {
      const body = new FormData()
      body.append('file', file, file.name)
      const res = await fetch('/b/faciliqMaestro?' + qs.toString(), { method: 'POST', credentials: 'same-origin', body })
      if (!res.ok) {
        failed++
        const text = await res.text().catch(() => '')
        let detail = text
        try {
          const j = JSON.parse(text)
          detail = j.detail || j.error || text
        } catch {
          /* plain text from the upload code */
        }
        if (detail) messages.push(`${file.name}: ${detail.slice(0, 300)}`)
      }
    } catch {
      failed++
      messages.push(`${file.name}: could not reach the server.`)
    }
  }
  return { failed, messages }
}

// ------------------------------------------------------------------ correspondence

export interface NotePerson {
  id: string
  name: string
  title?: string
  side: string
  primary?: boolean
}

export interface NoteGroup {
  label: string
  side: string
  fallback?: boolean
  people: NotePerson[]
}

export interface Note {
  id: string
  text: string
  author: string
  authorSide: 'contractor' | 'org'
  createdAt: number
  notified: string
}

const NOTES = '/b/contractorNotes'

export async function listCorrespondence(contractorId: string): Promise<Note[]> {
  const res = await fetch(`${NOTES}?action=list&contractorId=${encodeURIComponent(contractorId)}&audience=vendor`, { credentials: 'same-origin' })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not load correspondence (${res.status}).`)
  return data.notes as Note[]
}

export async function correspondenceRecipients(contractorId: string): Promise<{ org: NoteGroup; contractor: NoteGroup }> {
  const res = await fetch(`${NOTES}?action=recipients&contractorId=${encodeURIComponent(contractorId)}&audience=vendor`, { credentials: 'same-origin' })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `Could not load recipients (${res.status}).`)
  return data.groups
}

/** The classic composer's post: form-encoded create with recipients as a JSON list of "org:<id>" / "contractor:<id>". */
export async function postCorrespondence(contractorId: string, text: string, recipients: string[]): Promise<Note> {
  const body = new URLSearchParams({ action: 'create', contractorId, audience: 'vendor', text, recipients: JSON.stringify(recipients) })
  const res = await fetch(NOTES, { method: 'POST', body, credentials: 'same-origin' })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new Error(data.error || `The note was not saved (${res.status}).`)
  return data.note as Note
}
