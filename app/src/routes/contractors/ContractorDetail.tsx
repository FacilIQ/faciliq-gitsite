import { Suspense, lazy, useMemo, useState, type ComponentType } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { displayText, isEmptyField, type Entry, type Field } from '../../lib/fields'
import { valuesOf, viewSections } from '../../lib/manifest'
import useMaestro from '../../lib/useMaestro'
import { classicRecordUrl } from '../../ported/contractor-projects/lib/links'
import InfoEditor from './InfoEditor'
import NewContactModal from './NewContactModal'
import { createContact, getNewContact } from './staffApi'
import { ContractorHeader } from '../../components/RecordHeader'
import NotesTab from './NotesTab'
import DocumentsTab from './DocumentsTab'
import PropertiesTab from './PropertiesTab'
import TrainingTab from './TrainingTab'
import RecordListTab from '../properties/RecordListTab'
import { useSession } from '../../session'
import {
  Button, Card, Checkbox, DataTable, EmptyState, ErrorState, PageHeader, Pill, Spinner, Tabs,
  type Column, type TabItem,
} from '../../ui'

/*
 * Staff view of a contractor record: Vendor/Contractor Info (view + Edit), Contractor Contacts,
 * Notes (internal + vendor correspondence), Documents and the vendor packet, Selected Properties
 * (picker + property review) and Projects. The Maestro gates every call (the contractor is on the
 * caller's Contractors list, or the caller is a super; otherwise 404). Still on the classic page:
 * + Contact (its save sends the FacilIQ invite),
 * logo / Active / Records only, and deleting documents.
 */

interface ContractorRowSummary {
  status?: string
  recordsOnly?: boolean
  national?: boolean
}

interface ContactRow extends Entry {
  /** Signed the Terms of Service & Code of Conduct; null when the row has no email. */
  tos: boolean | null
}

interface ContractorData {
  id: string
  name: string
  row: ContractorRowSummary | null
  info: Entry | null
  contacts: ContactRow[]
  classicUrl: string
}

const INFO_FORM = 'vendorContractorInfo'
/*
 * The classic contractor tab bar's order and names (Vendor/Contractor Info, Contacts, Projects,
 * Training, Contracts menu), then the parts of the classic Vendor/Contractor Info page that have
 * their own tab here. Contracts > Agreements is for supers (classic shows that folder to supers
 * only; the Maestro refuses everyone else).
 */
const TABS: TabItem[] = [
  { id: 'info', label: 'Vendor/Contractor Info' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'projects', label: 'Projects' },
  { id: 'training', label: 'Training' },
  { id: 'agreements', label: 'Agreements', group: 'Contracts' },
  { id: 'notes', label: 'Notes' },
  { id: 'documents', label: 'Documents' },
  { id: 'properties', label: 'Properties' },
]

// The Projects table is the Preact port (typed with Preact's JSX; React is preact/compat at runtime).
const StaffProjectsTab = lazy(() =>
  import('../../ported/contractor-projects/StaffProjectsTab').then(m => ({
    default: m.StaffProjectsTab as unknown as ComponentType<{ contractorId: string }>,
  })))

function Back() {
  return <Link to="/contractors">All contractors</Link>
}

export default function ContractorDetail() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useMaestro<ContractorData>('contractor', { contractorId: id })
  const { session } = useSession()
  const shownTabs = TABS.filter(t => t.id !== 'agreements' || !!session?.isSuper)

  const requested = params.get('tab') || 'info'
  const active = shownTabs.some(t => t.id === requested) ? requested : 'info'
  // Tabs stay mounted once opened, so switching back does not reload them.
  const [visited, setVisited] = useState<Set<string>>(() => new Set([active]))
  if (!visited.has(active)) setVisited(new Set(visited).add(active))

  function selectTab(tab: string) {
    const next = new URLSearchParams(params)
    if (tab === 'info') next.delete('tab')
    else next.set('tab', tab)
    setParams(next, { replace: true })
  }

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Contractor" subtitle={<Back />} />
        <Card><div className="dt__state"><Spinner /></div></Card>
      </>
    )
  }

  if (error || !data) {
    const notFound = !error || error.code === 'NOT_FOUND' || error.status === 404
    return (
      <>
        <PageHeader title="Contractor" subtitle={<Back />} />
        <Card>
          {notFound
            ? <EmptyState icon="shield" title="Contractor not found" message="It does not exist, or your account cannot open it." />
            : <ErrorState title="This contractor did not load" message={error.message} onRetry={reload} />}
        </Card>
      </>
    )
  }

  const classic = classicRecordUrl(data.classicUrl)
  const tabs = shownTabs.map(t => (t.id === 'contacts' ? { ...t, count: data.contacts.length } : t))

  return (
    <>
      <PageHeader
        title={data.name || 'Contractor'}
        subtitle={(
          <span className="contractor-sub">
            <Back />
            {data.row?.national && <Pill tone="info">National vendor</Pill>}
          </span>
        )}
        actions={classic
          ? <a className="btn btn--secondary" href={classic} target="_blank" rel="noopener noreferrer">Open in classic</a>
          : undefined}
      />
      <ContractorHeader contractorId={data.id} />
      <Card flush>
        <Tabs tabs={tabs} value={active} onChange={selectTab} label="Contractor sections">
          {[...visited].map(tab => (
            <div key={tab} hidden={tab !== active}>
              {tab === 'info' && <InfoTab info={data.info} contractorId={data.id} classicUrl={classic} onSaved={reload} />}
              {tab === 'contacts' && <ContactsTab contacts={data.contacts} contractorId={data.id} onAdded={reload} />}
              {tab === 'notes' && <NotesTab contractorId={data.id} />}
              {tab === 'documents' && <DocumentsTab contractorId={data.id} />}
              {tab === 'properties' && <PropertiesTab contractorId={data.id} />}
              {tab === 'training' && <TrainingTab contractorId={data.id} />}
              {tab === 'agreements' && (
                <RecordListTab action="contractorAgreements" params={{ contractorId: data.id }} label="Agreements" noun="agreements" />
              )}
              {tab === 'projects' && (
                <div className="tabpad">
                  <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
                    <StaffProjectsTab contractorId={data.id} />
                  </Suspense>
                </div>
              )}
            </div>
          ))}
        </Tabs>
      </Card>
    </>
  )
}

