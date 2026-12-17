import { useEffect, useMemo, useRef, useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BASENAME } from '../../lib/base'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { ApiError, maestroGet, maestroPost, useMaestro } from '../../lib/useMaestro'
import { Button, Card, Checkbox, DataTable, EmptyState, ErrorState, Modal, PageHeader, Spinner, type Column } from '../../ui'
import { useSession } from '../../session'
import { sanitize } from '../../ported/other-reports/links'
import { setSafeHtml } from '../../lib/safeHtml'
import { Back, Gate, classicUrl, useCatalog } from './SettingsPages'
import { FlowDiagramModal, diagramSources } from './FlowDiagram'
import './approvalFlow.css'
import './settingsLists.css'

/*
 * Settings items with a list on classic (Top Level Admins and supers; the Maestro gates every call):
 *  - GL Codes: Capex / R&M GL code per Default Asset, grouped by section (`glCodes`, `glCodesSave`:
 *    only changed rows are sent and written). R&M GL Code is shown to supers only, as the classic page.
 *  - Property Types: list, add, rename, delete an unused type (`propertyTypes`, `propertyTypeSave`,
 *    `propertyTypeDelete`). A type in use is deleted on classic.
 *  - Ownership Entities: list + the entity's Name (`ownershipEntities`, `ownershipEntity`,
 *    `ownershipEntitySave`), Owned properties included. Classic has no add control for an entity.
 *  - Approval Flow (Details): the classic page's markup (`approvalFlow`), read-only; its diagrams open in FlowDiagram.
 */

function errText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Request failed.'
}

function useClassicLink(id: string, label = 'Open in classic') {
  const catalog = useCatalog()
  const path = catalog.data?.items.find(i => i.id === id)?.classic || ''
  return path ? <a href={classicUrl(path)} target="_blank" rel="noopener noreferrer">{label}</a> : null
}

function Loading({ title }: { title: string }) {
  return (<><Back /><PageHeader title={title} /><Card><div className="dt__state"><Spinner /></div></Card></>)
}

// ------------------------------------------------------------------ GL Codes

interface GlRow { id: string; name: string; glCode: string; rmGlCode?: string }
interface GlData { keys: string[]; maxLength: number; sections: Array<{ section: string; rows: GlRow[] }> }

const GL_LABELS: Record<string, string> = { glCode: 'Capex GL Code', rmGlCode: 'R&M GL Code' }

export function GlCodesPage() {
  return <Gate title="GL Codes"><GlCodes /></Gate>
}

