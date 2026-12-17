import { useCallback, useEffect, useRef, useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { heicToJpeg } from '../../lib/heic'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { cleanInPlace } from '../../lib/safeHtml'
import { Button, Card, Checkbox, DateInput, ErrorState, FormField, Modal, Select, Spinner, TextArea, TextInput } from '../../ui'
import ExternalNotes from './ExternalNotes'
import AssetSiteEvaluations from './AssetSiteEvaluations'
import { useNavigate } from 'react-router-dom'
import { ClassicSection, InSlot } from './slots'
import { manifestFor } from '../../lib/manifest'

/** The record form each list shows (its summary checkboxes carry the field's own label text). */
const LIST_FORM: Partial<Record<string, string>> = { document: 'globalDocuments', photo: 'globalPhotos', note: 'globalNotes' }

/** Column label → checkbox label text for a list's boolean summary fields. */
function checkboxLabels(kind: string): Map<string, string> {
  const out = new Map<string, string>()
  const name = LIST_FORM[kind]
  const m = name ? manifestFor(name) : undefined
  const walk = (x: unknown): void => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) { x.forEach(walk); return }
    const o = x as Record<string, unknown>
    if (o.type === 'boolean' && typeof o.label === 'string' && typeof o.checkboxLabel === 'string') out.set(o.label, o.checkboxLabel)
    Object.values(o).forEach(walk)
  }
  walk(m)
  return out
}

/** A classic row icon (pencil / trash), as the classic list draws its Edit and Delete links. */
function rowIcon(name: 'pencil' | 'trash', title: string): HTMLElement {
  const span = document.createElement('span')
  span.title = title
  const img = document.createElement('img')
  img.src = `${CLASSIC_ORIGIN}/images/icons/relate-icons/${name}.svg`
  img.className = 'svg'
  img.alt = title
  span.appendChild(img)
  return span
}

/*
 * Notes, documents and photos on a CapEx project, R&M item, incident or asset: the classic edit
 * page's Global Notes / Global Documents / Global Photos sections. The Maestro (entryAttachments)
 * runs each classic report's own list code and returns its HTML; only the table is shown here, with
 * the row buttons put in by this page from `rows` (the rows the list shows). Adds go through the
 * Maestro: a note (entryNote) and files (entryUpload, which runs the classic upload endpoint's code,
 * so naming, types and limits stay classic). Row actions: Edit a note (Date, Note) or a document's
 * name (entryAttachmentEdit), Delete (entryAttachmentDelete; needs the Document/Note/Photo Deletion
 * endorsement, as classic), and a photo's Show to vendor/contractor checkbox (entryPhotoShare).
 * A photo's Edit still opens the classic page. On CapEx and R&M the Vendor/Contractor Notes
 * section follows (ExternalNotes).
 */

export const ATTACHMENT_FORMS = ['projects', 'maintenanceReq', 'incidentReport', 'assets', 'actionItemsForm', 'contractorChangeOrders', 'buildings', 'propertyInvoices', 'propertyInformation', 'rmPropertyBudget', 'globalNotes', 'externalAgreements', 'siteVisits']
/** Forms whose document uploads carry a fixed type per button (invoice: + Invoice, + Lien Release). */
const FIXED_DOC_TYPES: Record<string, Array<{ type: string; label: string; title: string }>> = {
  propertyInvoices: [
    { type: 'invoice', label: 'Invoice', title: 'Add an invoice' },
    { type: 'Lien release', label: 'Lien Release', title: 'Add a lien release' },
  ],
}

interface Rows {
  notes: Array<{ id: string; date: string; note: string }>
  documents: Array<{ id: string; name: string }>
  photos: Array<{ id: string; show: boolean }>
  /** Attached Action Items (projects, R&M) the caller can open. */
  actionItems?: Array<{ id: string }>
}

interface Attachments {
  /** null where the form's page has no such list (buildings: no documents; invoices: no notes). */
  notes: string | null
  documents: string | null
  photos: string | null
  /** Attached Action Items (global-action-items), or null where the form has none. */
  actionItems?: string | null
  /** Whether the caller may change action items (their pencils open the SPA editor). */
  canEditActionItems?: boolean
  canAdd: boolean
  canEdit: boolean
  canDelete: boolean
  rows: Rows
  /** The Vendor/Contractor Notes section belongs on this form (CapEx, R&M). */
  external: boolean
  /** Document types the + Document dialog offers ('' = untyped, as the classic dropzone). */
  docTypes: string[]
  errors: string[]
  /** Assets: the Capex Projects / R&M Projects lists (null where the caller cannot reach the form). */
  projectLists?: {
    capex?: ProjectList | null
    rm?: ProjectList | null
    building?: ProjectList | null
    /** Assets: Site Evaluations (asset-site-evaluations cards). */
    siteEvaluations?: { html: string } | null
    /** Property Information: R&M Yearly Budgets (null on No Access), Active contractors, Management Contacts. */
    rmBudget?: ProjectList | null
    activeContractor?: ProjectList | null
    contacts?: { rows: Contact[]; canEdit: boolean } | null
    insurance?: { rows: InsuranceDoc[]; canEdit: boolean } | null
  } | null
}

interface InsuranceDoc {
  id: string
  url: string
  file: string
  name: string
  date: string
}

interface Contact {
  id: string
  role: string
  name: string
}