function InfoTab({ info, contractorId, classicUrl, onSaved }: { info: Entry | null; contractorId: string; classicUrl: string; onSaved: () => void }) {
  const [showEmpty, setShowEmpty] = useState(false)
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <div className="tabpad">
        <InfoEditor contractorId={contractorId} classicUrl={classicUrl} onDone={saved => { setEditing(false); if (saved) onSaved() }} />
      </div>
    )
  }
  if (!info) {
    return <div className="tabpad"><EmptyState title="No contractor info" message="This contractor has no info entry you can see." /></div>
  }
  // Manifest sections and order; hidden and merge-report fields are left out.
  const sections = viewSections(INFO_FORM, info, valuesOf(info))
  const emptyCount = sections.reduce((n, s) => n + s.items.filter(i => isEmptyField(i.field)).length, 0)
  const shown = sections
    .map(s => ({ ...s, items: showEmpty ? s.items : s.items.filter(i => !isEmptyField(i.field)) }))
    .filter(s => s.items.length > 0)

  return (
    <div className="tabpad">
      <div className="tabtools">
        {emptyCount > 0 && <Checkbox label={`Show empty fields (${emptyCount})`} checked={showEmpty} onChange={setShowEmpty} />}
        <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
      </div>
      {shown.length === 0 ? (
        <EmptyState title="Nothing filled in yet" message="Every field on this contractor is empty." />
      ) : (
        shown.map(s => (
          <section key={s.id} className="fsection">
            {s.label && <h3 className={`fsection__title${s.nested ? ' fsection__title--nested' : ''}`}>{s.label}</h3>}
            <dl className="kv">
              {s.items.map(({ field: f }) => (
                <div key={f.key} className="kv__row">
                  <dt className="kv__label">{f.label}</dt>
                  <dd className="kv__value"><FieldValue field={f} empty="—" /></dd>
                </div>
              ))}
            </dl>
          </section>
        ))
      )}
    </div>
  )
}

/** Contractor Contacts columns, in the classic list's order, then ToS & Conduct. */
const CONTACT_KEYS = ['firstName', 'lastName', 'title', 'mobilePhone', 'email', 'user', 'location', 'dateSent']

function ContactsTab({ contacts, contractorId, onAdded }: { contacts: ContactRow[]; contractorId: string; onAdded: () => void }) {
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const columns = useMemo<Column<ContactRow>[]>(() => {
    const present = CONTACT_KEYS.filter(k => contacts.some(c => c.fields[k] && !isEmptyField(c.fields[k])))
    const cols: Column<ContactRow>[] = present.map(k => {
      const sample: Field | undefined = contacts.find(c => c.fields[k])?.fields[k]
      return {
        key: k,
        header: sample?.label || k,
        sortable: true,
        value: (row: ContactRow) => displayText(row.fields[k]),
        render: (row: ContactRow) => <FieldValue field={row.fields[k]} />,
      }
    })
    cols.push({
      key: 'tos',
      header: 'ToS & Conduct',
      sortable: true,
      value: (row: ContactRow) => (row.tos == null ? '' : row.tos ? 'Yes' : 'No'),
    })
    return cols
  }, [contacts])

  return (
    <>
    <div className="tabtools">
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => { setNotice(''); setAdding(true) }}>+ Contact</button>
    </div>
    {notice && <div className="banner banner--good" role="status">{notice}</div>}
    {adding && (
      <NewContactModal
        load={() => getNewContact(contractorId)}
        create={values => createContact(contractorId, values)}
        onClose={saved => {
          setAdding(false)
          if (saved) {
            setNotice('Contact added.')
            onAdded()
          }
        }}
      />
    )}
    <DataTable
      caption="Contacts"
      columns={columns}
      rows={contacts}
      rowKey={r => r.id}
      filterable
      filterPlaceholder="Filter contacts…"
      emptyTitle="No contacts yet"
      emptyMessage="This contractor has no contacts."
      maxHeight="60vh"
    />
    </>
  )
}
