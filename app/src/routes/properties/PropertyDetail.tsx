import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import {
  displayText, formLabel, isEmptyField,
  type Entry, type FormData, type RecordData, type RecordForm,
} from '../../lib/fields'
import { listColumns, valuesOf, viewSections } from '../../lib/manifest'
import useMaestro from '../../lib/useMaestro'
import {
  Button, Card, Checkbox, DataTable, EmptyState, ErrorState, PageHeader, Spinner, Tabs, type Column, type TabItem,
} from '../../ui'
import AssetsTab from './AssetsTab'
import BuildingSystemsTab from './BuildingSystemsTab'
import PropertySummaryTab from '../../ported/property-summary/PropertySummaryTab'
import { EntryEditor } from './EntryEditor'
import { PropertyHeader } from '../../components/RecordHeader'

/** The classic Information tab: the Property Information entry (view, and Edit for those who may). */
const OVERVIEW = 'overview'
/** The classic Property Summary page: Budget Summary, the KPI cards and the budget table. */
const SUMMARY_TAB = 'summary'
/** The classic Property Summary's asset tree and Property Actions. */
const ASSETS_TAB = 'asset-summary'
/** The classic property Building Systems page. */
const SYSTEMS_TAB = 'building-systems'
/** The Maestro's `record.info` is the Property Information entry. */
const INFO_FORM = 'propertyInformation'

/*
 * Tabs in the classic property tab bar's order (Summary, Information, Capex Details, R&M Details,
 * Site Visits, Incident Reports, Ops Budget, Action Items, Building Systems, Site Evaluations,
 * Notes, Documents, Photos, Contracts, EOM), with the classic names. Classic tabs the SPA does not
 * have yet (Site Visits, Ops Budget) are skipped; the classic Summary page is two tabs here
 * (Summary, then its asset tree). Forms classic has no tab for follow, in the Maestro's order.
 */
const CLASSIC_TABS: Array<[string, string]> = [
  [SUMMARY_TAB, 'Summary'],
  [ASSETS_TAB, 'Assets & buildings'],
  [OVERVIEW, 'Information'],
  ['projects', 'Capex Details'],
  ['maintenanceReq', 'R&M Details'],
  ['incidentReport', 'Incident Reports'],
  ['actionItemsForm', 'Action Items'],
  [SYSTEMS_TAB, 'Building Systems'],
  ['siteAuditForm', 'Site Evaluations'],
  ['globalNotes', 'Notes'],
  ['globalDocuments', 'Documents'],
  ['globalPhotos', 'Photos'],
  // Classic's Contracts and EOM menus.
  ['externalAgreements', 'Agreements'],
  ['deposits', 'Deposits'],
  ['financialSummaries', 'Financial summaries'],
]
const CLASSIC_RANK = new Map(CLASSIC_TABS.map(([id], i) => [id, i]))
const CLASSIC_LABEL = new Map(CLASSIC_TABS)
/** Old ?tab= values that now open another tab. */
const TAB_ALIASES: Record<string, string> = { [INFO_FORM]: OVERVIEW }

/** The record's tabs in the classic order (visible forms only, as before). */
export function propertyTabs(forms: RecordForm[]): TabItem[] {
  const fixed = [SUMMARY_TAB, ASSETS_TAB, OVERVIEW, SYSTEMS_TAB].map(id => ({ id, label: CLASSIC_LABEL.get(id) || id }))
  const formTabs = forms
    .filter(f => f.name !== INFO_FORM)
    .map(f => ({ id: f.name, label: CLASSIC_LABEL.get(f.name) || formLabel(f.name), count: f.multi ? f.count : undefined }))
  const all: TabItem[] = [...fixed, ...formTabs]
  const rank = (id: string, i: number) => CLASSIC_RANK.has(id) ? CLASSIC_RANK.get(id)! : CLASSIC_TABS.length + i
  return all.map((t, i) => ({ t, r: rank(t.id, i) })).sort((a, b) => a.r - b.r).map(x => x.t)
}

function propertyTitle(info: Entry | null, id: string): string {
  const name = displayText(info?.fields.propertyName)
  return name || `Property ${id}`
}

