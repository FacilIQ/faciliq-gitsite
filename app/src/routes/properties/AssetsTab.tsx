import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import useMaestro from '../../lib/useMaestro'
import { Button, EmptyState, ErrorState, Modal, Spinner, TextInput } from '../../ui'
import {
  addAsset, addBuilding, archiveBuilding, changeCategory, defaultAssetsList, deleteBuilding, hideAsset, moveProperty,
  removeBuildingCheck, renameAsset, unitHierarchy,
  type AssetTree, type DefaultAsset, type TreeAsset, type TreeGroup, type UnitNode,
} from './assetsApi'

/*
 * Assets & buildings (opened from Summary > Property Actions; classic has no tab for it): the asset tree of the classic Property Summary and its Property Actions
 * (Edit Property Assets, Add New Building, Mark as ... Property, Move Property to New UNIT).
 * The Maestro decides who sees the tree and who may manage it (the classic page's rules); the
 * writes go to the classic endpoints with the classic parameters.
 */

const CATEGORIES = [
  { value: 'current', label: 'Mark as Current Property' },
  { value: 'acquisition', label: 'Mark as Acquisition Property' },
  { value: 'disposition', label: 'Mark as Disposition Property' },
  { value: 'deadDeal', label: 'Mark as Dead Deal Property' },
]

// Rename and remove are stored when the classic endpoint finishes, just after it answers (the
// classic page waits 3 s before it reloads); read the tree back after the same pause.
const settle = () => new Promise(resolve => setTimeout(resolve, 3000))

type Dialog =
  | { kind: 'rename'; asset: TreeAsset }
  | { kind: 'hide'; asset: TreeAsset }
  | { kind: 'add'; group: TreeGroup; section: string; locationName: string }
  | { kind: 'building' }
  | { kind: 'removeBuilding'; group: TreeGroup }
  | { kind: 'category'; value: string; label: string }
  | { kind: 'move' }