function GlCodes() {
  const { data, error, loading, reload } = useMaestro<GlData>('glCodes')
  const { session } = useSession()
  const isSuper = !!session?.isSuper
  const [shown, setShown] = useState<GlData | null>(null)
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({})
  const stale = useStale()
  const [filter, setFilter] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { if (data) setShown(data) }, [data])

  const stored = useMemo(() => {
    const m: Record<string, GlRow> = {}
    shown?.sections.forEach(s => s.rows.forEach(r => (m[r.id] = r)))
    return m
  }, [shown])
  const changes = useMemo(() => {
    const out: Record<string, Record<string, string>> = {}
    Object.keys(edits).forEach(id => {
      Object.keys(edits[id]).forEach(k => {
        const v = edits[id][k]
        if (v.trim() !== String((stored[id] as unknown as Record<string, string>)?.[k] ?? '')) (out[id] ||= {})[k] = v
      })
    })
    return out
  }, [edits, stored])
  const changedCount = Object.keys(changes).length

  if (error) return (<><Back /><PageHeader title="GL Codes" /><ErrorState title="GL codes did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !shown) return <Loading title="GL Codes" />

  const q = filter.trim().toLowerCase()
  const value = (r: GlRow, k: string) => edits[r.id]?.[k] ?? String((r as unknown as Record<string, string>)[k] ?? '')
  const setValue = (id: string, k: string, v: string) => {
    setMsg(null)
    setEdits(prev => ({ ...prev, [id]: { ...(prev[id] || {}), [k]: v } }))
  }
  const save = () => {
    const cell = (id: string, k: string) => String((stored[id] as unknown as Record<string, string>)?.[k] ?? '')
    const loaded: Record<string, unknown> = {}
    Object.keys(changes).forEach(id => Object.keys(changes[id]).forEach(k => (loaded[id + '.' + k] = cell(id, k))))
    setSaving(true)
    setMsg(null)
    maestroPost<{ changed: number; list: GlData }>('glCodesSave', { values: changes, seen: stale.seen(loaded) })
      .then(d => {
        stale.reset()
        setShown(d.list)
        setEdits({})
        setMsg({ ok: true, text: `Saved ${d.changed} row${d.changed === 1 ? '' : 's'}.` })
      })
      .catch(e => {
        const changed = stale.caught(e, (key, now) => {
          const at = key.lastIndexOf('.')
          const id = key.slice(0, at)
          const k = key.slice(at + 1)
          return {
            label: `${stored[id]?.name || 'GL code'}${k === 'rmGlCode' ? ' (R&M)' : ''}`,
            mine: blankText(changes[id]?.[k]),
            theirs: blankText(now),
            use: () => setEdits(prev => ({ ...prev, [id]: { ...(prev[id] || {}), [k]: String(now ?? '') } })),
          }
        })
        setMsg({ ok: false, text: changed || errText(e) })
      })
      .finally(() => setSaving(false))
  }

  return (
    <>
      <Back />
      <PageHeader
        title="GL Codes"
        subtitle="GL codes on each default asset, organization-wide."
        actions={<>
          {/* Supers see R&M GL codes and edit default assets themselves (classic shows others only the Capex GL code). */}
          {isSuper && <Link className="btn btn--secondary" to="/settings/default-assets/new">+ Default asset</Link>}
          <Button loading={saving} disabled={!changedCount} onClick={save}>Save{changedCount ? ` (${changedCount})` : ''}</Button>
        </>}
      />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      <Card flush>
        <div className="stl-bar">
          <input className="input" type="search" placeholder="Filter assets or sections" value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter assets" />
          {!shown.keys.includes('rmGlCode') && <span className="muted">R&amp;M GL codes are not shown to you on the classic page either.</span>}
        </div>
        <div className="stl-scroll">
          <table className="dt__table stl-table">
            <thead>
              <tr><th>Asset name</th>{shown.keys.map(k => <th key={k}>{GL_LABELS[k] || k}</th>)}</tr>
            </thead>
            <tbody>
              {shown.sections.map(s => {
                const rows = q ? s.rows.filter(r => r.name.toLowerCase().includes(q) || s.section.toLowerCase().includes(q)) : s.rows
                if (!rows.length) return null
                return [
                  <tr key={'h' + s.section} className="stl-group"><td colSpan={shown.keys.length + 1}>{s.section || '(no section)'}</td></tr>,
                  ...rows.map(r => (
                    <tr key={r.id} className={changes[r.id] ? 'stl-changed' : undefined}>
                      <td>{isSuper ? <Link to={'/settings/default-assets/' + encodeURIComponent(r.id)}>{r.name || '[no data]'}</Link> : r.name}</td>
                      {shown.keys.map(k => (
                        <td key={k}>
                          <input
                            className="input stl-code"
                            value={value(r, k)}
                            maxLength={shown.maxLength}
                            aria-label={`${GL_LABELS[k] || k} for ${r.name}`}
                            onChange={e => setValue(r.id, k, e.target.value)}
                          />
                        </td>
                      ))}
                    </tr>
                  )),
                ]
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

// ------------------------------------------------------------------ Building System Fields

interface BsfRow { id: string; name: string; addToBuildingSystems: boolean; selected: string[] }
interface BsfData { fields: Array<{ key: string; label: string }>; sections: Array<{ section: string; rows: BsfRow[] }> }

export function BuildingSystemFieldsPage() {
  const { session } = useSession()
  return (
    <Gate title="Building System Fields">
      {session?.isSuper ? <BuildingSystemFields /> : (
        <><Back /><PageHeader title="Building System Fields" /><Card><EmptyState icon="shield" title="Not available" message="Building system fields are for supers, as on the classic Default Asset page." /></Card></>
      )}
    </Gate>
  )
}

function BuildingSystemFields() {
  const { data, error, loading, reload } = useMaestro<BsfData>('buildingSystemFields')
  const [shown, setShown] = useState<BsfData | null>(null)
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<{ row: BsfRow; picked: string[]; add: boolean } | null>(null)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [dlgError, setDlgError] = useState('')
  const stale = useStale()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [params] = useSearchParams()
  const wanted = params.get('asset')
  const autoOpened = useRef(false)
  useEffect(() => { if (data) setShown(data) }, [data])
  // Opened from a default asset's page (?asset=<entry id>): that asset's picker, once.
  useEffect(() => {
    if (!shown || !wanted || autoOpened.current) return
    const row = shown.sections.flatMap(x => x.rows).find(r => r.id === wanted)
    if (!row) return
    autoOpened.current = true
    const labels = new Set(shown.fields.map(f => f.key))
    setEditing({ row, picked: row.selected.filter(k => labels.has(k)), add: row.addToBuildingSystems })
  }, [shown, wanted])

  if (error) return (<><Back /><PageHeader title="Building System Fields" /><ErrorState title="Building system fields did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !shown) return <Loading title="Building System Fields" />

  const labelOf: Record<string, string> = {}
  shown.fields.forEach(f => (labelOf[f.key] = f.label))
  const q = filter.trim().toLowerCase()
  const summary = (r: BsfRow) => {
    const known = r.selected.filter(k => labelOf[k])
    return known.length ? known.map(k => labelOf[k]).join(', ') : <span className="muted">All fields</span>
  }
  const open = (r: BsfRow) => {
    stale.reset()
    setMsg(null)
    setDlgError('')
    setSearch('')
    setEditing({ row: r, picked: r.selected.filter(k => labelOf[k]), add: r.addToBuildingSystems })
  }
  const toggle = (key: string, on: boolean) => editing && setEditing({ ...editing, picked: on ? [...editing.picked, key] : editing.picked.filter(k => k !== key) })
  const save = () => {
    if (!editing) return
    setSaving(true)
    setDlgError('')
    maestroPost<{ changed: boolean; row: BsfRow }>('buildingSystemFieldsSave', { entryId: editing.row.id, fields: editing.picked, addToBuildingSystems: editing.add, seen: stale.seen({ fields: editing.row.selected, addToBuildingSystems: editing.row.addToBuildingSystems }) })
      .then(d => {
        setShown(prev => prev && ({ ...prev, sections: prev.sections.map(s => ({ ...s, rows: s.rows.map(r => (r.id === d.row.id ? d.row : r)) })) }))
        setMsg({ ok: true, text: d.changed ? `Saved ${d.row.name}.` : 'Nothing changed.' })
        setEditing(null)
      })
      .catch(e => {
        // Part of the save was kept: show the row as stored and close (a resend is not needed).
        const row = e instanceof ApiError && e.code === 'PARTIAL' ? (e.data.row as BsfRow | undefined) : undefined
        if (!row) {
          const names = (v: unknown) => (Array.isArray(v) && v.length ? v.map(k => labelOf[String(k)] || String(k)).join(', ') : 'All fields')
          const changed = stale.caught(e, (key, now) => key === 'fields'
            ? { label: 'Building system fields', mine: names(editing.picked), theirs: names(now), use: () => setEditing(x => x && ({ ...x, picked: (now as string[] || []).filter(k => labelOf[k]) })) }
            : { label: 'Add to building systems', mine: editing.add ? 'Yes' : 'No', theirs: now ? 'Yes' : 'No', use: () => setEditing(x => x && ({ ...x, add: !!now })) })
          return setDlgError(changed || errText(e))
        }
        setShown(prev => prev && ({ ...prev, sections: prev.sections.map(s => ({ ...s, rows: s.rows.map(r => (r.id === row.id ? row : r)) })) }))
        setMsg({ ok: false, text: e.message })
        setEditing(null)
      })
      .finally(() => setSaving(false))
  }
  const sq = search.trim().toLowerCase()

  return (
    <>
      <Back />
      <PageHeader title="Building System Fields" subtitle="Which building-system fields each default asset's assets list in the Edit building system dialog, organization-wide. No fields picked lists every field." />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      <Card flush>
        <div className="stl-bar">
          <input className="input" type="search" placeholder="Filter assets or sections" value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter assets" />
        </div>
        <div className="stl-scroll">
          <table className="dt__table stl-table">
            <thead>
              <tr><th>Asset name</th><th>Add to building systems</th><th>Building system fields</th><th><span className="sr-only">Edit</span></th></tr>
            </thead>
            <tbody>
              {shown.sections.map(s => {
                const rows = q ? s.rows.filter(r => r.name.toLowerCase().includes(q) || s.section.toLowerCase().includes(q)) : s.rows
                if (!rows.length) return null
                return [
                  <tr key={'h' + s.section} className="stl-group"><td colSpan={4}>{s.section || '(no section)'}</td></tr>,
                  ...rows.map(r => (
                    <tr key={r.id}>
                      <td>{r.name}</td>
                      <td>{r.addToBuildingSystems ? 'Yes' : 'No'}</td>
                      <td className="bsf-summary">{summary(r)}</td>
                      <td className="stl-actions"><Button size="sm" variant="secondary" onClick={() => open(r)} aria-label={`Edit building system fields for ${r.name}`}>Edit</Button></td>
                    </tr>
                  )),
                ]
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal
        open={!!editing}
        width={560}
        title={editing ? `Building system fields: ${editing.row.name}` : ''}
        onClose={() => !saving && setEditing(null)}
        footer={<><Button variant="secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}
      >
        {editing && (
          <div className="stl-form">
            <Checkbox checked={editing.add} onChange={v => setEditing({ ...editing, add: v })} label="Add to building systems" />
            <input className="input" type="search" placeholder="Search fields" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search fields" />
            <div className="bsf-list" role="group" aria-label="Building system fields">
              {shown.fields.filter(f => !sq || f.label.toLowerCase().includes(sq)).map(f => (
                <label key={f.key} className="stl-check bsf-item">
                  <input type="checkbox" checked={editing.picked.includes(f.key)} onChange={e => toggle(f.key, e.target.checked)} />
                  {f.label}
                </label>
              ))}
            </div>
            <p className="muted">{editing.picked.length ? `${editing.picked.length} picked.` : 'None picked: the dialog lists every field.'}</p>
            {dlgError && <p className="stl-error" role="alert">{dlgError}</p>}
            {stale.choices(() => setDlgError(''))}
          </div>
        )}
      </Modal>
    </>
  )
}

// ------------------------------------------------------------------ Property Types

interface TypeRow { id: string; name: string; properties: number; defaultAssets: number }

export function PropertyTypesPage() {
  return <Gate title="Property Types"><PropertyTypes /></Gate>
}

function PropertyTypes() {
  const { data, error, loading, reload } = useMaestro<{ rows: TypeRow[] }>('propertyTypes')
  const [rows, setRows] = useState<TypeRow[] | null>(null)
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const editRef = useRef<HTMLInputElement>(null)
  const editingId = editing?.id || ''
  // Focus the rename box when it opens (autoFocus does not fire on a re-rendered row).
  useEffect(() => { if (editingId) editRef.current?.focus() }, [editingId])
  const stale = useStale()
  const [adding, setAdding] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const classic = useClassicLink('propertyTypes')
  useEffect(() => { if (data) setRows(data.rows) }, [data])

  if (error) return (<><Back /><PageHeader title="Property Types" /><ErrorState title="Property types did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !rows) return <Loading title="Property Types" />

  const run = (key: string, p: Promise<{ rows: TypeRow[] }>, done: string) => {
    setBusy(key)
    setMsg(null)
    p.then(d => { setRows(d.rows); setMsg({ ok: true, text: done }) })
      .catch(e => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(''))
  }
  const add = () => run('add', maestroPost<{ list: { rows: TypeRow[] } }>('propertyTypeSave', { values: { ptName: adding } }).then(d => { setAdding(''); return d.list }), 'Added.')
  const rename = () => editing && run('edit', maestroPost<{ list: { rows: TypeRow[] } }>('propertyTypeSave', { entryId: editing.id, values: { ptName: editing.name }, seen: stale.seen({ ptName: rows.find(r => r.id === editing.id)?.name ?? '' }) })
    .then(d => { stale.reset(); setEditing(null); return d.list })
    .catch(e => {
      const changed = stale.caught(e, (_key, now) => ({ label: 'Name', mine: editing.name, theirs: blankText(now), use: () => setEditing({ id: editing.id, name: String(now ?? '') }) }))
      throw changed ? new Error(changed) : e
    }), 'Saved.')
  const remove = (r: TypeRow) => {
    if (!window.confirm(`Delete the property type "${r.name}"?`)) return
    run('del' + r.id, maestroPost<{ rows: TypeRow[] }>('propertyTypeDelete', { entryId: r.id }), 'Deleted.')
  }

  const columns: Column<TypeRow>[] = [
    {
      key: 'name', header: 'Name', sortable: true,
      render: r => editing?.id === r.id ? (
        <form className="stl-inline" onSubmit={e => { e.preventDefault(); rename() }}>
          <input className="input" value={editing.name} onChange={e => setEditing({ id: r.id, name: e.target.value })} aria-label="Property type name" ref={editRef} />
          <Button size="sm" type="submit" loading={busy === 'edit'}>Save</Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(null)}>Cancel</Button>
        </form>
      ) : r.name,
    },
    { key: 'properties', header: 'Properties', sortable: true, align: 'right' },
    { key: 'defaultAssets', header: 'Default assets', sortable: true, align: 'right' },
    {
      key: 'actions', header: '', value: () => '',
      render: r => {
        const used = r.properties + r.defaultAssets > 0
        return (
          <span className="stl-actions">
            <Button size="sm" variant="secondary" onClick={() => { setMsg(null); setEditing({ id: r.id, name: r.name }) }}>Rename</Button>
            <Button size="sm" variant="danger" disabled={used} loading={busy === 'del' + r.id} title={used ? 'In use: delete it on the classic page' : undefined} onClick={() => remove(r)}>Delete</Button>
          </span>
        )
      },
    },
  ]

  return (
    <>
      <Back />
      <PageHeader title="Property Types" subtitle="The organization's property types. Each property has one; default assets can apply to some." />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      <Card>
        <form className="stl-inline" onSubmit={e => { e.preventDefault(); add() }}>
          <input className="input" placeholder="New property type" value={adding} onChange={e => setAdding(e.target.value)} aria-label="New property type name" />
          <Button type="submit" disabled={!adding.trim()} loading={busy === 'add'}>+ Add</Button>
        </form>
      </Card>
      <Card flush>
        <DataTable columns={columns} rows={rows} rowKey={r => r.id} initialSort={{ key: 'name', dir: 'asc' }} emptyTitle="No property types" caption="Property Types" />
      </Card>
      <p className="muted">A type a property or default asset still uses can only be deleted on the classic site. {classic}</p>
    </>
  )
}

// ------------------------------------------------------------------ Ownership Entities

interface EntityRow { id: string; name: string; properties: number }

export function OwnershipEntitiesPage() {
  return <Gate title="Ownership Entities"><OwnershipEntities /></Gate>
}

function OwnershipEntities() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<{ rows: EntityRow[] }>('ownershipEntities')
  const classic = useClassicLink('ownershipEntities')
  const columns: Column<EntityRow>[] = [
    { key: 'name', header: 'Name', sortable: true },
    { key: 'properties', header: 'Owned properties', sortable: true, align: 'right' },
  ]
  return (
    <>
      <Back />
      <PageHeader title="Ownership Entities" subtitle="All ownership entities." />
      {error ? <ErrorState title="Ownership entities did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable
            columns={columns}
            rows={data?.rows || []}
            rowKey={r => r.id}
            loading={loading}
            filterable
            filterPlaceholder="Search by name"
            initialSort={{ key: 'name', dir: 'asc' }}
            onRowClick={r => navigate(`/settings/ownership-entities/${encodeURIComponent(r.id)}`)}
            emptyTitle="No ownership entities"
            caption="Ownership Entities"
          />
        </Card>
      )}
      <p className="muted">Adding an ownership entity is not available here. {classic}</p>
    </>
  )
}

interface EntityData {
  id: string
  entry: { id: string; fields: Record<string, { value: unknown; writable: boolean; label: string; options?: Array<{ value: string; label: string }> }> }
  ownedProperties: string[]
}

/** The selected ids of a relationship value as the Maestro reads it (an id, a list, or {id} rows). */
function relIds(v: unknown): string[] {
  const list = Array.isArray(v) ? v : v == null || v === '' ? [] : [v]
  return list.map(x => (x && typeof x === 'object' ? String((x as { id?: unknown; value?: unknown }).id ?? (x as { value?: unknown }).value ?? '') : String(x))).filter(Boolean)
}

/**
 * Classic's Owned properties: a checkbox for every property (classic prints each as "[no data]";
 * here the property's name), ticked when the entity owns it. Saved with its own Save.
 */
function OwnedProperties({ recordId, data, onSaved }: { recordId: string; data: EntityData; onSaved: (d: EntityData) => void }) {
  const field = data.entry.fields.ownedProperties
  const stored = useMemo(() => relIds(field?.value), [field])
  const [picked, setPicked] = useState<string[]>(stored)
  const stale = useStale()
  const [filter, setFilter] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => setPicked(stored), [stored])
  const options = useMemo(() => [...(field?.options ?? [])].map(o => ({ ...o, label: o.label.replace(/^Property Information:\s*/, '') || '[no data]' })).sort((a, b) => a.label.localeCompare(b.label)), [field])
  const shown = filter ? options.filter(o => o.label.toLowerCase().includes(filter.toLowerCase())) : options
  const changed = picked.length !== stored.length || picked.some(id => !stored.includes(id))
  if (!field) return null
  if (!field.writable || !field.options) {
    return data.ownedProperties.length
      ? <ul className="stl-list">{data.ownedProperties.map((p, i) => <li key={i}>{p.replace(/^Property Information:\s*/, '')}</li>)}</ul>
      : <p className="muted">None.</p>
  }
  const toggle = (id: string) => { setMsg(null); setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])) }
  const save = () => {
    setSaving(true)
    setMsg(null)
    maestroPost<EntityData>('ownershipEntitySave', { recordId, values: { ownedProperties: picked }, seen: stale.seen({ ownedProperties: stored }) })
      .then(d => { stale.reset(); onSaved(d); setMsg({ ok: true, text: 'Saved.' }) })
      .catch(e => {
        const names = (v: unknown) => (Array.isArray(v) ? v : []).map(id => options.find(o => o.value === String(id))?.label ?? String(id)).join(', ') || 'None'
        const changed = stale.caught(e, (_key, now) => ({ label: 'Owned properties', mine: names(picked), theirs: names(now), use: () => setPicked((Array.isArray(now) ? now : []).map(String)) }))
        setMsg({ ok: false, text: changed || errText(e) })
      })
      .finally(() => setSaving(false))
  }
  return (
    <div className="stl-form">
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      <div className="stl-inline">
        <input className="input" placeholder="Filter properties" aria-label="Filter properties" value={filter} onChange={e => setFilter(e.target.value)} />
        <Button loading={saving} disabled={!changed} onClick={save}>Save</Button>
      </div>
      <div role="group" aria-label="Owned properties" style={{ maxHeight: 420, overflowY: 'auto', marginTop: 8 }}>
        {shown.map(o => (
          <label key={o.value} style={{ display: 'block', paddingLeft: 15 }}>
            <input type="checkbox" checked={picked.includes(o.value)} onChange={() => toggle(o.value)} /> {o.label}
          </label>
        ))}
      </div>
    </div>
  )
}

export function OwnershipEntityPage() {
  const { recordId = '' } = useParams()
  return <Gate title="Ownership Entity"><OwnershipEntity key={recordId} recordId={recordId} /></Gate>
}

function OwnershipEntity({ recordId }: { recordId: string }) {
  const [data, setData] = useState<EntityData | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const stale = useStale()
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const load = () => {
    setError('')
    maestroGet<EntityData>('ownershipEntity', { recordId })
      .then(d => { setData(d); setName(String(d.entry.fields.name?.value ?? '')) })
      .catch(e => setError(errText(e)))
  }
  useEffect(load, [recordId])

  const back = <Link className="muted" to="/settings/ownership-entities">← Ownership Entities</Link>
  if (error) return (<>{back}<PageHeader title="Ownership entity" /><ErrorState title="The entity did not load" message={error} onRetry={load} /></>)
  if (!data) return (<>{back}<PageHeader title="Ownership entity" /><Card><div className="dt__state"><Spinner /></div></Card></>)

  const stored = String(data.entry.fields.name?.value ?? '')
  const writable = !!data.entry.fields.name?.writable
  const save = () => {
    setSaving(true)
    setMsg(null)
    maestroPost<EntityData>('ownershipEntitySave', { recordId, values: { name }, seen: stale.seen({ name: stored }) })
      .then(d => { stale.reset(); setData(d); setName(String(d.entry.fields.name?.value ?? '')); setMsg({ ok: true, text: 'Saved.' }) })
      .catch(e => {
        const changed = stale.caught(e, (_key, now) => ({ label: 'Name', mine: name, theirs: blankText(now), use: () => setName(String(now ?? '')) }))
        setMsg({ ok: false, text: changed || errText(e) })
      })
      .finally(() => setSaving(false))
  }

  return (
    <>
      {back}
      <PageHeader title={stored || 'Ownership entity'} />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      <Card title="Ownership entity">
        <form className="stl-form" onSubmit={e => { e.preventDefault(); save() }}>
          <label className="stl-label" htmlFor="oe-name">Name <span className="stl-req" aria-hidden="true">*</span></label>
          <div className="stl-inline">
            <input id="oe-name" className="input" value={name} required disabled={!writable} onChange={e => { setMsg(null); setName(e.target.value) }} />
            <Button type="submit" loading={saving} disabled={!writable || !name.trim() || name.trim() === stored}>Save</Button>
          </div>
          <p className="muted">Renaming does not update the entity name stored on each property until that property is saved again (classic behaves the same).</p>
        </form>
      </Card>
      <Card title={`Owned properties (${data.ownedProperties.length})`}>
        <OwnedProperties recordId={recordId} data={data} onSaved={setData} />
      </Card>
    </>
  )
}

// ------------------------------------------------------------------ Approval Flow (Details)

export function ApprovalFlowPage() {
  return <Gate title="Approval Flow (Details)"><ApprovalFlow /></Gate>
}

/**
 * Person links (`a.afm-person`, User Profiles rows) → the SPA profile editor; Unit Head links and any
 * other classic link open the classic site in a new tab; diagrams are dropped.
 */
function mountApprovalFlow(host: HTMLElement, html: string, go: (path: string) => void, openDiagram: (id: string) => void): () => void {
  setSafeHtml(host, html)
  sanitize(host)
  host.querySelectorAll('#afm-modal, .afm-src, .afm-hero h1').forEach(el => el.remove())
  host.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
    const href = a.getAttribute('href') || ''
    if (/^\s*javascript:/i.test(href)) { a.removeAttribute('href'); return }
    let id2 = ''
    try { id2 = new URL(href, 'https://spa.local').searchParams.get('_id2') || '' } catch { id2 = '' }
    if (a.classList.contains('afm-person') && /editdatarecord\.jsp/.test(href) && /^1000201___\d+_\d+$/.test(id2)) {
      const path = `/settings/user-profiles/${encodeURIComponent(id2)}`
      a.setAttribute('href', BASENAME + path)
      a.dataset.spaPath = path
      a.removeAttribute('target')
    } else if (href.startsWith('/shared/')) {
      a.setAttribute('href', CLASSIC_ORIGIN + href)
      a.target = '_blank'
      a.rel = 'noopener'
    }
  })
  const onClick = (e: MouseEvent) => {
    const open = (e.target as HTMLElement | null)?.closest?.('[data-afm-open]') as HTMLElement | null
    if (open) { e.preventDefault(); openDiagram(open.dataset.afmOpen || ''); return }
    const a = (e.target as HTMLElement | null)?.closest?.('a[data-spa-path]') as HTMLAnchorElement | null
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    go(a.dataset.spaPath || '/')
  }
  host.addEventListener('click', onClick)
  return () => { host.removeEventListener('click', onClick); host.innerHTML = '' }
}

function ApprovalFlow() {
  const navigate = useNavigate()
  const hostRef = useRef<HTMLDivElement>(null)
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [openId, setOpenId] = useState('')
  useEffect(() => {
    let live = true
    setHtml(null)
    setError('')
    maestroGet<{ html: string }>('approvalFlow').then(d => { if (live) setHtml(d.html || '') }).catch(e => { if (live) setError(errText(e)) })
    return () => { live = false }
  }, [attempt])
  useEffect(() => {
    const host = hostRef.current
    if (html === null || !host) return
    return mountApprovalFlow(host, html, p => navigate(p), id => setOpenId(id))
  }, [html, navigate])
  const sources = useMemo(() => (html ? diagramSources(html) : {}), [html])
  const opened = useMemo(() => (openId && sources[openId] ? [sources[openId]] : []), [openId, sources])
  return (
    <>
      <Back />
      <PageHeader
        title="Approval Flow (Details)"
        subtitle="Read-only: who signs each kind of work, from Unit Heads and Property Settings."
        actions={<Button variant="secondary" onClick={() => setAttempt(n => n + 1)}>Refresh</Button>}
      />
      <Card>
        {error ? <ErrorState title="The approval flow did not load" message={error} onRetry={() => setAttempt(n => n + 1)} /> : html === null ? <div className="dt__state"><Spinner /></div> : null}
        <div ref={hostRef} />
        {opened.length > 0 && <FlowDiagramModal diagrams={opened} onClose={() => setOpenId('')} />}
      </Card>
    </>
  )
}
