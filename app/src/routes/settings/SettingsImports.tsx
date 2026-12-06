import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { ModuleView } from '../../ported/other-reports/ModuleRoute'
import { PROPERTY_ASSETS, fetchText, pickAsset } from '../../ported/incident-widgets/pickAsset'
import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Spinner, type Column } from '../../ui'
import { Back, Gate, useCatalog } from './SettingsPages'
import './settingsLists.css'

/*
 * Settings > Billing - Current Properties: a platform list module (read-only on classic too). The
 * module id comes from the Maestro Settings catalog; the page is the Reports > Other module viewer
 * with the module's Search By box. Export is the module's own export link.
 *
 * Settings > Capex / R&M Projects Imports: the classic "Projects to Map" pages. They list the
 * projects an import left without an asset (Maestro `projectImports`); the user picks each one's
 * asset and saves (Maestro `projectImportsSave` writes the project's Entry ID). Picking a default
 * asset the property does not have yet creates it first, as the classic page does (shared asset
 * picker, classic /b/propertyAssets addAsset). The Maestro gates both (top level admins, supers).
 */

export function BillingPage() {
  return <Gate title="Billing - Current Properties"><Billing /></Gate>
}

function Billing() {
  const { data, error, loading, reload } = useCatalog()
  const item = data?.items.find(i => i.id === 'billing')
  const header = <><Back /><PageHeader title="Billing - Current Properties" /></>
  if (error) return <>{header}<ErrorState title="Settings did not load" message={error.message} onRetry={reload} /></>
  if (loading || !data) return <>{header}<Card><div className="dt__state"><Spinner /></div></Card></>
  if (!item?.moduleId) return <>{header}<Card><EmptyState icon="list" title="Not set up" message="Billing is not set up on this site." /></Card></>
  return <ModuleView id={item.moduleId} label={item.label} searchable before={<Back />} />
}

// ------------------------------------------------------------------ Projects Imports

type Kind = 'capex' | 'rm'

interface ImportRow {
  propertyId: string
  propertyName: string
  entryId: string
  ticketNumber: string
  title: string
  assetInput: string
  description: string
}

interface TreeAsset {
  asset?: string
  assetName?: string
  assetId: string | null
  csiCodes?: string
}

interface Tree {
  groups?: Array<{ group?: string; locations?: Array<{ sections?: Array<{ assets?: TreeAsset[] }> }> }>
}

/** Asset id → the classic option label ("<asset> <CSI codes> - <group>"), for one property's tree. */
function assetLabels(tree: Tree): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = []
  for (const g of tree.groups || []) {
    for (const loc of g.locations || []) {
      for (const sec of loc.sections || []) {
        for (const a of sec.assets || []) {
          if (a.assetId) out.push({ id: a.assetId, label: `${a.asset || a.assetName || ''} ${a.csiCodes || ''} - ${g.group || ''}` })
        }
      }
    }
  }
  return out
}

const TITLES: Record<Kind, string> = { capex: 'Capex Projects Imports', rm: 'R&M Projects Imports' }
const FORMS: Record<Kind, string> = { capex: 'projects', rm: 'maintenanceReq' }

export function ProjectImportsPage({ kind }: { kind: Kind }) {
  return <Gate title={TITLES[kind]}><ProjectImports key={kind} kind={kind} /></Gate>
}

