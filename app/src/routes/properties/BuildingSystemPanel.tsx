import { useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import useMaestro, { ApiError } from '../../lib/useMaestro'
import { Button, Card, Checkbox, DateInput, ErrorState, Modal, Select, Spinner, TextInput } from '../../ui'
import { saveBuildingSystem, type BsField, type BuildingSystemAsset } from './buildingSystemsApi'

/*
 * Building system on an asset: the classic asset page's Edit Building System button and its Edit
 * Asset dialog. The dialog shows "Asset not applicable to this building", "Add to Building Systems"
 * and the building-system fields the asset's default asset lists (every field when it lists none).
 * Only changed values are sent; the Maestro checks them all before it writes. The asset editor
 * above re-reads after a save, so the two never hold different versions of the asset.
 */

export default function BuildingSystemPanel({ recordId, entryId, isDirty, onSaved, bare }: {
  recordId: string
  entryId: string
  isDirty: () => boolean
  onSaved: () => void
  /** In the classic layout: only the Edit Building System button (Asset Info Population row). */
  bare?: boolean
}) {
  const { data, error, loading, reload } = useMaestro<BuildingSystemAsset>('buildingSystemAsset', { recordId, entryId })
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeWarn, setNoticeWarn] = useState(false)

  if (loading && !data) return <Card title="Building system"><div className="dt__state"><Spinner /></div></Card>
  if (error) return <Card title="Building system"><ErrorState title="Building system did not load" message={error.message} onRetry={reload} /></Card>
  if (!data) return null

  const dialog = editing && (
    <EditDialog
      recordId={recordId}
      asset={data}
      dirty={isDirty()}
      onClose={() => setEditing(false)}
      onDone={partial => {
        setEditing(false)
        setNotice(partial || 'Saved.')
        setNoticeWarn(!!partial)
        reload()
        onSaved()
      }}
    />
  )
  if (bare) {
    if (!data.canManage) return null
    return (
      <>
        {notice && <div className={`banner ${noticeWarn ? 'banner--warn' : 'banner--good'}`} role="status">{notice}</div>}
        <button type="button" className="bs-edit-asset-btn btn btn-default" onClick={() => { setNotice(''); setEditing(true) }}>Edit Building System</button>
        {dialog}
      </>
    )
  }
  const filled = data.fields.filter(f => f.value !== '')
  return (
    <Card
      title="Building system"
      actions={data.canManage ? <Button size="sm" variant="secondary" onClick={() => { setNotice(''); setEditing(true) }}>Edit building system</Button> : undefined}
    >
      {notice && <div className={`banner ${noticeWarn ? 'banner--warn' : 'banner--good'}`} role="status">{notice}</div>}
      <dl className="kv">
        <div className="kv__row">
          <dt className="kv__label">Add to building systems</dt>
          <dd className="kv__value">{data.addToBuildingSystems ? 'Yes' : 'No'}</dd>
        </div>
        <div className="kv__row">
          <dt className="kv__label">Asset not applicable to this building</dt>
          <dd className="kv__value">{data.hideAsset ? 'Yes' : 'No'}</dd>
        </div>
        {filled.map(f => (
          <div key={f.key} className="kv__row">
            <dt className="kv__label">{f.label}</dt>
            <dd className="kv__value">{shown(f)}</dd>
          </div>
        ))}
      </dl>
      {filled.length === 0 && <p className="assets__sub">No building system details filled in yet.</p>}
      {editing && (
        <EditDialog
          recordId={recordId}
          asset={data}
          dirty={isDirty()}
          onClose={() => setEditing(false)}
          onDone={partial => {
            setEditing(false)
            setNotice(partial || 'Saved.')
            setNoticeWarn(!!partial)
            reload()
            onSaved()
          }}
        />
      )}
    </Card>
  )
}

function shown(f: BsField): string {
  if (f.kind === 'select') return f.options?.find(o => o.value === f.value)?.label ?? ''
  return f.value
}

