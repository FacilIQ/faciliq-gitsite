import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { cleanInPlace } from '../../lib/safeHtml'
import { Button, Card, Checkbox, DateInput, ErrorState, FormField, Modal, Select, Spinner, TextArea, TextInput } from '../../ui'

/*
 * Notes, documents and photos on a CapEx project, R&M item, incident or asset: the classic edit
 * page's Global Notes / Global Documents / Global Photos sections. The Maestro (entryAttachments)
 * runs each classic report's own list code and returns its HTML; only the table is shown here.
 * Adds go through the Maestro: a note (entryNote) and files (entryUpload, which runs the classic
 * upload endpoint's code, so naming, types and limits stay classic). Edit opens the classic page;
 * deleting stays there too (it needs the deletion endorsement).
 */

export const ATTACHMENT_FORMS = ['projects', 'maintenanceReq', 'incidentReport', 'assets']

interface Attachments {
  notes: string
  documents: string
  photos: string | null
  canAdd: boolean
  /** Document types the + Document dialog offers ('' = untyped, as the classic dropzone). */
  docTypes: string[]
  errors: string[]
}

type Kind = 'note' | 'document' | 'photo'

function today(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** The list part of one classic section: its table (or "No Entries Found"), made safe to show here. */
function ClassicList({ html, label }: { html: string; label: string }) {
  const host = useRef<HTMLDivElement>(null)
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
    // Edit opens the entry on the classic site; files open in a new tab.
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
    // The classic pencil icon is a Relate image: a text link here.
    list.querySelectorAll<HTMLElement>('span[title="Edit"]').forEach(s => {
      s.textContent = 'Edit'
      s.title = 'Opens on the classic site'
    })
    // Show to vendor is saved in place on the classic page only.
    list.querySelectorAll<HTMLInputElement>('input').forEach(i => { i.disabled = true })
    el.appendChild(document.importNode(list, true))
  }, [html])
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

function AddDialog({ kind, recordId, form, entryId, docTypes, onClose, onDone }: {
  kind: Kind
  recordId: string
  form: string
  entryId: string
  docTypes: string[]
  onClose: () => void
  onDone: (message: string) => void
}) {
  const typed = docTypes.some(t => t !== '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [docType, setDocType] = useState(typed ? 'Other' : '')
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
      const why = await uploadFile(params, file)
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

  const title = kind === 'note' ? 'Add a note' : kind === 'photo' ? 'Add photos' : 'Add a document'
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
            hint="Lien releases, contracts, assignments and bids are added from their own section."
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

export default function EntryAttachments({ recordId, form, entryId }: { recordId: string; form: string; entryId: string }) {
  const [data, setData] = useState<Attachments | null>(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState<Kind | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(() => {
    maestroGet<Attachments>('entryAttachments', { recordId, form, entryId })
      .then(d => { setData(d); setError('') })
      .catch((e: unknown) => setError(e instanceof ApiError || e instanceof Error ? e.message : String(e)))
  }, [recordId, form, entryId])
  useEffect(load, [load])

  if (error && !data) return <ErrorState title="Notes, documents and photos did not load" message={error} onRetry={load} />
  if (!data) return <div className="dt__state"><Spinner /></div>

  const sections: Array<{ kind: Kind; title: string; html: string | null; add: string }> = [
    { kind: 'note', title: 'Internal Notes', html: data.notes, add: '+ Note' },
    { kind: 'document', title: 'Attached Documents', html: data.documents, add: '+ Document' },
    { kind: 'photo', title: 'Attached Photos', html: data.photos, add: '+ Photo' },
  ]
  return (
    <div className="eatt">
      {notice && <div className="banner banner--good" role="status">{notice}</div>}
      {data.errors.length > 0 && <div className="banner banner--alert" role="alert">Could not show: {data.errors.map(e => e.split(':')[0]).join(', ')}.</div>}
      {sections.filter(s => s.html !== null).map(s => (
        <Card
          key={s.kind}
          title={s.title}
          actions={data.canAdd ? <Button size="sm" variant="secondary" onClick={() => { setNotice(''); setAdding(s.kind) }}>{s.add}</Button> : undefined}
        >
          <ClassicList html={s.html || ''} label={s.title} />
        </Card>
      ))}
      {adding && (
        <AddDialog
          kind={adding}
          recordId={recordId}
          form={form}
          entryId={entryId}
          docTypes={data.docTypes}
          onClose={() => setAdding(null)}
          onDone={msg => {
            setAdding(null)
            setNotice(msg)
            load()
          }}
        />
      )}
    </div>
  )
}