interface ProjectList {
  html: string
  canEdit: boolean
  rows: Array<{ id: string }>
}

export type Kind = 'note' | 'document' | 'photo' | 'actionItem' | 'project' | 'rmItem' | 'buildingProject' | 'rmBudget' | 'activeContractor' | 'contact' | 'insuranceDoc'
/** The form a project list's rows open in. */
const LIST_ENTRY_FORM: Partial<Record<Kind, string>> = { note: 'globalNotes', document: 'globalDocuments', photo: 'globalPhotos', actionItem: 'actionItemsForm', project: 'projects', rmItem: 'maintenanceReq', buildingProject: 'projects', rmBudget: 'rmPropertyBudget', activeContractor: 'propertyActiveContractors', insuranceDoc: 'propertyInsuranceDocuments' }
/** Property Information's own lists: deleted through propertyListDelete. */
const PROPERTY_LIST_FORM: Partial<Record<Kind, string>> = { rmBudget: 'rmPropertyBudget', activeContractor: 'propertyActiveContractors', contact: 'propertyManagementContacts', insuranceDoc: 'propertyInsuranceDocuments' }
export type RowAction = { act: 'edit' | 'delete'; kind: Kind; id: string } | { act: 'share'; kind: 'photo'; id: string; show: boolean }
type Target = { recordId: string; form: string; entryId: string }

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function rowButton(act: string, id: string, label: string): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'linkbtn eatt__rowbtn'
  b.dataset.act = act
  b.dataset.row = id
  b.setAttribute('aria-label', label)
  b.appendChild(rowIcon(act === 'delete' ? 'trash' : 'pencil', label))
  return b
}

/** The list part of one classic section: its table (or "No Entries Found"), made safe to show here. */
export function ClassicList({ html, label, kind, rowIds, canEdit, canDelete, onAction }: {
  html: string
  label: string
  kind: Kind
  /** The rows the Maestro listed, joined with spaces. */
  rowIds: string
  canEdit: boolean
  canDelete: boolean
  onAction: (a: RowAction) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const action = useRef(onAction)
  action.current = onAction
  useEffect(() => {
    const el = host.current
    if (!el) return
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const list = doc.querySelector('.photoTypeList') || doc.querySelector('table') || doc.querySelector('.cBox')
    el.replaceChildren()
    if (!list) return
    list.querySelectorAll('script, link, style').forEach(n => n.remove())
    cleanInPlace(list)
    list.querySelectorAll('*').forEach(n => {
      for (const a of Array.from(n.attributes)) if (/^on/i.test(a.name)) n.removeAttribute(a.name)
    })
    // The checkbox cells print the field's own label ("Show"), and file links drop the upload's
    // -timeStamp suffix, as the classic page shows them.
    const cbLabels = checkboxLabels(kind)
    list.querySelectorAll<HTMLTableCellElement>('td').forEach(td => {
      const cb = td.querySelector('label > input[type=checkbox]')
      const text = cbLabels.get(td.className)
      if (cb && text && !(cb.parentElement?.textContent || '').trim()) cb.parentElement!.append(text)
    })
    list.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
      // Only the timestamp itself goes ("logo-timeStamp100926_011137-CP-1.webp" -> "logo-CP-1.webp").
      if (a.children.length === 0 && /-timeStamp/.test(a.textContent || '')) a.textContent = (a.textContent || '').replace(/-timeStamp[\d_]+/g, '')
      // global-documents-merge: an image document's thumbnail becomes its file name (link kept).
      else if (kind === 'document' && a.children.length === 1 && a.firstElementChild?.tagName === 'IMG' && a.closest('td.Document')) {
        let name = ''
        try {
          name = decodeURIComponent((a.getAttribute('href') || '').split('?')[0].split('/').pop() || '')
        } catch {
          name = ''
        }
        if (name) a.textContent = name.replace(/-timeStamp[\d_]+/g, '')
      }
    })
    const listed = new Set(rowIds.split(' ').filter(Boolean))
    // The classic Edit cell links to the row's own edit page (_id2 = the row). Here it holds this
    // page's buttons, for rows the Maestro listed; View Only leaves it empty, as on classic.
    list.querySelectorAll<HTMLElement>('td.Edit').forEach(cell => {
      const raw = cell.querySelector('a[href]')?.getAttribute('href') || ''
      let id = ''
      try {
        id = new URL(raw, CLASSIC_ORIGIN).searchParams.get('_id2') || ''
      } catch {
        id = ''
      }
      cell.replaceChildren()
      if (!id || !listed.has(id)) return
      // Classic's pencil opens the row's own edit page; here, that form's page in the GitSite.
      if (canEdit) cell.appendChild(rowButton('edit', id, 'Edit'))
      if (canDelete && kind !== 'actionItem' && !PROPERTY_LIST_FORM[kind]) cell.appendChild(rowButton('delete', id, 'Delete'))
    })
    // Action items keep classic's own Delete column: its trash runs the SPA delete.
    list.querySelectorAll<HTMLElement>('td.Delete').forEach(cell => {
      // Classic: href="JavaScript:delAndPersist(..., '<row id>')" (the sanitizer keeps it as data-js-href).
      const link = cell.querySelector('a')
      const raw = link?.getAttribute('data-js-href') || link?.getAttribute('href') || ''
      const id = /'([0-9A-Za-z_]+)'\)\s*$/.exec(raw)?.[1] || ''
      cell.replaceChildren()
      if (kind === 'actionItem' && canEdit && id && listed.has(id)) cell.appendChild(rowButton('delete', id, 'Delete'))
      // Property Information lists: classic's own Delete column links to the row's deleteUrl (_id2).
      if (PROPERTY_LIST_FORM[kind] && canDelete) {
        let rid = ''
        try {
          rid = new URL(raw, CLASSIC_ORIGIN).searchParams.get('_id2') || ''
        } catch {
          rid = ''
        }
        if (rid && listed.has(rid)) cell.appendChild(rowButton('delete', rid, 'Delete'))
      }
    })
    // Files and the classic photo Edit open in a new tab.
    list.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
      const raw = a.getAttribute('href') || ''
      if (raw.startsWith('/shared/')) {
        try {
          const u = new URL(raw, CLASSIC_ORIGIN)
          for (const p of ['_dest', '_destId', '_postDestId']) u.searchParams.delete(p)
          a.href = CLASSIC_ORIGIN + u.pathname + u.search
        } catch {
          a.removeAttribute('href')
        }
      }
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    })
    // Show to vendor/contractor: live on listed photos when the caller may edit them (gated like
    // Edit; saved in place, as classic); every other input is read-only.
    list.querySelectorAll<HTMLInputElement>('input').forEach(i => {
      const id = i.classList.contains('photoShareCheckbox') ? i.getAttribute('data-photo-id') || '' : ''
      i.disabled = !(canEdit && kind === 'photo' && id && listed.has(id))
    })
    const node = document.importNode(list, true)
    node.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]')
      if (!b || !b.dataset.row) return
      action.current({ act: b.dataset.act === 'delete' ? 'delete' : 'edit', kind, id: b.dataset.row })
    })
    node.addEventListener('change', e => {
      const i = e.target as HTMLInputElement
      const id = i.classList && i.classList.contains('photoShareCheckbox') ? i.getAttribute('data-photo-id') || '' : ''
      if (!id || !canEdit) return
      i.disabled = true
      action.current({ act: 'share', kind: 'photo', id, show: i.checked })
    })
    el.appendChild(node)
  }, [html, kind, rowIds, canEdit, canDelete])
  return <div ref={host} className="eatt__list" aria-label={label} />
}

