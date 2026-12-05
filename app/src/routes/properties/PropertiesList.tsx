import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import FieldValue from '../../components/FieldValue'
import { displayText, type Entry, type PropertiesData } from '../../lib/fields'
import { fieldIndex, manifestFor } from '../../lib/manifest'
import useMaestro from '../../lib/useMaestro'
import { Card, DataTable, ErrorState, PageHeader, type Column } from '../../ui'

/** Preferred column order; any other key the Maestro sends follows these. */
const KEY_ORDER = [
  'propertyName', 'propertyNumber', 'propNumber', 'address', 'streetAddress', 'city', 'state', 'zip',
  'propertyStatus', 'status', 'propertyType', 'region', 'unitName',
]

export default function PropertiesList() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<PropertiesData>('properties')
  const rows = data?.rows ?? []

  const columns = useMemo<Column<Entry>[]>(() => {
    // Header labels from the Property Information manifest when it has the field.
    const m = manifestFor('propertyInformation')
    const idx = m ? fieldIndex(m) : undefined
    const labels = new Map<string, string>()
    for (const row of rows) {
      for (const f of Object.values(row.fields)) {
        if (!labels.has(f.key)) labels.set(f.key, idx?.get(f.key)?.label || f.label || f.key)
      }
    }
    const keys = [
      ...KEY_ORDER.filter(k => labels.has(k)),
      ...[...labels.keys()].filter(k => !KEY_ORDER.includes(k)),
    ]
    return keys.map(key => ({
      key,
      header: labels.get(key) || key,
      sortable: true,
      value: (row: Entry) => displayText(row.fields[key]),
      render: (row: Entry) => <FieldValue field={row.fields[key]} />,
    }))
  }, [rows])

  return (
    <>
      <PageHeader title="Properties" subtitle="Every property you can see. Select one to open it." />
      <Card flush>
        {error ? (
          <ErrorState title="Properties did not load" message={error.message} onRetry={reload} />
        ) : (
          <DataTable
            caption="Properties"
            columns={columns}
            rows={rows}
            rowKey={r => r.id}
            loading={loading}
            filterable
            filterPlaceholder="Search properties…"
            emptyTitle="No properties"
            emptyMessage="You do not have access to any properties yet."
            // Applied once on mount (columns arrive later); a missing key sorts nothing.
            initialSort={{ key: 'propertyName', dir: 'asc' }}
            onRowClick={r => navigate(`/properties/${encodeURIComponent(r.id)}`)}
          />
        )}
      </Card>
    </>
  )
}
