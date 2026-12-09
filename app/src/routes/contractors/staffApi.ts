import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import type { Entry } from '../../lib/fields'

/*
 * Staff contractor record: the calls the classic Vendor/Contractor Info page makes.
 *
 * - Info edit, documents and the vendor packet go through the Maestro (contractorInfoForm /
 *   contractorInfoSave / contractorDocs / staffContractorUpload). The classic dropzone carries a
 *   shared key that this public bundle must not; the Maestro checks the caller instead.
 * - Notes post to /b/contractorNotes (list, recipients, create), as the classic Notes field does.
 * - The property review posts to /b/reviewPropertyToggle, as the classic Confirm review does.
 */

export interface PropertyChoice {
  value: string
  label: string
  number: string
}

export interface InfoForm {
  entry: Entry
  editKeys: string[]
  properties: PropertyChoice[]
  classicOnly: string[]
}

export interface StaffDoc {
  id: string
  filename: string
  url: string
  type: string
  typeLabel: string
  created: number | null
}

export interface PacketTable {
  type: string
  required: boolean
  docs: StaffDoc[]
}

export interface ContractorDocs {
  vciEntryId: string
  documents: StaffDoc[]
  packet: PacketTable[]
  status: { missingRequired: string[]; submitted: boolean; active: boolean; rejected: boolean }
  review: { national: boolean; pool: Array<{ id: string; name: string }>; reviewed: string[]; canReview: boolean }
  uploadTypes: string[]
}

export const getInfoForm = (contractorId: string) => maestroGet<InfoForm>('contractorInfoForm', { contractorId })

export const saveInfo = (contractorId: string, values: Record<string, unknown>) =>
  maestroPost<InfoForm>('contractorInfoSave', { contractorId, values })

export const getNewContact = (contractorId: string) => maestroGet<import('./InfoEditor').EditForm>('staffContactNew', { contractorId })
export const createContact = (contractorId: string, values: Record<string, unknown>) =>
  maestroPost<{ id: string }>('staffContactCreate', { contractorId, values })

export const getDocs = (contractorId: string) => maestroGet<ContractorDocs>('contractorDocs', { contractorId })

async function readJson(res: Response): Promise<any> {
  try {
    return await res.json()
  } catch {
    return {}
  }
}

/** Upload files one per request, as the classic dropzone does. Returns how many failed and why. */
export async function uploadContractorFiles(contractorId: string, vciEntryId: string, fileType: string, files: File[]): Promise<{ failed: number; messages: string[] }> {
  const qs = new URLSearchParams({
    action: 'staffContractorUpload',
    curPropertyId: contractorId,
    entryId: vciEntryId,
    documentType: 'document',
  })
  if (fileType) qs.set('fileType', fileType)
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

/** The classic Confirm review: one call with every reviewed property (Selected Properties Filtered). */
export async function confirmReview(vciEntryId: string, reviewedIds: string[]): Promise<void> {
  const url = `/b/reviewPropertyToggle?contractorId=${encodeURIComponent(vciEntryId)}&reviewedIds=${encodeURIComponent(reviewedIds.join(','))}`
  let res: Response
  try {
    res = await fetch(url, { credentials: 'same-origin' })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', { code: 'NETWORK' })
  }
  const data = await readJson(res)
  if (!res.ok || data.ok === false) throw new ApiError(data.error || `Could not save the review (${res.status}).`, { status: res.status })
}

// ------------------------------------------------------------------ notes (/b/contractorNotes)

export type NoteAudience = 'internal' | 'vendor'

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
  createdAt: number | null
  notified: string
  decision: string
}

const NOTES = '/b/contractorNotes'

export async function listNotes(contractorId: string, audience: NoteAudience): Promise<Note[]> {
  const res = await fetch(`${NOTES}?action=list&contractorId=${encodeURIComponent(contractorId)}&audience=${audience}`, { credentials: 'same-origin' })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new ApiError(data.error || `Could not load the notes (${res.status}).`, { status: res.status })
  return data.notes as Note[]
}

export async function noteRecipients(contractorId: string, audience: NoteAudience): Promise<{ org: NoteGroup; contractor: NoteGroup }> {
  const res = await fetch(`${NOTES}?action=recipients&contractorId=${encodeURIComponent(contractorId)}&audience=${audience}`, { credentials: 'same-origin' })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new ApiError(data.error || `Could not load the people to notify (${res.status}).`, { status: res.status })
  return data.groups
}

/** The classic composer's post: form-encoded, recipients a JSON list of "org:<id>" / "contractor:<id>". */
export async function postNote(contractorId: string, audience: NoteAudience, text: string, recipients: string[]): Promise<{ note: Note; warning: string }> {
  const body = new URLSearchParams({ action: 'create', contractorId, audience, text, recipients: JSON.stringify(recipients) })
  const res = await fetch(NOTES, { method: 'POST', body, credentials: 'same-origin' })
  const data = await readJson(res)
  if (!res.ok || !data.ok) throw new ApiError(data.error || `The note was not saved (${res.status}).`, { status: res.status })
  return { note: data.note as Note, warning: String(data.warning || '') }
}
