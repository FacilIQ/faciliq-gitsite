import { Suspense, lazy, useMemo, useState, type ComponentType } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { displayText, type Entry } from '../../lib/fields'
import useMaestro from '../../lib/useMaestro'
import { classicRecordUrl } from '../../ported/contractor-projects/lib/links'
import NewContactModal from './NewContactModal'
import { createContact, getNewContact } from './staffApi'
import { ContractorHeader } from '../../components/RecordHeader'
import TrainingTab from './TrainingTab'
import RecordListTab from '../properties/RecordListTab'
import { useSession } from '../../session'
import {
  Card, DataTable, EmptyState, ErrorState, PageHeader, Pill, Spinner, Tabs,
  type Column, type TabItem,
} from '../../ui'

/*
 * Staff view of a contractor record, as the classic record page: the contractor header, the record
 * tab bar, and Projects (classic Record Summary) by default; Contacts, Training and (supers)
 * Contracts > Agreements as tabs. Vendor/Contractor Info is its own page (the classic edit form).
 * The Maestro gates every call (the contractor is on the caller's Contractors list, or the caller is
 * a super; otherwise 404).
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
 * Training, Contracts menu). Vendor/Contractor Info opens the classic edit page
 * (/contractors/:id/vendorContractorInfo, with its Notes, Documents, packet and properties); the
 * record's own page (classic Record Summary) shows Projects. Contracts > Agreements is for supers
 * (classic shows that folder to supers only; the Maestro refuses everyone else).
 */
const TABS: TabItem[] = [
  { id: 'info', label: 'Vendor/Contractor Info' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'projects', label: 'Projects' },
  { id: 'training', label: 'Training' },
  { id: 'agreements', label: 'Agreements', group: 'Contracts' },
]
const DEFAULT_TAB = 'projects'

export function contractorTabPath(contractorId: string, tab: string): string {
  const id = encodeURIComponent(contractorId)
  if (tab === 'info') return `/contractors/${id}/${INFO_FORM}`
  return tab === DEFAULT_TAB ? `/contractors/${id}` : `/contractors/${id}?tab=${tab}`
}

/** The record tab bar on a page below it (Vendor/Contractor Info): each tab opens the record page. */
export function StaffContractorTabs({ contractorId, value }: { contractorId: string; value: string }) {
  const navigate = useNavigate()
  const { session } = useSession()
  const tabs = TABS.filter(t => t.id !== 'agreements' || !!session?.isSuper)
  return (
    <Card flush>
      <Tabs tabs={tabs} value={value} onChange={t => navigate(contractorTabPath(contractorId, t))} label="Contractor sections" />
    </Card>
  )
}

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

  const navigate = useNavigate()
  const requested = params.get('tab') || DEFAULT_TAB
  const active = requested !== 'info' && shownTabs.some(t => t.id === requested) ? requested : DEFAULT_TAB
  // Tabs stay mounted once opened, so switching back does not reload them.
  const [visited, setVisited] = useState<Set<string>>(() => new Set([active]))
  if (!visited.has(active)) setVisited(new Set(visited).add(active))

  function selectTab(tab: string) {
    if (tab === 'info') return navigate(contractorTabPath(id, tab))
    const next = new URLSearchParams(params)
    if (tab === DEFAULT_TAB) next.delete('tab')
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
              {tab === 'contacts' && <ContactsTab contacts={data.contacts} contractorId={data.id} onAdded={reload} />}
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

/** The classic Contacts report's columns, in its order (ToS & Conduct and Edit follow). */
const CONTACT_KEYS = ['firstName', 'lastName', 'mobilePhone', 'email', 'user', 'location']
const CONTACT_HEADERS: Record<string, string> = { firstName: 'First name', lastName: 'Last name', mobilePhone: 'Phone', email: 'Email', user: 'User', location: 'Location' }

function ContactsTab({ contacts, contractorId, onAdded }: { contacts: ContactRow[]; contractorId: string; onAdded: () => void }) {
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const columns = useMemo<Column<ContactRow>[]>(() => {
    const cols: Column<ContactRow>[] = CONTACT_KEYS.map(k => {
      return {
        key: k,
        header: CONTACT_HEADERS[k],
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
    cols.push({
      key: 'edit',
      header: 'Edit',
      value: () => '',
      render: (row: ContactRow) => (
        <Link to={`/contractors/${encodeURIComponent(contractorId)}/contractorContacts/${encodeURIComponent(row.id)}`} aria-label="Edit" title="Edit">Edit</Link>
      ),
    })
    return cols
  }, [contacts, contractorId])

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