async function uploadFile(params: Record<string, string>, file: File): Promise<string> {
  const body = new FormData()
  body.append('file', file, file.name)
  let res: Response
  try {
    res = await fetch('/b/faciliqMaestro?' + new URLSearchParams({ action: 'entryUpload', ...params }).toString(), { method: 'POST', credentials: 'same-origin', body })
  } catch {
    return 'could not reach the server.'
  }
  if (res.ok) return ''
  const text = await res.text().catch(() => '')
  try {
    const j = JSON.parse(text)
    return String(j.detail || j.error || text).slice(0, 300)
  } catch {
    return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) || `failed (${res.status}).`
  }
}

function FilesInput({ multiple, accept, files, onFiles }: { multiple: boolean; accept?: string; files: File[]; onFiles: (f: File[]) => void }) {
  return (
    <FormField label={multiple ? 'Files' : 'File'} required>
      {({ id, describedBy }) => (
        <>
          <input
            id={id}
            aria-describedby={describedBy}
            type="file"
            multiple={multiple}
            accept={accept}
            onChange={e => onFiles(Array.from((e.target as HTMLInputElement).files || []))}
          />
          {files.length > 1 && <span className="muted">{files.length} files</span>}
        </>
      )}
    </FormField>
  )
}

function AddDialog({ kind, recordId, form, entryId, docTypes, initialType, onClose, onDone }: {
  kind: Kind
  /** The document type to start on (+ Warranty). */
  initialType?: string | null
  recordId: string
  form: string
  entryId: string
  docTypes: string[]
  onClose: () => void
  onDone: (message: string) => void
}) {
  const fixed = FIXED_DOC_TYPES[form]?.find(f => f.type === initialType)
  const typed = !fixed && docTypes.some(t => t !== '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [docType, setDocType] = useState(initialType && docTypes.includes(initialType) ? initialType : typed ? 'Other' : '')
  const [name, setName] = useState('')
  const [show, setShow] = useState(false)
  const [contractor, setContractor] = useState('')
  const [covers, setCovers] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [photoType, setPhotoType] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const warranty = docType === 'warranty'

  const submit = async () => {
    setError('')
    if (kind === 'note') {
      if (!date) return setError('Enter the date.')
      if (!note.trim()) return setError('Enter the note.')
      setBusy(true)
      try {
        await maestroPost('entryNote', { recordId, form, entryId, date, note })
        onDone('Note added.')
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        setBusy(false)
      }
      return
    }
    if (!files.length) return setError(kind === 'photo' ? 'Choose at least one photo.' : 'Choose at least one file.')
    const base: Record<string, string> = { form, curPropertyId: recordId, entryId }
    if (kind === 'photo') {
      if (!photoType) return setError('Choose Before or After.')
      Object.assign(base, { documentType: 'photo', photoType, requirePhotoType: '1' })
    } else {
      base.documentType = 'document'
      if (fixed) base.fileType = fixed.type
      if (typed) {
        base.fileType = docType
        base.showInRfp = String(show)
        if (warranty) {
          if (!contractor.trim()) return setError('Enter the contractor.')
          if (!covers.trim()) return setError('Enter what the warranty covers.')
          if (!start || !end) return setError('Enter the start and expiration dates.')
          if (end < start) return setError('The expiration date is before the start date.')
          if (files.length > 1) return setError('A warranty takes one file.')
          Object.assign(base, { docContractor: contractor.trim(), warrantyCovers: covers.trim(), warrantyStart: start, warrantyExpiration: end, documentName: 'Warranty: ' + covers.trim() })
        } else if (!name.trim() && files.length <= 1) {
          return setError('Enter a document name.')
        }
      }
    }
    setBusy(true)
    const failed: string[] = []
    // One file per request, as the classic dropzones and type picker send them. Several Other files:
    // a typed name becomes "Name - file", a blank one the file's own name (classic picker rule).
    for (const file of files) {
      const params = { ...base }
      if (kind === 'document' && typed && !warranty) {
        const stem = file.name.replace(/\.[^.]+$/, '')
        params.documentName = files.length === 1 ? name.trim() : name.trim() ? `${name.trim()} - ${stem}` : stem
      }
      let why: string | null | undefined
      try {
        why = await uploadFile(params, kind === 'photo' ? await heicToJpeg(file) : file)
      } catch (e) {
        why = (e as Error).message
      }
      if (why) failed.push(`${file.name}: ${why}`)
    }
    setBusy(false)
    if (failed.length === files.length) {
      setError(failed.join(' '))
      return
    }
    const done = files.length - failed.length
    const noun = kind === 'photo' ? 'photo' : 'document'
    onDone(failed.length ? `${done} of ${files.length} uploaded. Not uploaded: ${failed.join(' ')}` : `${done} ${noun}${done === 1 ? '' : 's'} uploaded.`)
  }

  const title = fixed ? fixed.title : kind === 'note' ? 'Add a note' : kind === 'photo' ? 'Add photos' : 'Add a document'
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      width={520}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={() => void submit()}>{kind === 'note' ? 'Add note' : 'Upload'}</Button>
      </>}
    >
      <div className="eatt__form">
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
        {kind === 'note' && (
          <>
            <DateInput label="Date" required value={date} onChange={setDate} />
            <TextArea label="Note" required value={note} onChange={setNote} rows={5} />
          </>
        )}
        {kind === 'document' && typed && (
          <Select
            label="Type"
            value={docType}
            onChange={setDocType}
            options={docTypes.map(t => ({ value: t, label: t === 'warranty' ? 'Warranty' : t }))}
            hint="Contracts, assignments and bids are added in Contracting; lien releases on the classic page."
          />
        )}
        {kind === 'document' && typed && !warranty && (
          <TextInput label="Document name" value={name} onChange={setName} hint="With several files, leave it blank to name each one after its file." />
        )}
        {kind === 'document' && warranty && (
          <>
            <TextInput label="Contractor" required value={contractor} onChange={setContractor} />
            <TextInput label="Covers" required value={covers} onChange={setCovers} />
            <DateInput label="Start" required value={start} onChange={setStart} />
            <DateInput label="Expiration" required value={end} onChange={setEnd} />
          </>
        )}
        {kind === 'photo' && (
          <Select
            label="Photo type"
            required
            value={photoType}
            onChange={setPhotoType}
            placeholder="Choose"
            options={[{ value: 'before', label: 'Before' }, { value: 'after', label: 'After' }]}
            hint="Applies to every photo in this upload."
          />
        )}
        {kind !== 'note' && (
          <FilesInput
            multiple={!(kind === 'document' && warranty)}
            accept={kind === 'photo' ? 'image/*,.heic,.HEIC,application/pdf,.pdf' : undefined}
            files={files}
            onFiles={setFiles}
          />
        )}
        {kind === 'document' && typed && <Checkbox checked={show} onChange={setShow} label="Show to Vendor/Contractor" />}
      </div>
    </Modal>
  )
}

