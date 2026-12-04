import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import {
  displayText, formLabel, isEmptyField, pickColumns,
  type Entry, type FormData, type RecordData, type RecordForm,
} from '../../lib/fields'
import useMaestro from '../../lib/useMaestro'
import {
  Button, Card, Checkbox, DataTable, EmptyState, ErrorState, PageHeader, Spinner, Tabs, type Column, type TabItem,
} from '../../ui'
import { EntryEditor } from './EntryEditor'

const OVERVIEW = 'overview'

function propertyTitle(info: Entry | null, id: string): string {
  const name = displayText(info?.fields.propertyName)
  return name || `Property ${id}`
}

export default function PropertyDetail() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useMaestro<RecordData>('record', { recordId: id })

  const forms = data?.forms ?? []
  const requested = params.get('tab') || OVERVIEW
  const active = requested === OVERVIEW || forms.some(f => f.name === requested) ? requested : OVERVIEW
  // Tabs stay mounted once opened, so switching back does not reload them.
  const [visited, setVisited] = useState<Set<string>>(() => new Set([requested]))
  if (!visited.has(active)) setVisited(new Set(visited).add(active))

  function selectTab(tab: string) {
    const next = new URLSearchParams(params)
    if (tab === OVERVIEW) next.delete('tab')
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

  const tabs: TabItem[] = [
    { id: OVERVIEW, label: 'Overview' },
    ...forms.map(f => ({ id: f.name, label: formLabel(f.name), count: f.multi ? f.count : undefined })),
  ]

  return (
    <>
      <PageHeader title={propertyTitle(data?.info ?? null, id)} subtitle={<Link to="/properties">All properties</Link>} />
      <Card flush>
        <Tabs tabs={tabs} value={active} onChange={selectTab} label="Property sections">
          {[...visited].map(tab => (
            <div key={tab} hidden={tab !== active}>
              {tab === OVERVIEW
                ? <Overview info={data?.info ?? null} />
                : <FormTab recordId={id} form={forms.find(f => f.name === tab)} onChanged={reload} />}
            </div>
          ))}
        </Tabs>
      </Card>
    </>
  )
}

function Overview({ info }: { info: Entry | null }) {
  const [showEmpty, setShowEmpty] = useState(false)
  if (!info) {
    return <div className="tabpad"><EmptyState title="No property info" message="This property has no info entry you can see." /></div>
  }
  const fields = Object.values(info.fields)
  const emptyCount = fields.filter(f => isEmptyField(f)).length
  const shown = showEmpty ? fields : fields.filter(f => !isEmptyField(f))

  return (
    <div className="tabpad">
      {emptyCount > 0 && (
        <div className="tabtools">
          <Checkbox label={`Show empty fields (${emptyCount})`} checked={showEmpty} onChange={setShowEmpty} />
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyState title="Nothing filled in yet" message="Every field on this property is empty." />
      ) : (
        <dl className="kv">
          {shown.map(f => (
            <div key={f.key} className="kv__row">
              <dt className="kv__label">{f.label}</dt>
              <dd className="kv__value"><FieldValue field={f} empty="—" /></dd>
            </div>
          ))}
        </dl>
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

  const columns = useMemo<Column<Entry>[]>(() => pickColumns(entries).map(f => ({
    key: f.key,
    header: f.label || f.key,
    sortable: true,
    value: (row: Entry) => displayText(row.fields[f.key]),
    render: (row: Entry) => <FieldValue field={row.fields[f.key]} />,
  })), [entries])

  if (error) {
    return <ErrorState title={`${formLabel(form.name)} did not load`} message={error.message} onRetry={reload} />
  }

  return (
    <>
      <div className="tabtools tabpad tabpad--tools">
        <Button size="sm" onClick={() => navigate(`${base}/new`)}>New entry</Button>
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
