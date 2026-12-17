import { Suspense, lazy, useState, type ComponentType } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import {
  displayText, formLabel, isEmptyField,
  type Entry, type RecordData, type RecordForm,
} from '../../lib/fields'
import { valuesOf, viewSections } from '../../lib/manifest'
import useMaestro from '../../lib/useMaestro'
import {
  Button, Card, Checkbox, EmptyState, ErrorState, PageHeader, Spinner, Tabs,
} from '../../ui'
import AssetsTab from './AssetsTab'
import BuildingSystemsTab from './BuildingSystemsTab'
import PropertySummaryTab from '../../ported/property-summary/PropertySummaryTab'
import { EntryEditor } from './EntryEditor'
import RecordListTab from './RecordListTab'
import { PropertyHeader } from '../../components/RecordHeader'
import { PropertyRecordLinks } from '../../components/RecordLinks'
import Icon from '../../components/Icon'
import { SiteEvaluationsTab } from './SiteEvaluationsTab'
import { ClassicListTab } from './ClassicListTab'
import { ActionItemsTab } from './ActionItemsTab'

import {
  ASSETS_TAB, INFO_FORM, LIST_TABS, OVERVIEW, SUMMARY_TAB, SYSTEMS_TAB, TAB_ALIASES, propertyTabs, propertyTitle, tabBar, tabForLabel,
} from './propertyTabs'


export default function PropertyDetail() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useMaestro<RecordData>('record', { recordId: id })
  // A message from the page that sent us here (Add Property when some fields were not set).
  const notice = (useLocation().state as { notice?: string } | null)?.notice

  const forms = data?.forms ?? []
  const asked = params.get('tab') || SUMMARY_TAB
  const requested = TAB_ALIASES[asked] || asked
  const tabs = propertyTabs(forms, data?.tabs)
  const active = tabs.some(t => t.id === requested) ? requested : SUMMARY_TAB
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

  const infoForm = forms.find(f => f.name === INFO_FORM)

  return (
    <>
      {/* Classic record page: the record name bar, the property header, then the record tabs, flush to the page box. */}
      <div className="ph-page">
      <div className="ph-titlebar">
        <h1 className="ph-name">
          <Icon name="clipboard" size={24} />
          {propertyTitle(data?.info ?? null, id)}
        </h1>
        <PropertyRecordLinks recordId={id} tabFor={label => {
          const t = tabForLabel(tabs, label)
          return !t ? '' : `/properties/${encodeURIComponent(id)}${t === SUMMARY_TAB ? '' : `?tab=${encodeURIComponent(t)}`}`
        }} />
      </div>
      {notice && <div className="banner banner--alert" role="alert">{notice}</div>}
      <PropertyHeader recordId={id} />
      <div className="ph-nav">
        <Tabs tabs={tabBar(tabs)} value={active} onChange={selectTab} label="Property sections">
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
                : LIST_TABS[tab]
                ? <RecordListTab action="recordList" params={{ recordId: id, list: LIST_TABS[tab].list }} label={LIST_TABS[tab].label} noun={LIST_TABS[tab].noun} entry={LIST_TABS[tab].form ? { recordId: id, form: LIST_TABS[tab].form!, addLabel: LIST_TABS[tab].addLabel || 'Add', create: LIST_TABS[tab].create, select: LIST_TABS[tab].select } : undefined} />
                : PROJECT_TABS[tab]
                ? <Suspense fallback={<div className="dt__state"><Spinner /></div>}><PropertyProjectsTab
                    recordId={id}
                    propertyName={displayText(data?.info?.fields.propertyName)}
                    source={PROJECT_TABS[tab]}
                    form={tab}
                    canCreate={forms.find(f => f.name === tab)?.canEdit !== false}
                  /></Suspense>
                : tab === 'actionItemsForm'
                ? <ActionItemsTab recordId={id} />
                : tab === 'incidentReport'
                ? <Suspense fallback={<div className="dt__state"><Spinner /></div>}><PropertyIncidentsTab recordId={id} /></Suspense>
                : tab === 'globalPhotos'
                ? <Suspense fallback={<div className="dt__state"><Spinner /></div>}><PropertyPhotosTab recordId={id} /></Suspense>
                : tab === 'siteAuditForm'
                ? <SiteEvaluationsTab recordId={id} />
                : <FormTab recordId={id} form={forms.find(f => f.name === tab)} onChanged={reload} />}
            </div>
          ))}
        </Tabs>
      </div>
      </div>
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

/** The Preact port of classic's property projects report, typed for this React tree (as routes/index.tsx ported()). */
const PropertyProjectsTab = lazy(() =>
  import('../../ported/property-projects/PropertyProjectsTab').then(m => ({ default: m.PropertyProjectsTab as unknown as ComponentType<{
    recordId: string; propertyName: string; source: 'capex' | 'rm'; form: string; canCreate: boolean
  }> })))

/** Incident Reports: the Preact port of classic's incident-report-merge tab. */
const PropertyPhotosTab = lazy(() =>
  import('../../ported/property-photos/PropertyPhotosTab').then(m => ({ default: m.PropertyPhotosTab as unknown as ComponentType<{ recordId: string }> })))
const PropertyIncidentsTab = lazy(() =>
  import('../../ported/property-incidents/PropertyIncidentsTab').then(m => ({ default: m.PropertyIncidentsTab as unknown as ComponentType<{ recordId: string }> })))

/** Capex Details and R&M Details: classic's property projects report (current-year-capex, repair-and-maintenance). */
const PROJECT_TABS: Record<string, 'capex' | 'rm'> = { projects: 'capex', maintenanceReq: 'rm' }

function FormTab({ recordId, form, onChanged }: { recordId: string; form: RecordForm | undefined; onChanged: () => void }) {
  if (!form) return null
  if (!form.multi) {
    return (
      <div className="tabpad">
        <EntryEditor recordId={recordId} form={form.name} onSaved={onChanged} />
      </div>
    )
  }
  return <ClassicListTab recordId={recordId} form={form} title={formLabel(form.name)} />
}

