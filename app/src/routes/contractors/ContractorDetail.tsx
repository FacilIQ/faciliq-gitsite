import { Suspense, lazy, useMemo, useState, type ComponentType } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { displayText, isEmptyField, type Entry, type Field } from '../../lib/fields'
import { valuesOf, viewSections } from '../../lib/manifest'
import useMaestro from '../../lib/useMaestro'
import { classicRecordUrl } from '../../ported/contractor-projects/lib/links'
import {
  Card, Checkbox, DataTable, EmptyState, ErrorState, PageHeader, Pill, Spinner, StatusBadge, Tabs,
  type Column, type TabItem,
} from '../../ui'

/*
 * Staff view of a contractor record, read-only: the Vendor/Contractor Info fields, the Contractor
 * Contacts list and the Projects tab. The Maestro's `contractor` action gates it (the contractor
 * is on the caller's Contractors list, or the caller is a super; otherwise 404). Edits, notes,
 * documents and the vendor packet stay on the classic page ("Open in classic").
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
const TABS: TabItem[] = [
  { id: 'info', label: 'Info' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'projects', label: 'Projects' },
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

  const requested = params.get('tab') || 'info'
  const active = TABS.some(t => t.id === requested) ? requested : 'info'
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
  const tabs = TABS.map(t => (t.id === 'contacts' ? { ...t, count: data.contacts.length } : t))
  const status = data.row?.status?.trim() ?? ''

  return (
    <>
      <PageHeader
        title={data.name || 'Contractor'}
        subtitle={(
          <span className="contractor-sub">
            <Back />
            {status && <StatusBadge status={status} />}
            {data.row?.recordsOnly && <Pill tone="neutral" title="This contractor does not log in. Your team maintains their information.">Records only</Pill>}
            {data.row?.national && <Pill tone="info">National vendor</Pill>}
          </span>
        )}
        actions={classic
          ? <a className="btn btn--secondary" href={classic} target="_blank" rel="noopener noreferrer">Open in classic</a>
          : undefined}
      />
      <Card flush>
        <Tabs tabs={tabs} value={active} onChange={selectTab} label="Contractor sections">
          {[...visited].map(tab => (
            <div key={tab} hidden={tab !== active}>
              {tab === 'info' && <InfoTab info={data.info} />}
              {tab === 'contacts' && <ContactsTab contacts={data.contacts} />}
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

function InfoTab({ info }: { info: Entry | null }) {
  const [showEmpty, setShowEmpty] = useState(false)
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
      {emptyCount > 0 && (
        <div className="tabtools">
          <Checkbox label={`Show empty fields (${emptyCount})`} checked={showEmpty} onChange={setShowEmpty} />
        </div>
      )}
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

function ContactsTab({ contacts }: { contacts: ContactRow[] }) {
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
  )
}