const dayText = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$2/$3/$1')

/** Edit a note (Date, Note) or a document's name. */
export function EditDialog({ kind, row, target, onClose, onDone }: {
  kind: 'note' | 'document'
  row: { id: string; date?: string; note?: string; name?: string }
  target: Target
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [date, setDate] = useState(row.date || '')
  const [note, setNote] = useState(row.note || '')
  const [name, setName] = useState(row.name || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const stale = useStale()

  const submit = async () => {
    setError('')
    const values: Record<string, string> = {}
    if (kind === 'note') {
      if (!date) return setError('Enter the date.')
      if (!note.trim()) return setError('Enter the note.')
      if (date !== row.date) values.date = date
      if (note !== row.note) values.note = note
    } else {
      if (!name.trim()) return setError('Enter a document name.')
      if (name.trim() !== row.name) values.documentName = name.trim()
    }
    if (!Object.keys(values).length) return onClose()
    setBusy(true)
    try {
      const loaded: Record<string, unknown> = { date: row.date ?? '', note: row.note ?? '', documentName: row.name ?? '' }
      await maestroPost('entryAttachmentEdit', { ...target, kind, rowId: row.id, values, seen: stale.seen(Object.fromEntries(Object.keys(values).map(k => [k, loaded[k]]))) })
      onDone(kind === 'note' ? 'Note saved.' : 'Document name saved.')
    } catch (e) {
      const put: Record<string, (v: string) => void> = { date: setDate, note: setNote, documentName: setName }
      const changed = stale.caught(e, (key, now) => ({
        label: key === 'date' ? 'Date' : key === 'note' ? 'Note' : 'Document name',
        mine: key === 'date' ? dayText(values[key]) : values[key],
        theirs: blankText(key === 'date' ? dayText(String(now ?? '')) : now),
        use: () => put[key]?.(String(now ?? '')),
      }))
      setError(changed || (e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={kind === 'note' ? 'Edit note' : 'Edit document name'}
      onClose={onClose}
      width={520}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={() => void submit()}>Save</Button>
      </>}
    >
      <div className="eatt__form">
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
        {stale.choices(() => setError(''))}
        {kind === 'note' ? (
          <>
            <DateInput label="Date" required value={date} onChange={setDate} />
            <TextArea label="Note" required value={note} onChange={setNote} rows={5} />
          </>
        ) : (
          <TextInput label="Document name" required value={name} onChange={setName} />
        )}
      </div>
    </Modal>
  )
}

const NOUN: Record<Kind, string> = { note: 'note', document: 'document', photo: 'photo', actionItem: 'action item', project: 'project', rmItem: 'R&M item', buildingProject: 'project', rmBudget: 'budget', activeContractor: 'contractor', contact: 'contact', insuranceDoc: 'insurance document' }

export function DeleteDialog({ kind, label, rowId, target, onClose, onDone }: {
  kind: Kind
  label: string
  rowId: string
  target: Target
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    setError('')
    setBusy(true)
    try {
      if (kind === 'actionItem') await maestroPost('actionItemDelete', { recordId: target.recordId, entryId: rowId })
      else if (PROPERTY_LIST_FORM[kind]) await maestroPost('propertyListDelete', { recordId: target.recordId, form: PROPERTY_LIST_FORM[kind], rowId })
      else await maestroPost('entryAttachmentDelete', { ...target, kind, rowId })
      onDone(`The ${NOUN[kind]} was deleted.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={`Delete this ${NOUN[kind]}?`}
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="danger" loading={busy} onClick={() => void submit()}>Delete</Button>
      </>}
    >
      <div className="eatt__form">
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
        {label && <p className="eatt__quote">{label}</p>}
        <p>{kind === 'contact' ? 'This cannot be undone.' : "It goes to the platform's trash, as a delete on the classic page does."}</p>
      </div>
    </Modal>
  )
}

/** The form row (merge report) each list draws in on the classic page. */
const SLOT_OF: Record<Kind, string> = { note: 'notes', document: 'documents', photo: 'photos', actionItem: 'actionItems', project: 'capexProjects', rmItem: 'rmProjects', buildingProject: 'buildingProjects', rmBudget: 'rmBudgets', activeContractor: 'activeContractors', contact: 'mgmtContacts', insuranceDoc: 'insuranceDocs' }

/** property-insurance-documents-editor: + Document at the right, then Document / Name / Date rows with Edit and Delete. */
function InsuranceDocs({ list, onAdd, onEdit, onDelete }: {
  list: { rows: InsuranceDoc[]; canEdit: boolean }
  onAdd: () => void
  onEdit: (row: InsuranceDoc) => void
  onDelete: (row: InsuranceDoc) => void
}) {
  return (
    <div className="insuranceDocs">
      <div className="insuranceDocsBar">
        {list.canEdit && (
          <button type="button" className="btn btn-default" onClick={onAdd}>
            <span className="insuranceDocsPlus">+</span> Document
          </button>
        )}
      </div>
      {list.rows.length ? (
        <table className="table table-striped table-condensed notesTable">
          <thead><tr><th>Document</th><th>Name</th><th>Date</th><th></th><th></th></tr></thead>
          <tbody>
            {list.rows.map(r => (
              <tr key={r.id}>
                <td>{r.url ? <a href={CLASSIC_ORIGIN + r.url} target="_blank" rel="noopener">{r.file || 'file'}</a> : <span className="inactive">[<i>no data</i>]</span>}</td>
                <td>{r.name}</td>
                <td>{r.date || <span className="inactive">[<i>no data</i>]</span>}</td>
                <td className="linkCol">{list.canEdit && <button type="button" className="linkbtn eatt__rowbtn" title="Edit" aria-label="Edit" onClick={() => onEdit(r)}><img src={CLASSIC_ORIGIN + '/images/icons/relate-icons/pencil.svg'} className="svg" alt="" /></button>}</td>
                <td className="linkCol">{list.canEdit && <button type="button" className="linkbtn eatt__rowbtn" title="Delete" aria-label="Delete" onClick={() => onDelete(r)}><img src={CLASSIC_ORIGIN + '/images/icons/relate-icons/trash.svg'} className="svg" alt="" /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="cBox hint">No documents uploaded</div>}
    </div>
  )
}

/** + Document: the classic new entry's fields (Document, Name, Date), stored in one request (insuranceDocAdd). */
function InsuranceDocDialog({ recordId, onClose, onDone }: { recordId: string; onClose: () => void; onDone: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    if (!file) {
      setError('Choose a file.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const body = new FormData()
      body.append('file', file, file.name)
      const qs = new URLSearchParams({ action: 'insuranceDocAdd', recordId, documentName: name.trim(), date })
      const res = await fetch('/b/faciliqMaestro?' + qs.toString(), { method: 'POST', credentials: 'same-origin', body })
      const text = await res.text()
      let detail = ''
      try {
        const j = JSON.parse(text)
        if (j.ok === false) detail = String(j.detail || j.error || 'The upload failed.')
      } catch {
        if (!res.ok) detail = 'The upload failed.'
      }
      if (detail) setError(detail)
      else onDone('The document was added.')
    } catch {
      setError('Could not reach the server.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title="Add an insurance document"
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={() => void submit()}>Save</Button>
      </>}
    >
      <div className="eatt__form">
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
        <FormField label="Document" required>
          {ids => <input id={ids.id} type="file" onChange={e => setFile(e.target.files?.[0] ?? null)} />}
        </FormField>
        <TextInput label="Name" value={name} onChange={setName} />
        <DateInput label="Date" value={date} onChange={setDate} />
      </div>
    </Modal>
  )
}

/** property-management-contacts: Role / Name rows with Edit and Delete, + Add contact (a Name / Role dialog). */
function ManagementContacts({ list, onEdit, onDelete }: {
  list: { rows: Contact[]; canEdit: boolean }
  onEdit: (row: Contact | null) => void
  onDelete: (row: Contact) => void
}) {
  return (
    <div className="notesHeader" id="mgmtContacts">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong>Management Contacts</strong>
        {list.canEdit && (
          <button type="button" className="btn btn-default addNotesButton" onClick={() => onEdit(null)}>
            <span className="boldPlus">+</span> Add contact
          </button>
        )}
      </div>
      {list.rows.length ? (
        <table className="table table-striped table-condensed notesTable">
          <thead><tr><th>Role</th><th>Name</th><th></th><th></th></tr></thead>
          <tbody>
            {list.rows.map(r => (
              <tr key={r.id}>
                <td>{r.role}</td>
                <td>{r.name}</td>
                <td className="linkCol">{list.canEdit && <button type="button" className="linkbtn eatt__rowbtn" title="Edit" aria-label="Edit" onClick={() => onEdit(r)}><img src={CLASSIC_ORIGIN + '/images/icons/relate-icons/pencil.svg'} className="svg" alt="" /></button>}</td>
                <td className="linkCol">{list.canEdit && <button type="button" className="linkbtn eatt__rowbtn" title="Delete" aria-label="Delete" onClick={() => onDelete(r)}><img src={CLASSIC_ORIGIN + '/images/icons/relate-icons/trash.svg'} className="svg" alt="" /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="cBox hint">No contacts added</div>}
    </div>
  )
}

function ContactDialog({ recordId, row, onClose, onDone }: { recordId: string; row: Contact | null; onClose: () => void; onDone: (message: string) => void }) {
  const [name, setName] = useState(row?.name ?? '')
  const [role, setRole] = useState(row?.role ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const stale = useStale()
  const submit = async () => {
    if (!name.trim() || !role.trim()) {
      setError('Name and role are required')
      return
    }
    setError('')
    setBusy(true)
    try {
      await maestroPost('managementContactSave', { recordId, rowId: row?.id ?? '', name: name.trim(), role: role.trim(), ...(row ? { seen: stale.seen({ name: row.name, role: row.role }) } : {}) })
      onDone(row ? 'The contact was saved.' : 'The contact was added.')
    } catch (e) {
      const changed = stale.caught(e, (key, now) => ({
        label: key === 'name' ? 'Name' : 'Role',
        mine: key === 'name' ? name.trim() : role.trim(),
        theirs: blankText(now),
        use: () => (key === 'name' ? setName : setRole)(String(now ?? '')),
      }))
      setError(changed || (e instanceof Error ? e.message : 'Could not save. Try again.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={row ? 'Edit contact' : 'Add contact'}
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={() => void submit()}>Save</Button>
      </>}
    >
      <div className="eatt__form">
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
        <TextInput label="Name" required value={name} onChange={setName} />
        <TextInput label="Role" required value={role} onChange={setRole} />
      </div>
    </Modal>
  )
}

export default function EntryAttachments({ recordId, form, entryId, readOnly = false }: { recordId: string; form: string; entryId: string; readOnly?: boolean }) {
  const [data, setData] = useState<Attachments | null>(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState<Kind | null>(null)
  const [addType, setAddType] = useState<string | null>(null)
  const navigate = useNavigate()
  const [editing, setEditing] = useState<{ kind: 'note' | 'document'; row: { id: string; date?: string; note?: string; name?: string } } | null>(null)
  const [deleting, setDeleting] = useState<{ kind: Kind; id: string; label: string } | null>(null)
  const [notice, setNotice] = useState('')
  const [contact, setContact] = useState<{ row: Contact | null } | null>(null)
  const [addingInsurance, setAddingInsurance] = useState(false)
  const [rowError, setRowError] = useState('')
  const target: Target = { recordId, form, entryId }

  const load = useCallback(() => {
    maestroGet<Attachments>('entryAttachments', { recordId, form, entryId })
      .then(d => { setData(d); setError('') })
      .catch((e: unknown) => setError(e instanceof ApiError || e instanceof Error ? e.message : String(e)))
  }, [recordId, form, entryId])
  useEffect(load, [load])

  const onAction = useCallback((a: RowAction) => {
    setNotice('')
    setRowError('')
    if (!data) return
    if (a.act === 'share') {
      maestroPost('entryPhotoShare', { recordId, form, entryId, photoId: a.id, show: a.show })
        .then(() => setNotice(a.show ? 'The photo now shows to the vendor/contractor.' : 'The photo no longer shows to the vendor/contractor.'))
        .catch((e: unknown) => setRowError(e instanceof Error ? e.message : String(e)))
        .finally(load)
      return
    }
    if (a.act === 'edit') {
      const opens = LIST_ENTRY_FORM[a.kind]
      if (opens) {
        navigate(`/properties/${recordId}/${opens}/${a.id}`)
        return
      }
      if (a.kind === 'note') {
        const row = data.rows.notes.find(r => r.id === a.id)
        if (row) setEditing({ kind: 'note', row })
      } else if (a.kind === 'document') {
        const row = data.rows.documents.find(r => r.id === a.id)
        if (row) setEditing({ kind: 'document', row })
      }
      return
    }
    const label = a.kind === 'note' ? data.rows.notes.find(r => r.id === a.id)?.note || '' : a.kind === 'document' ? data.rows.documents.find(r => r.id === a.id)?.name || '' : ''
    setDeleting({ kind: a.kind, id: a.id, label: label.length > 200 ? label.slice(0, 200) + '…' : label })
  }, [data, recordId, form, entryId, load, navigate])

  if (error && !data) return <ErrorState title="Notes, documents and photos did not load" message={error} onRetry={load} />
  if (!data) return <div className="dt__state"><Spinner /></div>

  const pl = data.projectLists
  const projectSections: Array<{ kind: Kind; title: string; list: ProjectList | null; add: string; form: string }> = pl ? [
    { kind: 'project' as Kind, title: 'Capex Projects', list: pl.capex ?? null, add: 'Capex Project', form: 'projects' },
    { kind: 'rmItem' as Kind, title: 'R&M Projects', list: pl.rm ?? null, add: 'R&M Project', form: 'maintenanceReq' },
    // building-projects: one table over the building's assets, no + button.
    { kind: 'buildingProject' as Kind, title: 'Projects', list: pl.building ?? null, add: '', form: 'projects' },
    // Property Information (rm-property-level-budget, property-active-contractors): + opens a new row.
    { kind: 'rmBudget' as Kind, title: 'R&M Yearly Budgets', list: pl.rmBudget ?? null, add: 'Budget', form: 'rmPropertyBudget' },
    { kind: 'activeContractor' as Kind, title: 'Active contractors', list: pl.activeContractor ?? null, add: 'Contractor', form: 'propertyActiveContractors' },
  ] : []
  const sections: Array<{ kind: Kind; title: string; html: string | null; add: string; ids: string }> = [
    { kind: 'actionItem', title: 'Attached Action Items', html: data.actionItems ?? null, add: '+ Action Item', ids: (data.rows.actionItems ?? []).map(r => r.id).join(' ') },
    // Site visits (site-visits-notes-merge): "Attached Notes" with Add Note.
    { kind: 'note', title: form === 'siteVisits' ? 'Attached Notes' : 'Internal Notes', html: data.notes, add: form === 'siteVisits' ? 'Add Note' : '+ Note', ids: data.rows.notes.map(r => r.id).join(' ') },
    { kind: 'document', title: FIXED_DOC_TYPES[form] ? 'Attached Invoices / Lien Release Documents' : 'Attached Documents', html: data.documents, add: '+ Document', ids: data.rows.documents.map(r => r.id).join(' ') },
    { kind: 'photo', title: 'Attached Photos', html: data.photos, add: '+ Photo', ids: data.rows.photos.map(r => r.id).join(' ') },
  ]
  // global-documents-merge: on an external agreement (a page with an Entry Id field, this list its
  // first section) classic adds "View Project Documents" beside + Document; it scrolls to the list.
  const viewProjectDocs = (
    <button type="button" className="btn btn-default" style={{ float: 'right' }} onClick={e => e.currentTarget.parentElement?.scrollIntoView()}>View Project Documents</button>
  )
  const done = (msg: string) => {
    setAdding(null)
    setEditing(null)
    setDeleting(null)
    setNotice(msg)
    load()
  }
  return (
    <div className="eatt">
      {notice && <div className="banner banner--good" role="status">{notice}</div>}
      {rowError && <div className="banner banner--alert" role="alert">{rowError}</div>}
      {data.errors.length > 0 && <div className="banner banner--alert" role="alert">Could not show: {data.errors.map(e => e.split(':')[0]).join(', ')}.</div>}
      {sections.filter(s => s.html !== null).map(s => {
        const ai = s.kind === 'actionItem'
        const list = <ClassicList html={s.html || ''} label={s.title} kind={s.kind} rowIds={s.ids} canEdit={ai ? !!data.canEditActionItems : data.canEdit} canDelete={ai ? false : data.canDelete} onAction={onAction} />
        // Classic: + Note / + Photo / + Document, and + Warranty beside + Document where warranties file. A label that starts with "Add" (site visit notes: "Add Note") has no plus, as classic.
        const plus = (label: string, kind: Kind, type?: string) => (
          <button type="button" className="btn btn-default" onClick={() => {
            setNotice('')
            // + Action Item opens the action item editor, linked to this entry (classic createAndNav).
            if (kind === 'actionItem') { navigate(`/properties/${recordId}/actionItemsForm/new?link=${encodeURIComponent(entryId)}`); return }
            setAddType(type ?? null)
            setAdding(kind)
          }}>{/^Add /.test(label) ? label : <><span className="boldPlus">+</span> {label}</>}</button>
        )
        // A cancelled incident report: classic hides the adds (btn-default) but keeps the rows' Edit links.
        const canAddHere = !readOnly && (ai ? !!data.canEditActionItems : data.canAdd)
        const fixedTypes = s.kind === 'document' ? FIXED_DOC_TYPES[form] : undefined
        const add = !canAddHere ? undefined
          : fixedTypes ? <>{fixedTypes.map(f => <span key={f.type}>{plus(f.label, 'document', f.type)}</span>)}</>
          : <>{plus(s.add.replace(/^\+ /, ''), s.kind)}{s.kind === 'document' && data.docTypes.includes('warranty') && plus('Warranty', 'document', 'warranty')}{s.kind === 'document' && form === 'externalAgreements' && viewProjectDocs}</>
        return (
          <InSlot key={s.kind} name={SLOT_OF[s.kind]} fallback={
            <Card
              title={s.title}
              actions={canAddHere ? <Button size="sm" variant="secondary" onClick={() => {
                setNotice('')
                if (ai) navigate(`/properties/${recordId}/actionItemsForm/new?link=${encodeURIComponent(entryId)}`)
                else setAdding(s.kind)
              }}>{s.add}</Button> : undefined}
            >
              {list}
            </Card>
          }>
            <ClassicSection title={s.title} actions={add}>{list}</ClassicSection>
          </InSlot>
        )
      })}
      {pl?.siteEvaluations && (
        <InSlot name="siteEvaluations" fallback={null}>
          <AssetSiteEvaluations html={pl.siteEvaluations.html} />
        </InSlot>
      )}
      {/* A Property Information list whose classic report throws prints nothing there either. */}
      {projectSections.filter(s => s.list && !(PROPERTY_LIST_FORM[s.kind] && !s.list.html)).map(s => {
        const l = s.list!
        // Classic (global-projects-merge / global-rmitems-merge): + opens a new entry on this asset;
        // asset-header empties Edit / Delete and hides + for View Only.
        const own = !!PROPERTY_LIST_FORM[s.kind]
        const list = <ClassicList html={l.html} label={s.title} kind={s.kind} rowIds={l.rows.map(r => r.id).join(' ')} canEdit={l.canEdit} canDelete={own && l.canEdit} onAction={onAction} />
        const add = l.canEdit && s.add ? (
          <button type="button" className="btn btn-default" onClick={() => navigate(own ? `/properties/${recordId}/${s.form}/new` : `/properties/${recordId}/${s.form}/new?asset=${encodeURIComponent(entryId)}`)}>
            <span className="boldPlus">+</span> {s.add}
          </button>
        ) : undefined
        return (
          <InSlot key={s.kind} name={SLOT_OF[s.kind]} fallback={<Card title={s.title} actions={add}>{list}</Card>}>
            <ClassicSection title={s.title} actions={add}>{list}</ClassicSection>
          </InSlot>
        )
      })}
      {pl?.contacts && (
        <InSlot name="mgmtContacts" fallback={<Card title="Management Contacts"><ManagementContacts list={pl.contacts} onEdit={r => setContact({ row: r })} onDelete={r => setDeleting({ kind: 'contact', id: r.id, label: r.role + ' ' + r.name })} /></Card>}>
          <ManagementContacts list={pl.contacts} onEdit={r => setContact({ row: r })} onDelete={r => setDeleting({ kind: 'contact', id: r.id, label: r.role + ' ' + r.name })} />
        </InSlot>
      )}
      {pl?.insurance && (
        <InSlot name="insuranceDocs" fallback={<Card title="Insurance Documents"><InsuranceDocs list={pl.insurance} onAdd={() => setAddingInsurance(true)} onEdit={r => navigate(`/properties/${recordId}/propertyInsuranceDocuments/${r.id}`)} onDelete={r => setDeleting({ kind: 'insuranceDoc', id: r.id, label: r.name || r.file })} /></Card>}>
          <InsuranceDocs list={pl.insurance} onAdd={() => setAddingInsurance(true)} onEdit={r => navigate(`/properties/${recordId}/propertyInsuranceDocuments/${r.id}`)} onDelete={r => setDeleting({ kind: 'insuranceDoc', id: r.id, label: r.name || r.file })} />
        </InSlot>
      )}
      {addingInsurance && <InsuranceDocDialog recordId={recordId} onClose={() => setAddingInsurance(false)} onDone={msg => { setAddingInsurance(false); done(msg) }} />}
      {contact && <ContactDialog recordId={recordId} row={contact.row} onClose={() => setContact(null)} onDone={msg => { setContact(null); done(msg) }} />}
      {data.external && (
        <InSlot name="externalNotes" fallback={<ExternalNotes recordId={recordId} form={form} entryId={entryId} />}>
          <ExternalNotes recordId={recordId} form={form} entryId={entryId} inForm />
        </InSlot>
      )}
      {adding && (
        <AddDialog
          kind={adding}
          recordId={recordId}
          form={form}
          entryId={entryId}
          docTypes={data.docTypes}
          initialType={addType}
          onClose={() => setAdding(null)}
          onDone={done}
        />
      )}
      {editing && <EditDialog kind={editing.kind} row={editing.row} target={target} onClose={() => setEditing(null)} onDone={done} />}
      {deleting && <DeleteDialog kind={deleting.kind} label={deleting.label} rowId={deleting.id} target={target} onClose={() => setDeleting(null)} onDone={done} />}
    </div>
  )
}
