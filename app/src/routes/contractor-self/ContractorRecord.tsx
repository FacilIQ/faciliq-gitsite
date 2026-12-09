import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { ApiError } from '../../lib/useMaestro'
import { safeHref } from '../../lib/safeHref'
import { rememberCompany } from '../../lib/contractorCompany'
import { displayText, fieldKind, isEditableKind, type Entry, type Field } from '../../lib/fields'
import { classicRecordUrl } from '../../ported/contractor-projects/lib/links'
import { FieldInput, badKeys, initialValues, outgoing, same } from '../properties/EntryEditor'
import InfoEditor, { type EditForm } from '../contractors/InfoEditor'
import DocumentsTab from '../contractors/DocumentsTab'
import NewContactModal from '../contractors/NewContactModal'
import { ContractorHeader } from '../../components/RecordHeader'
import { Button, Card, DataTable, EmptyState, ErrorState, Modal, PageHeader, Spinner, type Column } from '../../ui'
import {
  createSelfContact, getSelfContact, getSelfContacts, getSelfDocs, getSelfInfo, getSelfNewContact, getTraining, saveSelfContact, saveSelfInfo, uploadSelfFiles,
  type SelfContactRow, type SelfContacts, type Training, type TrainingFile, type TrainingFolder,
} from './selfApi'

/*
 * A contractor contact's own company: the classic record tabs Vendor/Contractor Info, Contacts,
 * Projects and Training. Info is the classic edit form (the fields a contractor may type, the
 * tenant's Required) with Attached Documents and the vendor packet under it. Contacts lists the
 * company's contacts; + Contact adds one here (the classic post-save sends the invite); rows with a login are edited here, the rest open on
 * classic (saving them can send the FacilIQ invite). Training is the Shared Links page the
 * contractor tile opens, read-only. The Maestro checks every call.
 */

export type RecordTab = 'info' | 'contacts' | 'projects' | 'training'

const TABS: Array<{ id: RecordTab; label: string }> = [
  { id: 'info', label: 'Vendor/Contractor Info' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'projects', label: 'Projects' },
  { id: 'training', label: 'Training' },
]

export function recordTabPath(contractorId: string, tab: RecordTab): string {
  return `/contractor/${encodeURIComponent(contractorId)}/${tab}`
}

