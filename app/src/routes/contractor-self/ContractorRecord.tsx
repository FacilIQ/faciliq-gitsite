import { Suspense, lazy, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import type { SlPayload } from '../../ported/shared-links/types'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import FieldValue from '../../components/FieldValue'
import { ApiError } from '../../lib/useMaestro'
import { rememberCompany } from '../../lib/contractorCompany'
import { displayText, type Field } from '../../lib/fields'
import { classicRecordUrl } from '../../ported/contractor-projects/lib/links'
import { EntryEditor } from '../properties/EntryEditor'
import { SlotHost } from '../properties/slots'
import VciPanels from '../contractors/VciPanels'
import NewContactModal from '../contractors/NewContactModal'
import { ContractorHeader } from '../../components/RecordHeader'
import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Spinner, type Column } from '../../ui'
import {
  createSelfContact, getSelfContacts, getSelfInfo, getSelfNewContact, getTraining,
  type SelfContactRow, type SelfContacts, type Training,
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
  // The header facts and the refusal (not activated, not this company); the form itself is the
  // classic renderer over the Maestro "self" kind (same record check and write allowlist).
  useEffect(() => {
    let live = true
    getSelfInfo(contractorId)
      .then(f => { if (live) { setName(f.name); setClassicUrl(classicRecordUrl(f.classicUrl)); setError(null) } })
      .catch(e => { if (live) setError(e) })
    return () => { live = false }
  }, [contractorId, attempt])

  const refused = error instanceof ApiError && (error.code === 'NOT_ACTIVATED' || error.status === 404 || error.status === 403)
  return (
    <Shell
      contractorId={contractorId}
      title={name || 'Vendor/Contractor Info'}
      actions={classicUrl ? <a className="btn btn--secondary" href={classicUrl} target="_blank" rel="noopener noreferrer">Open in classic</a> : undefined}
    >
      {refused || error ? (
        <Card><Refusal error={error} onRetry={() => setAttempt(n => n + 1)} /></Card>
      ) : (
        <div className="cself">
        <SlotHost key={contractorId + '|' + attempt}>
          {/* The save runs Vendor/Contractor Info Post-save, which can submit the packet: re-read the packet. */}
          <EntryEditor kind="self" recordId={contractorId} form="vendorContractorInfo" onSaved={() => setDocsKey(n => n + 1)} />
          <VciPanels key={docsKey} contractorId={contractorId} self />
        </SlotHost>
        </div>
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
        ? <Link to={`${recordTabPath(contractorId, 'contacts')}/${encodeURIComponent(row.id)}`} title="Edit" className="linkCol"><img src={`${CLASSIC_ORIGIN}/images/icons/relate-icons/pencil.svg`} className="svg" alt="Edit" /></Link>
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
    </Shell>
  )
}



// ------------------------------------------------------------------ Training

// The classic Shared Links app (Preact port; React is preact/compat at runtime), read-only here.
const SharedLinksApp = lazy(() =>
  import('../../ported/shared-links/SharedLinksApp').then(m => ({
    default: m.SharedLinksApp as unknown as ComponentType<{ payload: SlPayload; hideTitle?: boolean }>,
  })))

/** The contractor training page as the classic Training tab draws it: the Shared Links app, read-only. */
export function TrainingTree({ data }: { data: Training }) {
  if (!data.setUp || !data.pageId) return <EmptyState title="No training yet" message="No contractor training page is set up yet." />
  return (
    <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
      <SharedLinksApp hideTitle payload={{ pageId: data.pageId, pageName: data.pageName, allowEdit: false, folders: data.folders, filesByFolderId: data.filesByFolderId, error: null }} />
    </Suspense>
  )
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

// ------------------------------------------------------------------ Contact edit (classic page)

/** A contact with a login, on the classic edit page's form (Maestro "self" kind); other rows stay on classic. */
export function SelfContactEditPage({ contractorId, entryId }: { contractorId: string; entryId: string }) {
  const navigate = useNavigate()
  const back = recordTabPath(contractorId, 'contacts')
  return (
    <Shell contractorId={contractorId} title="Contacts">
      <SlotHost key={contractorId + '|' + entryId}>
        <EntryEditor kind="self" recordId={contractorId} form="contractorContacts" entryId={entryId} onCancel={() => navigate(back)} onSaved={() => navigate(back)} />
      </SlotHost>
    </Shell>
  )
}