function ProjectImports({ kind }: { kind: Kind }) {
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  // Chosen asset per project entry id, with the label shown.
  const [picked, setPicked] = useState<Record<string, { id: string; label: string; suggested?: boolean }>>({})
  const [labels, setLabels] = useState<Record<string, Array<{ id: string; label: string }>>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let live = true
    setLoadError('')
    setRows(null)
    maestroGet<{ rows: ImportRow[] }>('projectImports', { kind })
      .then(d => { if (live) setRows(d.rows) })
      .catch(e => { if (live) setLoadError(e instanceof ApiError ? e.message : String(e)) })
    return () => { live = false }
  }, [kind, attempt])

  async function treeLabels(propertyId: string, fresh = false) {
    if (!fresh && labels[propertyId]) return labels[propertyId]
    const tree = JSON.parse(await fetchText(`${PROPERTY_ASSETS}?action=getSummaryJsonLight&propertyId=${encodeURIComponent(propertyId)}`)) as Tree
    const list = assetLabels(tree)
    setLabels(l => ({ ...l, [propertyId]: list }))
    return list
  }

  // As the classic page on load: a row whose Asset Input text is part of an existing asset's label gets that asset suggested.
  useEffect(() => {
    if (!rows) return
    const want = rows.filter(r => r.assetInput)
    const props = [...new Set(want.map(r => r.propertyId))]
    let live = true
    ;(async () => {
      for (const pid of props) {
        let list: Array<{ id: string; label: string }> = []
        try { list = await treeLabels(pid) } catch { continue }
        if (!live) return
        const next: Record<string, { id: string; label: string; suggested: boolean }> = {}
        for (const r of want.filter(x => x.propertyId === pid)) {
          const hit = list.find(a => a.label.includes(r.assetInput))
          if (hit) next[r.entryId] = { ...hit, suggested: true }
        }
        setPicked(p => ({ ...next, ...p }))
      }
    })()
    return () => { live = false }
  }, [rows])

  async function choose(row: ImportRow) {
    const id = await pickAsset(row.propertyId)
    if (!id) return
    let label = ''
    try { label = (await treeLabels(row.propertyId, true)).find(a => a.id === id)?.label || '' } catch { /* label only */ }
    setPicked(p => ({ ...p, [row.entryId]: { id, label: label || 'Asset chosen' } }))
    setMessage(null)
  }

  async function save() {
    const chosen = (rows || []).filter(r => picked[r.entryId]).map(r => ({ entryId: r.entryId, assetId: picked[r.entryId].id }))
    if (!chosen.length || saving) return
    setSaving(true)
    setMessage(null)
    try {
      const d = await maestroPost<{ saved: number; list: { rows: ImportRow[] } }>('projectImportsSave', { kind, rows: chosen })
      setRows(d.list.rows)
      setPicked({})
      setMessage({ kind: 'ok', text: `Saved ${d.saved} project${d.saved === 1 ? '' : 's'}.` })
    } catch (e) {
      // Some rows were written before one failed: show the list as it is now, so only the rest are picked again.
      const list = e instanceof ApiError && e.code === 'PARTIAL' ? (e.data.list as { rows?: ImportRow[] } | undefined) : undefined
      if (list && Array.isArray(list.rows)) {
        setRows(list.rows)
        setPicked({})
      }
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : String(e) })
    } finally {
      setSaving(false)
    }
  }

  const header = (
    <>
      <Back />
      <PageHeader
        title={TITLES[kind]}
        subtitle="Projects an import left without an asset. Choose each project's asset, then Save."
        actions={<Button onClick={save} disabled={saving || !Object.keys(picked).length}>{saving ? 'Saving…' : 'Save'}</Button>}
      />
    </>
  )
  if (loadError) return <>{header}<ErrorState title="The list did not load" message={loadError} onRetry={() => setAttempt(n => n + 1)} /></>
  if (!rows) return <>{header}<Card><div className="dt__state"><Spinner /></div></Card></>

  const columns: Column<ImportRow>[] = [
    { key: 'propertyName', header: 'Property Name', sortable: true },
    {
      key: 'ticketNumber',
      header: 'Project',
      sortable: true,
      value: r => r.ticketNumber || r.title,
      render: r => <Link to={`/properties/${encodeURIComponent(r.propertyId)}/${FORMS[kind]}/${encodeURIComponent(r.entryId)}`}>{[r.ticketNumber, r.title].filter(Boolean).join(' · ') || 'Open'}</Link>,
    },
    {
      key: 'asset',
      header: 'Asset',
      value: r => picked[r.entryId]?.label || '',
      render: r => {
        const p = picked[r.entryId]
        return (
          <span className="pi-asset">
            {p ? <span>{p.label}{p.suggested ? ' (matched)' : ''}</span> : <span className="muted">None selected</span>}
            <Button size="sm" variant="secondary" onClick={() => void choose(r)}>{p ? 'Change' : 'Choose asset'}</Button>
            {p && <Button size="sm" variant="secondary" onClick={() => setPicked(x => { const n = { ...x }; delete n[r.entryId]; return n })}>Clear</Button>}
          </span>
        )
      },
    },
    { key: 'assetInput', header: 'Asset Input', sortable: true },
    { key: 'description', header: 'Description', sortable: true, render: r => r.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() },
  ]

  return (
    <>
      {header}
      {message && <p className={message.kind === 'ok' ? 'stl-ok' : 'stl-error'} role="status">{message.text}</p>}
      <Card>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={r => r.entryId}
          filterable
          filterPlaceholder="Filter projects"
          emptyTitle="Nothing to map"
          emptyMessage="Every imported project has an asset."
          caption={TITLES[kind]}
        />
      </Card>
    </>
  )
}
