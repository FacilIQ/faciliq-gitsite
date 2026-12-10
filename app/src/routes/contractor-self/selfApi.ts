import { maestroGet, maestroPost } from '../../lib/useMaestro'
import type { Entry } from '../../lib/fields'
import type { EditForm } from '../contractors/InfoEditor'
import type { ContractorDocs } from '../contractors/staffApi'

/*
 * A contractor contact's own company record: the classic Vendor/Contractor Info, Contacts and
 * Training tabs (Projects is the contractor-projects port). Every call goes through the Maestro's
 * contractor actions, which check that the caller is an activated contact of this company and
 * allow only the fields the classic page lets a contractor type.
 */

export interface SelfInfoForm extends EditForm {
  name: string
  classicUrl: string
}

export interface SelfContactRow extends Entry {
  /** A login is linked: the row can be edited here. Other rows open on classic. */
  editable: boolean
  classicUrl: string
}

export interface SelfContacts {
  rows: SelfContactRow[]
  editKeys: string[]
  /** Classic + Contact page (adding a contact sends the FacilIQ invite). */
  addUrl: string
}

export interface TrainingFolder {
  id: string
  name: string
  parentId: string | null
  sortOrder: number
  hasLinks: boolean
}

export interface TrainingFile {
  fileId: string
  name: string
  date: string
  type: string
  url: string
}

export interface Training {
  title: string
  /** The Shared Links page (empty when none is set up). */
  pageId?: string
  pageName: string
  setUp: boolean
  folders: TrainingFolder[]
  filesByFolderId: Record<string, TrainingFile[]>
}

type Values = Record<string, unknown>

export const getSelfInfo = (contractorId: string) => maestroGet<SelfInfoForm>('contractorSelfInfo', { contractorId })

export const saveSelfInfo = (contractorId: string, values: Values) =>
  maestroPost<SelfInfoForm>('contractorSelfInfoSave', { contractorId, values })

export const getSelfDocs = (contractorId: string) => maestroGet<ContractorDocs>('contractorSelfDocs', { contractorId })

export const getSelfContacts = (contractorId: string) => maestroGet<SelfContacts>('contractorSelfContacts', { contractorId })

export const getSelfContact = (contractorId: string, contactId: string) =>
  maestroGet<EditForm>('contractorSelfContact', { contractorId, contactId })

export const getSelfNewContact = (contractorId: string) => maestroGet<EditForm>('contractorSelfContactNew', { contractorId })
export const createSelfContact = (contractorId: string, values: Values) =>
  maestroPost<{ id: string }>('contractorSelfContactCreate', { contractorId, values })

export const saveSelfContact = (contractorId: string, contactId: string, values: Values) =>
  maestroPost<EditForm>('contractorSelfContactSave', { contractorId, contactId, values })

export const getTraining = (contractorId: string) => maestroGet<Training>('contractorTraining', { contractorId })

/** Upload files to the company's own info entry, one per request, as the classic dropzone does. */
export async function uploadSelfFiles(contractorId: string, vciEntryId: string, fileType: string, files: File[]): Promise<{ failed: number; messages: string[] }> {
  const qs = new URLSearchParams({
    action: 'contractorSelfUpload',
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