export default function PropertyDetail() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useMaestro<RecordData>('record', { recordId: id })
  // A message from the page that sent us here (Add Property when some fields were not set).
  const notice = (useLocation().state as { notice?: string } | null)?.notice

  const forms = data?.forms ?? []
  const asked = params.get('tab') || SUMMARY_TAB
  const requested = TAB_ALIASES[asked] || asked
  const active = requested === OVERVIEW || requested === SUMMARY_TAB || requested === ASSETS_TAB || requested === SYSTEMS_TAB || (requested !== INFO_FORM && forms.some(f => f.name === requested)) ? requested : SUMMARY_TAB
  // Tabs stay mounted once opened, so switching back does not reload them.
  const [visited, setVisited] = useState<Set<string>>(() => new Set([requested]))
  if (!visited.has(active)) setVisited(new Set(visited).add(active))

  function selectTab(tab: string) {
    const next = new URLSearchParams(params)
    if (tab === SUMMARY_TAB) next.delete('tab')
    else next.set('tab', tab)
    setParams(next, { replace: true })
  }

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Property" subtitle={<Link to="/properties">All properties</Link>} />
        <Card><div className="dt__state"><Spinner /></div></Card>
      </>
    )
  }

  if (error) {
    const notFound = error.code === 'NOT_FOUND' || error.status === 404
    return (
      <>
        <PageHeader title="Property" subtitle={<Link to="/properties">All properties</Link>} />
        <Card>
          {notFound
            ? <EmptyState icon="building" title="Property not found" message="It does not exist, or your account cannot open it." />
            : <ErrorState title="This property did not load" message={error.message} onRetry={reload} />}
        </Card>
      </>
    )
  }

  const tabs = propertyTabs(forms)
  const infoForm = forms.find(f => f.name === INFO_FORM)

  return (
    <>
      <PageHeader title={propertyTitle(data?.info ?? null, id)} subtitle={<Link to="/properties">All properties</Link>} />
      {notice && <div className="banner banner--alert" role="alert">{notice}</div>}
      <PropertyHeader recordId={id} />
      <Card flush>
        <Tabs tabs={tabs} value={active} onChange={selectTab} label="Property sections">
          {[...visited].map(tab => (
            <div key={tab} hidden={tab !== active}>
              {tab === OVERVIEW
                ? <Overview recordId={id} info={data?.info ?? null} canEdit={!!infoForm && infoForm.canEdit !== false} onSaved={reload} />
                : tab === SUMMARY_TAB
                ? <PropertySummaryTab recordId={id} />
                : tab === ASSETS_TAB
                ? <AssetsTab recordId={id} onChanged={reload} />
                : tab === SYSTEMS_TAB
                ? <BuildingSystemsTab recordId={id} />
                : <FormTab recordId={id} form={forms.find(f => f.name === tab)} onChanged={reload} />}
            </div>
          ))}
        </Tabs>
      </Card>
    </>
  )
}

function Overview({ recordId, info, canEdit, onSaved }: { recordId: string; info: Entry | null; canEdit: boolean; onSaved: () => void }) {
  const [showEmpty, setShowEmpty] = useState(false)
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <div className="tabpad">
        <EntryEditor recordId={recordId} form={INFO_FORM} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved() }} />
      </div>
    )
  }
  if (!info) {
    return <div className="tabpad"><EmptyState title="No property info" message="This property has no info entry you can see." /></div>
  }
  // Manifest sections and order; hidden, merge-report and reverse-relationship fields are left out.
  const sections = viewSections(INFO_FORM, info, valuesOf(info))
  const emptyCount = sections.reduce((n, s) => n + s.items.filter(i => isEmptyField(i.field)).length, 0)
  const shown = sections
    .map(s => ({ ...s, items: showEmpty ? s.items : s.items.filter(i => !isEmptyField(i.field)) }))
    .filter(s => s.items.length > 0)

  return (
    <div className="tabpad">
      {(emptyCount > 0 || canEdit) && (
        <div className="tabtools">
          {emptyCount > 0 && <Checkbox label={`Show empty fields (${emptyCount})`} checked={showEmpty} onChange={setShowEmpty} />}
          {canEdit && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button>}
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyState title="Nothing filled in yet" message="Every field on this property is empty." />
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

function FormTab({ recordId, form, onChanged }: { recordId: string; form: RecordForm | undefined; onChanged: () => void }) {
  if (!form) return null
  if (!form.multi) {
    return (
      <div className="tabpad">
        <EntryEditor recordId={recordId} form={form.name} onSaved={onChanged} />
      </div>
    )
  }
  return <MultiFormTab recordId={recordId} form={form} />
}

function MultiFormTab({ recordId, form }: { recordId: string; form: RecordForm }) {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<FormData>('form', { recordId, form: form.name })
  const entries = data?.entries ?? []
  const base = `/properties/${encodeURIComponent(recordId)}/${encodeURIComponent(form.name)}`

  const columns = useMemo<Column<Entry>[]>(() => listColumns(form.name, entries).map(f => ({
    key: f.key,
    header: f.label || f.key,
    sortable: true,
    value: (row: Entry) => displayText(row.fields[f.key]),
    render: (row: Entry) => <FieldValue field={row.fields[f.key]} />,
  })), [form.name, entries])

  if (error) {
    return <ErrorState title={`${formLabel(form.name)} did not load`} message={error.message} onRetry={reload} />
  }

  return (
    <>
      <div className="tabtools tabpad tabpad--tools">
        {data?.canEdit !== false && form.canEdit !== false && (
          <Button size="sm" onClick={() => navigate(`${base}/new`)}>New entry</Button>
        )}
      </div>
      <DataTable
        caption={formLabel(form.name)}
        columns={columns.length ? columns : [{ key: 'id', header: 'Entry', value: r => r.id }]}
        rows={entries}
        rowKey={r => r.id}
        loading={loading}
        filterable
        filterPlaceholder={`Filter ${formLabel(form.name).toLowerCase()}…`}
        emptyTitle="No entries yet"
        emptyMessage={`This property has no ${formLabel(form.name)} entries you can see.`}
        onRowClick={r => navigate(`${base}/${encodeURIComponent(r.id)}`)}
        maxHeight="60vh"
      />
    </>
  )
}