function EditDialog({ recordId, asset, dirty, onClose, onDone }: {
  recordId: string
  asset: BuildingSystemAsset
  dirty: boolean
  onClose: () => void
  /** `partial`: some values were saved and some not (shown as is; the dialog does not resend). */
  onDone: (partial?: string) => void
}) {
  const [hide, setHide] = useState(asset.hideAsset)
  const [add, setAdd] = useState(asset.addToBuildingSystems)
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(asset.fields.map(f => [f.key, f.value])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const stale = useStale()

  const changes = (): Record<string, string | boolean> => {
    const out: Record<string, string | boolean> = {}
    if (hide !== asset.hideAsset) out.hideAsset = hide
    if (add !== asset.addToBuildingSystems) out.addToBuildingSystems = add
    asset.fields.forEach(f => {
      if ((values[f.key] ?? '') !== f.value) out[f.key] = values[f.key] ?? ''
    })
    return out
  }

  async function save() {
    const body = changes()
    if (Object.keys(body).length === 0) {
      onClose()
      return
    }
    setBusy(true)
    setErr('')
    try {
      const loaded: Record<string, unknown> = { hideAsset: asset.hideAsset, addToBuildingSystems: asset.addToBuildingSystems }
      asset.fields.forEach(f => (loaded[f.key] = f.value))
      await saveBuildingSystem(recordId, asset.assetId, body, stale.seen(Object.fromEntries(Object.keys(body).map(k => [k, loaded[k]]))))
      onDone()
    } catch (e) {
      if (e instanceof ApiError && e.code === 'PARTIAL') return onDone(e.message)
      const changed = stale.caught(e, (key, now) => {
        const f = asset.fields.find(x => x.key === key)
        const show = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : blankText(f ? shown({ ...f, value: String(v ?? '') }) : v))
        return {
          label: key === 'hideAsset' ? 'Asset not applicable to this building' : key === 'addToBuildingSystems' ? 'Add to Building Systems' : f?.label || key,
          mine: show(body[key]),
          theirs: show(now),
          use: () => (key === 'hideAsset' ? setHide(!!now) : key === 'addToBuildingSystems' ? setAdd(!!now) : setValues(v => ({ ...v, [key]: String(now ?? '') }))),
        }
      })
      setErr(changed || (e instanceof Error ? e.message : String(e)))
      setBusy(false)
    }
  }

  const set = (key: string) => (v: string) => setValues(prev => ({ ...prev, [key]: v }))

  return (
    <Modal
      open
      title="Edit asset"
      width={560}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={dirty} onClick={save}>Save</Button>
        </>
      }
    >
      {dirty && <p className="banner banner--alert" role="alert">Save or cancel your changes to the asset first; this dialog saves the asset on its own.</p>}
      {err && <p className="banner banner--alert" role="alert">{err}</p>}
      {stale.choices(() => setErr(''))}
      {!asset.hasDefaultAsset && <p className="assets__sub">This asset has no default asset, so every building system field is offered.</p>}
      <div className="bsys__flags">
        <Checkbox label="Asset not applicable to this building" checked={hide} onChange={setHide} />
        <Checkbox label="Add to Building Systems" checked={add} onChange={setAdd} />
      </div>
      <fieldset className="bsys__fields" disabled={hide}>
        <legend className="sr-only">Building system fields</legend>
        {asset.fields.map(f => {
          const v = values[f.key] ?? ''
          if (f.kind === 'select') {
            return <Select key={f.key} label={f.label} value={v} onChange={set(f.key)} options={[{ value: '', label: '' }, ...(f.options || [])]} disabled={hide} />
          }
          if (f.kind === 'date') return <DateInput key={f.key} label={f.label} value={v} onChange={set(f.key)} disabled={hide} />
          if (f.kind === 'number') {
            return <TextInput key={f.key} label={f.label} value={v} onChange={set(f.key)} disabled={hide} />
          }
          return <TextInput key={f.key} label={f.label} type={f.kind === 'tel' ? 'tel' : 'text'} value={v} onChange={set(f.key)} disabled={hide} />
        })}
      </fieldset>
    </Modal>
  )
}