export default function AssetsTab({ recordId, onChanged }: { recordId: string; onChanged: () => void }) {
  const { data, error, loading, reload } = useMaestro<AssetTree>('assetTree', { recordId })
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [notice, setNotice] = useState('')
  // Opened from Summary > Property Actions: start what was picked, once per visit.
  const location = useLocation()
  const asked = (location.state as { assetAction?: string } | null)?.assetAction
  const started = useRef('')
  useEffect(() => {
    if (!asked || !data?.canManage || !data.tree || started.current === location.key) return
    started.current = location.key
    const category = CATEGORIES.find(c => c.value === asked)
    if (category) setDialog({ kind: 'category', ...category })
    else if (asked === 'building' || asked === 'move') setDialog({ kind: asked })
    else if (asked === 'edit') {
      setEditing(true)
      setOpen(new Set(data.tree.groups.flatMap(g => [g.group, ...g.locations.flatMap(l => l.sections.map(s => `${g.group}|${l.location ?? ''}|${s.section}`))])))
    }
  }, [asked, data, location.key])

  if (loading && !data) return <div className="tabpad"><div className="dt__state"><Spinner /></div></div>
  if (error) return <div className="tabpad"><ErrorState title="Assets did not load" message={error.message} onRetry={reload} /></div>
  if (!data) return null
  if (!data.canView || !data.tree) {
    return <div className="tabpad"><EmptyState icon="building" title="No property summary" message="Your profile does not show the property summary for this property." /></div>
  }

  const groups = data.tree.groups
  const toggle = (key: string) => {
    const next = new Set(open)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setOpen(next)
  }
  const allKeys = groups.flatMap(g => [g.group, ...g.locations.flatMap(l => l.sections.map(s => `${g.group}|${l.location ?? ''}|${s.section}`))])
  const done = (message: string) => {
    setDialog(null)
    setNotice(message)
    reload()
    onChanged()
  }

  return (
    <div className="tabpad assets">
      <div className="assets__bar">
        <div className="assets__facts">
          {data.category && <span><span className="assets__label">Category</span> {data.category.label}</span>}
          {data.unit && <span><span className="assets__label">Unit</span> {data.unit.name}</span>}
        </div>
        <div className="assets__tools">
          <Button size="sm" variant="ghost" onClick={() => setOpen(new Set(allKeys))}>Expand all</Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(new Set())}>Collapse all</Button>
          {data.canManage && (
            <>
              <Button size="sm" variant={editing ? 'primary' : 'secondary'} aria-pressed={editing} onClick={() => {
                setEditing(!editing)
                if (!editing) setOpen(new Set(allKeys))
              }}>{editing ? 'Done editing' : 'Edit property assets'}</Button>
              <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'building' })}>Add new building</Button>
              <PropertyActions current={data.category?.value || ''} onPick={a => setDialog(a)} />
            </>
          )}
        </div>
      </div>

      {notice && <div className="banner banner--good" role="status">{notice}</div>}

      {groups.length === 0 ? (
        <EmptyState icon="building" title="No assets" message="This property has no assets yet." />
      ) : groups.map((g, gi) => (
        <section key={g.group + g.buildingId} className="assets__group">
          <div className="assets__grouphead">
            <button type="button" className="assets__toggle" aria-expanded={open.has(g.group)} onClick={() => toggle(g.group)}>
              <span className="assets__caret" aria-hidden="true" />{g.group}
              <span className="assets__count">{g.locations.reduce((n, l) => n + l.sections.reduce((k, s) => k + s.assets.length, 0), 0)}</span>
            </button>
            {editing && gi > 0 && g.buildingId !== 'none' && (
              <span className="assets__groupactions">
                <Link className="btn btn--ghost btn--sm" to={`/properties/${encodeURIComponent(recordId)}/buildings/${encodeURIComponent(g.buildingId)}`}>View {g.group} info</Link>
                <Button size="sm" variant="danger" onClick={() => setDialog({ kind: 'removeBuilding', group: g })}>Remove {g.group}</Button>
              </span>
            )}
          </div>
          {open.has(g.group) && g.locations.map(l => (
            <div key={l.location ?? ''} className="assets__location">
              {l.location && <h4 className="assets__locname">{l.location}</h4>}
              {l.sections.map(s => {
                const key = `${g.group}|${l.location ?? ''}|${s.section}`
                return (
                  <div key={key} className="assets__section">
                    <div className="assets__sectionhead">
                      <button type="button" className="assets__toggle assets__toggle--section" aria-expanded={open.has(key)} onClick={() => toggle(key)}>
                        <span className="assets__caret" aria-hidden="true" />{s.section}
                        <span className="assets__count">{s.assets.length}</span>
                      </button>
                      {editing && (
                        <Button size="sm" variant="secondary" onClick={() => setDialog({
                          kind: 'add', group: g, section: s.section,
                          // Classic: the section's location, or for General Property its real location.
                          locationName: l.location || l.realLocation || '',
                        })}>+ Add asset to {s.section}</Button>
                      )}
                    </div>
                    {open.has(key) && (
                      <ul className="assets__list">
                        {s.assets.map(a => (
                          <li key={a.assetId} className="assets__item">
                            <Link to={`/properties/${encodeURIComponent(recordId)}/assets/${encodeURIComponent(a.assetId)}`}>{a.asset}</Link>
                            {a.asset !== a.assetName && <span className="assets__sub">{a.assetName}</span>}
                            {editing && (
                              <span className="assets__itemactions">
                                <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'rename', asset: a })}>Rename</Button>
                                <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'hide', asset: a })}>Remove</Button>
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </section>
      ))}

      {dialog && (
        <ActionDialog
          dialog={dialog}
          propertyId={recordId}
          unitId={data.unit?.id || ''}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
    </div>
  )
}

function PropertyActions({ current, onPick }: { current: string; onPick: (d: Dialog) => void }) {
  const [shown, setShown] = useState(false)
  return (
    <span className="assets__menu">
      <Button size="sm" variant="secondary" aria-haspopup="menu" aria-expanded={shown} onClick={() => setShown(!shown)}>Property actions</Button>
      {shown && (
        <ul className="assets__menulist" role="menu" onMouseLeave={() => setShown(false)}>
          {CATEGORIES.map(c => (
            <li key={c.value} role="none">
              <button type="button" role="menuitem" disabled={c.value === current} onClick={() => { setShown(false); onPick({ kind: 'category', ...c }) }}>{c.label}</button>
            </li>
          ))}
          <li role="none">
            <button type="button" role="menuitem" onClick={() => { setShown(false); onPick({ kind: 'move' }) }}>Move property to new unit</button>
          </li>
        </ul>
      )}
    </span>
  )
}

function ActionDialog({ dialog, propertyId, unitId, onClose, onDone }: {
  dialog: Dialog
  propertyId: string
  unitId: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [name, setName] = useState(dialog.kind === 'rename' ? dialog.asset.asset : '')

  async function run(fn: () => Promise<string>) {
    setBusy(true)
    setErr('')
    try {
      onDone(await fn())
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const foot = (label: string, fn: () => Promise<string>, variant: 'primary' | 'danger' = 'primary', disabled = false) => (
    <>
      <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
      <Button variant={variant} loading={busy} disabled={disabled} onClick={() => run(fn)}>{label}</Button>
    </>
  )
  const errLine = err ? <p className="banner banner--alert" role="alert">{err}</p> : null

  switch (dialog.kind) {
    case 'rename':
      return (
        <Modal open title="Rename asset" onClose={onClose} footer={foot('Save', async () => {
          await renameAsset(propertyId, dialog.asset.assetId, name.trim())
          await settle()
          return `Renamed to ${name.trim()}.`
        }, 'primary', !name.trim())}>
          {errLine}
          <TextInput label="Display name" value={name} onChange={setName} placeholder="New asset name" />
        </Modal>
      )
    case 'hide':
      return (
        <Modal open title="Remove asset" onClose={onClose} footer={foot('Remove', async () => {
          await hideAsset(propertyId, dialog.asset.assetId)
          await settle()
          return `${dialog.asset.asset} removed.`
        }, 'danger')}>
          {errLine}
          <p>Remove <strong>{dialog.asset.asset}</strong> from this building? It is hidden from the property summary; its projects stay.</p>
        </Modal>
      )
    case 'add':
      return <AddAssetDialog dialog={dialog} propertyId={propertyId} onClose={onClose} onDone={onDone} />
    case 'building':
      return (
        <Modal open title="Add new building" onClose={onClose} footer={foot('Add building', async () => {
          await addBuilding(propertyId, name.trim())
          return `${name.trim()} added. Its default assets are being added; reload in a few seconds if they are not listed yet.`
        }, 'primary', !name.trim())}>
          {errLine}
          <TextInput label="Building name" value={name} onChange={setName} />
        </Modal>
      )
    case 'removeBuilding':
      return <RemoveBuildingDialog group={dialog.group} propertyId={propertyId} onClose={onClose} onDone={onDone} />
    case 'category':
      return (
        <Modal open title="Are you sure?" onClose={onClose} footer={foot('Yes', async () => {
          await changeCategory(propertyId, dialog.value)
          return `${dialog.label.replace(/^Mark as /, 'Marked as ')}.`
        })}>
          {errLine}
          <p>Would you like to move this property to another category?</p>
          <p className="assets__sub">{dialog.label}</p>
        </Modal>
      )
    case 'move':
      return <MoveDialog propertyId={propertyId} unitId={unitId} onClose={onClose} onDone={onDone} />
  }
}

function AddAssetDialog({ dialog, propertyId, onClose, onDone }: {
  dialog: Extract<Dialog, { kind: 'add' }>
  propertyId: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [list, setList] = useState<DefaultAsset[] | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<DefaultAsset | null>(null)
  const [name, setName] = useState('')
  const [edited, setEdited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    defaultAssetsList(propertyId).then(setList, e => setLoadErr(e instanceof Error ? e.message : String(e)))
  }, [propertyId])

  const q = query.trim().toLowerCase()
  const rows = (list || []).filter(a => !q || [a.assetName, a.section, a.location].some(v => (v || '').toLowerCase().includes(q)))

  async function save() {
    if (!picked) return
    setBusy(true)
    setErr('')
    try {
      const displayName = name.trim() || picked.assetName || ''
      await addAsset({
        propertyId,
        defaultAssetId: picked.id,
        buildingId: dialog.group.buildingId === 'none' ? '' : dialog.group.buildingId,
        sectionName: dialog.section,
        locationName: dialog.locationName,
        newName: displayName,
      })
      onDone(`${displayName} added to ${dialog.section}.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <Modal open width={720} title={`Add asset to ${dialog.section}`} onClose={onClose} footer={(
      <>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!picked} onClick={save}>Add asset</Button>
      </>
    )}>
      {err && <p className="banner banner--alert" role="alert">{err}</p>}
      {loadErr ? <p className="banner banner--alert" role="alert">{loadErr}</p> : !list ? <Spinner label="Loading assets" /> : (
        <>
          <TextInput label="Search" type="search" value={query} onChange={setQuery} placeholder="Search by name, section, or location" />
          <div className="assets__pick" role="radiogroup" aria-label="Default assets">
            <table className="assets__picktable">
              <thead><tr><th aria-label="Pick" /><th>Name</th><th>Section</th><th>Location</th></tr></thead>
              <tbody>
                {rows.map(a => (
                  <tr key={a.id} className={picked?.id === a.id ? 'is-picked' : ''} onClick={() => { setPicked(a); if (!edited) setName(a.assetName) }}>
                    <td><input type="radio" name="addAssetSelect" aria-label={a.assetName} checked={picked?.id === a.id} onChange={() => { setPicked(a); if (!edited) setName(a.assetName) }} /></td>
                    <td>{a.assetName}</td>
                    <td>{a.section}</td>
                    <td>{a.location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TextInput label="Display name" value={name} onChange={v => { setName(v); setEdited(true) }} placeholder="Display name" />
        </>
      )}
    </Modal>
  )
}

function RemoveBuildingDialog({ group, propertyId, onClose, onDone }: {
  group: TreeGroup
  propertyId: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [check, setCheck] = useState<{ message: string; archive: boolean } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    removeBuildingCheck(propertyId, group.buildingId).then(setCheck, e => setErr(e instanceof Error ? e.message : String(e)))
  }, [propertyId, group.buildingId])

  async function go() {
    if (!check) return
    setBusy(true)
    setErr('')
    try {
      if (check.archive) await archiveBuilding(propertyId, group.buildingId)
      else await deleteBuilding(propertyId, group.buildingId)
      onDone(`${group.group} ${check.archive ? 'archived' : 'deleted'}.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <Modal open title={`Remove ${group.group}`} onClose={onClose} footer={(
      <>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="danger" loading={busy} disabled={!check} onClick={go}>{check?.archive ? 'Archive' : 'Yes'}</Button>
      </>
    )}>
      {err && <p className="banner banner--alert" role="alert">{err}</p>}
      {!check && !err ? <Spinner label="Checking for data" /> : check && <p>{check.message}</p>}
    </Modal>
  )
}

function MoveDialog({ propertyId, unitId, onClose, onDone }: {
  propertyId: string
  unitId: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [units, setUnits] = useState<UnitNode[] | null>(null)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<UnitNode | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    unitHierarchy().then(setUnits, e => setErr(e instanceof Error ? e.message : String(e)))
  }, [])

  // Leaf units are the choices, as on the classic picker; each shows its path.
  const leaves = useMemo(() => {
    const out: Array<{ unit: UnitNode; path: string }> = []
    const walk = (list: UnitNode[], path: string[]) => list.forEach(u => {
      const subs = u.subUnits || []
      if (subs.length) walk(subs, [...path, u.unitName])
      else out.push({ unit: u, path: path.join(' / ') })
    })
    walk(units || [], [])
    return out
  }, [units])
  const q = query.trim().toLowerCase()
  const rows = leaves.filter(r => !q || r.unit.unitName.toLowerCase().includes(q) || r.path.toLowerCase().includes(q))

  async function go() {
    if (!picked) return
    setBusy(true)
    setErr('')
    try {
      await moveProperty(propertyId, picked.unitId)
      onDone(`Property moved to ${picked.unitName}.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <Modal open width={640} title="Move property" onClose={onClose} footer={(
      <>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} disabled={!picked} onClick={go}>Move unit</Button>
      </>
    )}>
      {err && <p className="banner banner--alert" role="alert">{err}</p>}
      {!units && !err ? <Spinner label="Loading units" /> : (
        <>
          <TextInput label="Search units" type="search" value={query} onChange={setQuery} />
          <div className="assets__pick" role="radiogroup" aria-label="Units">
            {rows.map(r => (
              <label key={r.unit.unitId} className={`assets__unit${picked?.unitId === r.unit.unitId ? ' is-picked' : ''}`}>
                <input type="radio" name="unitPick" checked={picked?.unitId === r.unit.unitId} onChange={() => setPicked(r.unit)} />
                <span>{r.unit.unitName}{r.unit.unitId === unitId ? ' (current)' : ''}</span>
                {r.path && <span className="assets__sub">{r.path}</span>}
              </label>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