/** The record's tab bar (links, so each tab has its own URL as on classic). */
export function ContractorRecordNav({ contractorId }: { contractorId: string }) {
  return (
    <nav className="tabs crecord__nav" aria-label="Company sections">
      <div className="tabs__list">
        {TABS.map(t => (
          <NavLink key={t.id} to={recordTabPath(contractorId, t.id)} className={({ isActive }) => `tabs__tab${isActive ? ' is-active' : ''}`}>
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Not activated / not a contact of this company / other errors, in one place. */
function Refusal({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const e = error instanceof ApiError ? error : null
  if (e?.code === 'NOT_ACTIVATED') {
    return <EmptyState icon="shield" title="Your account is not activated yet" message="Your company's pages show here once FacilIQ activates your account." />
  }
  if (e?.status === 404 || e?.code === 'NOT_FOUND' || e?.code === 'FORBIDDEN') {
    return <EmptyState icon="shield" title="Not available" message="This company is not available for your account." />
  }
  return <ErrorState title="This page did not load" message={error instanceof Error ? error.message : String(error)} onRetry={onRetry} />
}

function Shell({ contractorId, title, actions, children }: { contractorId: string; title: string; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => { rememberCompany(contractorId) }, [contractorId])
  return (
    <>
      <PageHeader title={title} actions={actions} />
      <ContractorHeader contractorId={contractorId} />
      <ContractorRecordNav contractorId={contractorId} />
      {children}
    </>
  )
}

// ------------------------------------------------------------------ Vendor/Contractor Info

export function SelfInfoPage({ contractorId }: { contractorId: string }) {
  const [docsKey, setDocsKey] = useState(0)
  const [name, setName] = useState('')
  const [classicUrl, setClassicUrl] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const api = useMemo(() => ({
    load: async () => {
      try {
        const f = await getSelfInfo(contractorId)
        setName(f.name)
        setClassicUrl(classicRecordUrl(f.classicUrl))
        setError(null)
        return f
      } catch (e) {
        setError(e)
        throw e
      }
    },
    // The save runs Vendor/Contractor Info Post-save, which can submit the packet: re-read the packet.
    save: async (values: Record<string, unknown>) => {
      const r = await saveSelfInfo(contractorId, values)
      setDocsKey(n => n + 1)
      return r
    },
  }), [contractorId])
  const docsApi = useMemo(() => ({
    getDocs: () => getSelfDocs(contractorId),
    upload: (entryId: string, fileType: string, files: File[]) => uploadSelfFiles(contractorId, entryId, fileType, files),
  }), [contractorId])

  const refused = error instanceof ApiError && (error.code === 'NOT_ACTIVATED' || error.status === 404 || error.status === 403)
  return (
    <Shell
      contractorId={contractorId}
      title={name || 'Vendor/Contractor Info'}
      actions={classicUrl ? <a className="btn btn--secondary" href={classicUrl} target="_blank" rel="noopener noreferrer">Open in classic</a> : undefined}
    >
      {refused ? (
        <Card><Refusal error={error} onRetry={() => setAttempt(n => n + 1)} /></Card>
      ) : (
        <>
          <Card title="Company information">
            <InfoEditor key={attempt} contractorId={contractorId} classicUrl={classicUrl} api={api} />
          </Card>
          <DocumentsTab key={docsKey} contractorId={contractorId} api={docsApi} vendor />
        </>
      )}
    </Shell>
  )
}

// ------------------------------------------------------------------ Contacts

/** The classic Contacts tab columns. */
const CONTACT_COLUMNS = ['firstName', 'lastName', 'mobilePhone', 'email', 'user', 'location']

export function SelfContactsPage({ contractorId }: { contractorId: string }) {
  const [data, setData] = useState<SelfContacts | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<SelfContactRow | null>(null)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let live = true
    getSelfContacts(contractorId)
      .then(d => { if (live) { setData(d); setError(null) } })
      .catch(e => { if (live) setError(e) })
    return () => { live = false }
  }, [contractorId, attempt])

  const columns = useMemo<Column<SelfContactRow>[]>(() => {
    const rows = data?.rows ?? []
    const cols: Column<SelfContactRow>[] = CONTACT_COLUMNS.map(k => {
      const sample: Field | undefined = rows.find(r => r.fields[k])?.fields[k]
      return {
        key: k,
        header: sample?.label || k,
        sortable: true,
        value: (row: SelfContactRow) => displayText(row.fields[k]),
        render: (row: SelfContactRow) => (row.fields[k] ? <FieldValue field={row.fields[k]} /> : null),
      }
    })
    cols.push({
      key: 'edit',
      header: 'Edit',
      value: () => '',
      render: (row: SelfContactRow) => row.editable
        ? <Button size="sm" variant="secondary" onClick={() => { setNotice(''); setEditing(row) }}>Edit</Button>
        : row.classicUrl
          ? <a href={classicRecordUrl(row.classicUrl)} target="_blank" rel="noopener noreferrer" title="This contact has no login yet; saving it can send the FacilIQ invite.">Edit on classic</a>
          : null,
    })
    return cols
  }, [data])

  return (
    <Shell contractorId={contractorId} title="Contacts">
      <Card flush>
        {error ? (
          <div className="tabpad"><Refusal error={error} onRetry={() => setAttempt(n => n + 1)} /></div>
        ) : !data ? (
          <div className="dt__state"><Spinner /></div>
        ) : (
          <>
            <div className="tabtools">
              <Button size="sm" variant="secondary" onClick={() => { setNotice(''); setAdding(true) }}>+ Contact</Button>
              <span className="muted">Contacts without a login are edited on the classic page.</span>
            </div>
            {notice && <div className="banner banner--good" role="status">{notice}</div>}
            <DataTable
              caption="Contacts"
              columns={columns}
              rows={data.rows}
              rowKey={r => r.id}
              filterable
              filterPlaceholder="Filter contacts…"
              emptyTitle="No contacts yet"
              emptyMessage="Your company has no contacts."
              maxHeight="60vh"
            />
          </>
        )}
      </Card>
      {adding && (
        <NewContactModal
          load={() => getSelfNewContact(contractorId)}
          create={values => createSelfContact(contractorId, values)}
          onClose={saved => {
            setAdding(false)
            if (saved) {
              setNotice('Contact added.')
              setAttempt(n => n + 1)
            }
          }}
        />
      )}
      {editing && (
        <ContactEditor
          contractorId={contractorId}
          row={editing}
          onClose={saved => {
            setEditing(null)
            if (saved) {
              setNotice('Contact saved.')
              setAttempt(n => n + 1)
            }
          }}
        />
      )}
    </Shell>
  )
}

const isBlank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '')

function ContactEditor({ contractorId, row, onClose }: { contractorId: string; row: SelfContactRow; onClose: (saved: boolean) => void }) {
  const [form, setForm] = useState<EditForm | null>(null)
  const [loadError, setLoadError] = useState('')
  const [base, setBase] = useState<Record<string, unknown>>({})
  const [draft, setDraft] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    getSelfContact(contractorId, row.id)
      .then(f => {
        if (!live) return
        const v = initialValues(f.entry, false)
        setForm(f)
        setBase(v)
        setDraft(v)
      })
      .catch(e => { if (live) setLoadError(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [contractorId, row.id])

  const entry: Entry | null = form?.entry ?? null
  const fields = entry ? form!.editKeys.map(k => entry.fields[k]).filter((f): f is Field => !!f) : []
  const editable = (f: Field) => f.writable && isEditableKind(fieldKind(f.type), f)
  const changed = fields.filter(f => !same(draft[f.key], base[f.key]))

  async function save(e?: FormEvent) {
    e?.preventDefault()
    if (!entry || !changed.length) return onClose(false)
    const missing = fields.filter(f => f.required && editable(f) && isBlank(draft[f.key]))
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map(f => [f.key, 'Required.'])))
      return setBanner(`Not saved. Fill in: ${missing.map(f => f.label).join(', ')}.`)
    }
    const values: Record<string, unknown> = {}
    for (const f of changed) values[f.key] = outgoing(fieldKind(f.type), draft[f.key])
    setSaving(true)
    setBanner('')
    try {
      await saveSelfContact(contractorId, row.id, values)
      onClose(true)
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : 'Save failed.')
      const keys = badKeys(apiErr.message, entry)
      if (keys.length) setErrors(Object.fromEntries(keys.map(k => [k, apiErr.code === 'REQUIRED' ? 'Required.' : 'This field could not be saved.'])))
      setBanner(apiErr.code === 'REQUIRED' ? `Not saved. Fill in: ${keys.map(k => entry.fields[k]?.label || k).join(', ')}.` : apiErr.message)
    } finally {
      setSaving(false)
    }
  }

  const name = [displayText(row.fields.firstName), displayText(row.fields.lastName)].filter(Boolean).join(' ')
  return (
    <Modal
      open
      title={`Edit ${name || 'contact'}`}
      onClose={() => onClose(false)}
      footer={(
        <>
          <Button variant="secondary" onClick={() => onClose(false)}>Cancel</Button>
          <Button loading={saving} disabled={!changed.length} onClick={() => save()}>Save</Button>
        </>
      )}
    >
      {loadError ? (
        <p role="alert">{loadError}</p>
      ) : !form ? (
        <div className="dt__state"><Spinner /></div>
      ) : (
        <form onSubmit={save} noValidate>
          {banner && <div className="banner banner--alert" role="alert">{banner}</div>}
          <div className="formgrid">
            {fields.map(f => (
              <FieldInput
                key={f.key}
                field={f}
                value={draft[f.key]}
                error={errors[f.key]}
                editable={editable(f)}
                required={!!f.required}
                onChange={v => {
                  setDraft(d => ({ ...d, [f.key]: v }))
                  if (errors[f.key]) setErrors(es => { const n = { ...es }; delete n[f.key]; return n })
                }}
              />
            ))}
          </div>
          <p className="muted">Email and the login link are changed on the classic page.</p>
        </form>
      )}
    </Modal>
  )
}

// ------------------------------------------------------------------ Training

/** Folders under `parent`; a folder whose parent is missing counts as a top-level folder. */
function folderChildren(folders: TrainingFolder[], parent: string | null): TrainingFolder[] {
  const ids = new Set(folders.map(f => f.id))
  return folders
    .filter(f => {
      const p = f.parentId && ids.has(f.parentId) ? f.parentId : null
      return p === parent
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
}

function FileLink({ file }: { file: TrainingFile }) {
  const href = safeHref(file.url)
  if (!href) return <span>{file.name}</span>
  return <a href={href} target="_blank" rel="noopener noreferrer">{file.name}</a>
}

function FolderBlock({ folder, all, files, depth }: { folder: TrainingFolder; all: TrainingFolder[]; files: Record<string, TrainingFile[]>; depth: number }) {
  const own = files[folder.id] ?? []
  const kids = folderChildren(all, folder.id)
  return (
    <details className="ctrain__folder" open={depth === 0}>
      <summary className="ctrain__name">{folder.name || 'Untitled folder'} <span className="muted">({own.length})</span></summary>
      <div className="ctrain__body">
        {own.length > 0 && (
          <ul className="ctrain__files">
            {own.map(f => (
              <li key={f.fileId}>
                <FileLink file={f} />
                <span className="muted"> · {f.type === 'webLink' ? 'Link' : f.type === 'document' ? 'Document' : f.type}{f.date ? ` · ${f.date}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {kids.map(k => <FolderBlock key={k.id} folder={k} all={all} files={files} depth={depth + 1} />)}
        {!own.length && !kids.length && <p className="muted">Nothing here yet.</p>}
      </div>
    </details>
  )
}

/** The training page's folders and files (shared by the contractor's own Training and the staff contractor Training tab). */
export function TrainingTree({ data }: { data: Training }) {
  const roots = folderChildren(data.folders, null)
  if (!data.setUp) return <EmptyState title="No training yet" message="No contractor training page is set up yet." />
  if (roots.length === 0) return <EmptyState title="No training yet" message="The training page has no folders yet." />
  return <div className="ctrain">{roots.map(f => <FolderBlock key={f.id} folder={f} all={data.folders} files={data.filesByFolderId} depth={0} />)}</div>
}

export function SelfTrainingPage({ contractorId }: { contractorId: string }) {
  const [data, setData] = useState<Training | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    getTraining(contractorId)
      .then(d => { if (live) { setData(d); setError(null) } })
      .catch(e => { if (live) setError(e) })
    return () => { live = false }
  }, [contractorId, attempt])

  return (
    <Shell contractorId={contractorId} title="Training">
      <Card>
        {error ? (
          <Refusal error={error} onRetry={() => setAttempt(n => n + 1)} />
        ) : !data ? (
          <div className="dt__state"><Spinner /></div>
        ) : (
          <TrainingTree data={data} />
        )}
      </Card>
    </Shell>
  )
}
