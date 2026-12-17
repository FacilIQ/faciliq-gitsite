import { useEffect, useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost, useMaestro } from '../../lib/useMaestro'
import { Button, Card, DataTable, EmptyState, ErrorState, Modal, PageHeader, Spinner, type Column } from '../../ui'
import { useSession } from '../../session'
import { Back, Gate, classicUrl, partialId } from './SettingsPages'
import './settingsLists.css'

/*
 * Unit Heads (classic: Implementation Settings > Hierarchy > Unit Heads; the form is for supers
 * only, so this page is too). The list (Unit head, Hierarchy level and the classic list's six
 * thresholds; New, Delete) and the edit page: the classic edit page's rows in its order, with its
 * show rules (a ticked approval shows its flow, Org Flow shows the thresholds, Final Approver the
 * sort order and minimum). Asset group approvals are shown here and edited on classic; the approval
 * workflows that use the unit head open the SPA workflow editor.
 * Maestro: unitHeads, unitHead, unitHeadSave, unitHeadDelete (supers only; it checks every value).
 */

type Kind = 'text' | 'radio' | 'select' | 'checkbox' | 'money' | 'integer' | 'multi' | 'assetGroups' | 'workflows'
interface Show { key: string; is?: string; option?: string }
interface Row { key: string | null; label: string; hint?: string; kind: Kind; option?: string; radio?: Array<{ value: string; label: string }>; showWhen?: Show[]; min?: number }
interface AssetGroup { id: string; name: string; approve: boolean; flowType: string; threshold: unknown; coThreshold: unknown; sortOrder: unknown; finalMinAmount: unknown }
interface HeadData {
  id: string
  rows: Row[]
  values: Record<string, unknown>
  options: Record<string, Record<string, string>>
  required: Record<string, boolean>
  assetGroups: AssetGroup[]
  /** Active asset groups (classic draws one block each); empty when the org has none. */
  assetGroupMeta?: AgMeta[]
  workflows: Array<{ id: string; name: string; active: boolean }>
  classicEdit: string
  classicList: string
  /** False while the server cannot write unit heads: the page is read-only. */
  writable?: boolean
}
/** Threshold cell as the classic list shows it: $1234.00. */
interface AgMeta { id: string; name: string; appliesTo: string; excludeNormalFlow: boolean; assets: string[] }
interface AgDraft { approve: boolean; flowType: '' | 'orgFlow' | 'finalApprover'; threshold: string; coThreshold: string; sortOrder: string; finalMinAmount: string }

const AG_LABELS: Record<keyof AgDraft, string> = { approve: 'approval', flowType: 'approval flow', threshold: 'threshold', coThreshold: 'change order threshold', sortOrder: 'sort order', finalMinAmount: 'minimum amount' }
const agText = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(v))
const agNum = (t: string): number | null | 'bad' => (t.trim() === '' ? null : isFinite(Number(t.trim())) ? Number(t.trim()) : 'bad')

/**
 * The classic Asset Group Approvals blocks (unit-head-asset-group-approvals), one per active group:
 * the approve box, Approval flow, then thresholds (Org Flow) or sort order and minimum (Final
 * Approver). Saved on their own (unitHeadAssetGroupsSave); groups not shown keep their settings.
 */
function AssetGroupBlocks({ entryId, data, onSaved }: { entryId: string; data: HeadData; onSaved: (d: HeadData) => void }) {
  const meta = data.assetGroupMeta ?? []
  const initial = () => {
    const out: Record<string, AgDraft> = {}
    meta.forEach(g => {
      const s = data.assetGroups.find(x => x.id === g.id)
      out[g.id] = {
        approve: !!s?.approve,
        flowType: s?.flowType === 'orgFlow' || s?.flowType === 'finalApprover' ? s.flowType : '',
        threshold: agText(s?.threshold), coThreshold: agText(s?.coThreshold), sortOrder: agText(s?.sortOrder), finalMinAmount: agText(s?.finalMinAmount),
      }
    })
    return out
  }
  const [draft, setDraft] = useState<Record<string, AgDraft>>(initial)
  const stale = useStale()
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [assetsOf, setAssetsOf] = useState<AgMeta | null>(null)
  useEffect(() => setDraft(initial()), [data])
  if (!meta.length) return null
  const base = initial()
  const dirty = meta.some(g => JSON.stringify(draft[g.id]) !== JSON.stringify(base[g.id]))
  const set = (id: string, patch: Partial<AgDraft>) => { setMsg(null); setDraft(d => ({ ...d, [id]: { ...d[id], ...patch } })) }
  const save = () => {
    const groups: Record<string, unknown> = {}
    const loaded: Record<string, unknown> = {}
    for (const g of meta) {
      const d = draft[g.id]
      const nums = { threshold: agNum(d.threshold), coThreshold: agNum(d.coThreshold), sortOrder: agNum(d.sortOrder), finalMinAmount: agNum(d.finalMinAmount) }
      if (Object.values(nums).includes('bad')) { setMsg({ ok: false, text: `${g.name}: amounts must be numbers.` }); return }
      groups[g.id] = { approve: d.approve, flowType: d.flowType || null, ...nums }
      const b = base[g.id]
      const was: Record<string, unknown> = { approve: b.approve, flowType: b.flowType || null, threshold: agNum(b.threshold), coThreshold: agNum(b.coThreshold), sortOrder: agNum(b.sortOrder), finalMinAmount: agNum(b.finalMinAmount) }
      Object.keys(was).forEach(k => (loaded[g.id + '.' + k] = was[k]))
    }
    setSaving(true)
    setMsg(null)
    maestroPost<HeadData>('unitHeadAssetGroupsSave', { entryId, groups, seen: stale.seen(loaded) })
      .then(d => { stale.reset(); onSaved(d); setMsg({ ok: true, text: 'Asset group approvals saved.' }) })
      .catch(e => {
        const changed = stale.caught(e, (key, now) => {
          const at = key.lastIndexOf('.')
          const id = key.slice(0, at)
          const k = key.slice(at + 1) as keyof AgDraft
          const show = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v === 'orgFlow' ? 'Org Flow' : v === 'finalApprover' ? 'Final Approver' : blankText(v))
          return {
            label: `${meta.find(g => g.id === id)?.name ?? 'Asset group'}: ${AG_LABELS[k]}`,
            mine: show(draft[id]?.[k]),
            theirs: show(now),
            use: () => setDraft(d => ({ ...d, [id]: { ...d[id], [k]: k === 'approve' ? !!now : agText(now) } })),
          }
        })
        setMsg({ ok: false, text: changed || errText(e) })
      })
      .finally(() => setSaving(false))
  }
  const applies = (g: AgMeta) => (g.appliesTo === 'capex' ? 'Capex' : g.appliesTo === 'rm' ? 'R&M' : 'Capex and R&M') + ' · ' + (g.excludeNormalFlow ? 'Replaces normal flow' : 'Added to normal flow')
  const input = (id: string, k: keyof AgDraft, label: string) => (
    <div className="uh-row" style={{ paddingLeft: 48 }}>
      <div className="uh-label"><label htmlFor={`ag-${id}-${k}`}>{label}</label></div>
      <div className="uh-field"><input id={`ag-${id}-${k}`} className="input" inputMode="decimal" value={String(draft[id][k])} onChange={e => set(id, { [k]: e.target.value } as Partial<AgDraft>)} /></div>
    </div>
  )
  return (
    <div className="uh-ag">
      <h3>Asset Group Approvals</h3>
      <p className="muted">Approval settings for each active asset group. A group that replaces the normal flow routes its projects only through these approvers.</p>
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      {meta.map(g => {
        const d = draft[g.id]
        return (
          <div key={g.id}>
            <div className="uh-row">
              <div className="uh-label">
                <label htmlFor={`ag-${g.id}-approve`}>{g.name} approval</label>
                <span className="muted uh-hint">{applies(g)}</span>
                <button type="button" className="linkbtn" onClick={() => setAssetsOf(g)}>View assets ({g.assets.length})</button>
              </div>
              <div className="uh-field">
                <label><input id={`ag-${g.id}-approve`} type="checkbox" checked={d.approve} onChange={e => set(g.id, { approve: e.target.checked })} /> This Unit Head has approval permissions for {g.name}</label>
              </div>
            </div>
            {d.approve && (
              <div className="uh-row" style={{ paddingLeft: 24 }}>
                <div className="uh-label"><label htmlFor={`ag-${g.id}-flow`}>{g.name} approval flow</label></div>
                <div className="uh-field">
                  <select id={`ag-${g.id}-flow`} className="input" value={d.flowType} onChange={e => set(g.id, { flowType: e.target.value as AgDraft['flowType'] })}>
                    <option value="" />
                    <option value="orgFlow">Org Flow</option>
                    <option value="finalApprover">Final Approver</option>
                  </select>
                </div>
              </div>
            )}
            {d.approve && d.flowType === 'orgFlow' && <>{input(g.id, 'threshold', `${g.name} approval threshold`)}{input(g.id, 'coThreshold', `${g.name} change order approval threshold`)}</>}
            {d.approve && d.flowType === 'finalApprover' && <>{input(g.id, 'sortOrder', `${g.name} final approver sort order`)}{input(g.id, 'finalMinAmount', `${g.name} final approver minimum amount`)}</>}
          </div>
        )
      })}
      <Button type="button" loading={saving} disabled={!dirty} onClick={save}>Save asset group approvals</Button>
      <Modal open={!!assetsOf} title={assetsOf ? `${assetsOf.name}: assets` : ''} onClose={() => setAssetsOf(null)} width={480}>
        {assetsOf && (assetsOf.assets.length ? <ul className="uh-list">{assetsOf.assets.map(a => <li key={a}>{a}</li>)}</ul> : <p className="muted">No assets in this group.</p>)}
      </Modal>
    </div>
  )
}

function moneyCell(v: string | undefined): string {
  if (v === undefined || v === '') return ''
  const n = Number(v)
  return Number.isFinite(n) ? '$' + n.toFixed(2) : v
}

interface ListRow { id: string; name: string; level: string; cells: Record<string, string> }
interface ListData { rows: ListRow[]; columns: Array<{ key: string; label: string }>; classicList: string; writable?: boolean }

const BASE = '/settings/unit-heads'

function errText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Request failed.'
}

function SupersOnly({ title, children }: { title: string; children: React.ReactNode }) {
  const { session } = useSession()
  return (
    <Gate title={title}>
      {session?.isSuper ? children : (
        <><Back /><PageHeader title={title} /><Card><EmptyState icon="shield" title="Not available" message="Unit heads are for supers, as on the classic site." /></Card></>
      )}
    </Gate>
  )
}

export function UnitHeadsPage() {
  return <SupersOnly title="Unit Heads"><UnitHeadList /></SupersOnly>
}

function UnitHeadList() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<ListData>('unitHeads')
  const [rows, setRows] = useState<ListRow[] | null>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { if (data) setRows(data.rows) }, [data])

  const remove = (r: ListRow) => {
    if (!window.confirm(`Delete the unit head "${r.name}"? Approvals that use it stop routing to it.`)) return
    setBusy(r.id)
    setMsg(null)
    maestroPost<ListData>('unitHeadDelete', { entryId: r.id })
      .then(d => { setRows(d.rows); setMsg({ ok: true, text: 'Deleted.' }) })
      .catch(e => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(''))
  }

  const columns: Column<ListRow>[] = [
    { key: 'name', header: 'Unit head', sortable: true },
    { key: 'level', header: 'Hierarchy level', sortable: true },
    ...(data?.columns || []).map(c => ({ key: c.key, header: c.label, value: (r: ListRow) => r.cells[c.key] || '', render: (r: ListRow) => moneyCell(r.cells[c.key]) })),
    ...(data?.writable === false ? [] : [{
      key: 'actions', header: '', value: () => '',
      render: (r: ListRow) => (
        <span className="stl-actions" onClick={e => e.stopPropagation()}>
          <Button size="sm" variant="danger" aria-label={`Delete ${r.name}`} loading={busy === r.id} onClick={() => remove(r)}>Delete</Button>
        </span>
      ),
    }]),
  ]

  return (
    <>
      <Back />
      <PageHeader
        title="Unit Heads"
        subtitle="The approval ladders by title: what each unit head approves, its flow, thresholds and final approver order."
        actions={data?.writable === false ? undefined : <Button onClick={() => navigate(`${BASE}/new`)}>+ New unit head</Button>}
      />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {error ? <ErrorState title="Unit heads did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable
            columns={columns}
            rows={rows || []}
            rowKey={r => r.id}
            loading={loading || !rows}
            onRowClick={r => navigate(`${BASE}/${encodeURIComponent(r.id)}`)}
            emptyTitle="No unit heads"
            caption="Unit Heads"
          />
        </Card>
      )}
      <p className="muted">
        On the classic site this list is under Implementation Settings, Hierarchy.{' '}
        {data?.classicList && <a href={classicUrl(data.classicList)} target="_blank" rel="noopener noreferrer">Open in classic</a>}
      </p>
    </>
  )
}

export function UnitHeadPage() {
  const { entryId = '' } = useParams()
  return <SupersOnly title="Unit head"><UnitHeadEdit key={entryId} entryId={entryId === 'new' ? '' : entryId} /></SupersOnly>
}

const blank = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)

function visible(row: Row, values: Record<string, unknown>, options: HeadData['options']): boolean {
  return (row.showWhen || []).every(s => {
    const v = values[s.key]
    if (s.option !== undefined) return !blank(v) && (options[s.key] || {})[String(v)] === s.option
    return (v === true ? 'true' : v === false ? 'false' : '') === s.is
  })
}

/** Text in a number box -> the value sent ('' = clear). */
function numberValue(t: string): string | number {
  const s = t.replace(/[$,\s]/g, '')
  if (s === '') return ''
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : t
}

function numberText(v: unknown): string {
  return v === null || v === undefined || v === '' ? '' : String(v)
}

function same(a: unknown, b: unknown, kind: Kind): boolean {
  if (kind === 'checkbox') return (a === true) === (b === true)
  if (blank(a) || blank(b)) return blank(a) && blank(b)
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|')
  if (kind === 'money' || kind === 'integer') return Number(a) === Number(b)
  return String(a) === String(b)
}

function money(v: unknown): string {
  if (v === null || v === undefined || v === '') return ''
  const n = Number(v)
  return isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v)
}

function UnitHeadEdit({ entryId }: { entryId: string }) {
  const navigate = useNavigate()
  const [data, setData] = useState<HeadData | null>(null)
  const [error, setError] = useState('')
  const [values, setValues] = useState<Record<string, unknown>>({})
  const stale = useStale()
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const take = (d: HeadData) => {
    setData(d)
    setValues({ ...d.values })
  }
  const load = () => {
    setError('')
    maestroGet<HeadData>('unitHead', entryId ? { entryId } : {}).then(take).catch(e => setError(errText(e)))
  }
  useEffect(load, [entryId])

  const back = <Link className="muted" to={BASE}>← Unit Heads</Link>
  const title = entryId ? 'Unit head' : 'New unit head'
  if (error) return (<>{back}<PageHeader title={title} /><ErrorState title="The unit head did not load" message={error} onRetry={load} /></>)
  if (!data) return (<>{back}<PageHeader title={title} /><Card><div className="dt__state"><Spinner /></div></Card></>)

  const readOnly = data.writable === false
  if (readOnly && !entryId) return (<>{back}<PageHeader title={title} /><Card><EmptyState icon="shield" title="Not available here yet" message="New unit heads are added on the classic page for now." /></Card></>)

  const set = (k: string, v: unknown) => { setMsg(null); setValues(prev => ({ ...prev, [k]: v })) }
  const changed: Record<string, unknown> = {}
  data.rows.forEach(r => {
    if (!r.key || r.kind === 'assetGroups' || r.kind === 'workflows') return
    const v = values[r.key]
    if (entryId ? !same(v, data.values[r.key], r.kind) : !blank(v) && !(r.kind === 'checkbox' && v === false)) changed[r.key] = v
  })
  const dirty = Object.keys(changed).length > 0
  const missing = data.rows.filter(r => r.key && r.kind !== 'checkbox' && data.required[r.key] && visible(r, values, data.options) && blank(values[r.key])).map(r => r.label)

  const save = () => {
    if (missing.length) { setMsg({ ok: false, text: 'Required: ' + missing.join(', ') }); return }
    setSaving(true)
    setMsg(null)
    maestroPost<HeadData>('unitHeadSave', { entryId, values: changed, ...(entryId ? { seen: stale.seen(Object.fromEntries(Object.keys(changed).map(k => [k, data.values[k] ?? null]))) } : {}) })
      .then(d => {
        if (!entryId) { navigate(`${BASE}/${encodeURIComponent(d.id)}`, { replace: true }); return }
        stale.reset()
        take(d)
        setMsg({ ok: true, text: 'Saved.' })
      })
      .catch(e => {
        const created = partialId(e)
        if (created && !entryId) { navigate(`${BASE}/${encodeURIComponent(created)}`, { replace: true, state: { notice: errText(e) } }); return }
        const changedNow = stale.caught(e, (key, now) => {
          const r = data.rows.find(x => x.key === key)
          const show = (v: unknown) => {
            if (typeof v === 'boolean') return r?.radio?.find(o => o.value === String(v))?.label ?? (v ? 'Yes' : 'No')
            const ids = Array.isArray(v) ? v : [v]
            return blankText(ids.map(x => (x === null || x === undefined ? '' : data.options[key]?.[String(x)] ?? String(x))).join(', '))
          }
          return { label: r?.label || key, mine: show(values[key]), theirs: show(now), use: () => setValues(prev => ({ ...prev, [key]: now })) }
        })
        setMsg({ ok: false, text: changedNow || errText(e) })
      })
      .finally(() => setSaving(false))
  }

  const field = (r: Row) => {
    const k = r.key as string
    const id = `uh-${k}`
    const v = values[k]
    switch (r.kind) {
      case 'text':
        return <input id={id} className="input" value={String(v ?? '')} maxLength={512} onChange={e => set(k, e.target.value)} />
      case 'money':
      case 'integer':
        return <input id={id} className="input stl-code" inputMode="decimal" value={typeof v === 'string' ? v : numberText(v)} onChange={e => set(k, numberValue(e.target.value))} />
      case 'checkbox':
        return <label className="stl-check"><input id={id} type="checkbox" checked={v === true} onChange={e => set(k, e.target.checked)} /> {r.option}</label>
      case 'radio':
        return (
          <span className="stl-inline" role="radiogroup" aria-labelledby={`${id}-label`}>
            {(r.radio || []).map(o => (
              <label key={o.value} className="stl-check"><input type="radio" name={id} checked={String(v) === o.value} onChange={() => set(k, o.value === 'true')} /> {o.label}</label>
            ))}
          </span>
        )
      case 'select': {
        const opts = data.options[k] || {}
        return (
          <select id={id} className="input" value={String(v ?? '')} onChange={e => set(k, e.target.value)}>
            <option value="" />
            {Object.keys(opts).map(o => <option key={o} value={o}>{opts[o]}</option>)}
          </select>
        )
      }
      case 'multi': {
        const opts = data.options[k] || {}
        const list = Array.isArray(v) ? (v as string[]) : []
        return (
          <span className="uh-multi">
            {Object.keys(opts).map(o => (
              <label key={o} className="stl-check">
                <input type="checkbox" checked={list.includes(o)} onChange={e => set(k, e.target.checked ? [...list, o] : list.filter(x => x !== o))} /> {opts[o]}
              </label>
            ))}
          </span>
        )
      }
      default:
        return null
    }
  }

  const assetGroups = (
    data.assetGroups.length ? (
      <table className="table stl-table">
        <thead><tr><th>Asset group</th><th>Approves</th><th>Flow</th><th>Threshold</th><th>Change order threshold</th><th>Final sort order</th><th>Final minimum</th></tr></thead>
        <tbody>
          {data.assetGroups.map(g => (
            <tr key={g.id}>
              <td>{g.name}</td>
              <td>{g.approve ? 'Yes' : 'No'}</td>
              <td>{g.flowType === 'orgFlow' ? 'Org Flow' : g.flowType === 'finalApprover' ? 'Final Approver' : g.flowType}</td>
              <td>{money(g.threshold)}</td>
              <td>{money(g.coThreshold)}</td>
              <td>{numberText(g.sortOrder)}</td>
              <td>{money(g.finalMinAmount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : <span className="muted">None set.</span>
  )

  return (
    <>
      {back}
      <PageHeader title={entryId ? String(data.values.unitHead || 'Unit head') : title} actions={readOnly ? undefined : <Button loading={saving} disabled={!dirty} onClick={save}>Save</Button>} />
      {readOnly && <p className="muted" role="status">Read only here for now. Edit unit heads on the classic page.</p>}
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      <Card>
        <form className="uh-form" onSubmit={e => { e.preventDefault(); if (dirty && !readOnly) save() }}>
          <fieldset className="uh-fieldset" disabled={readOnly}>
          {data.rows.map((r, i) => {
            if (r.key && r.kind !== 'assetGroups' && !visible(r, values, data.options)) return null
            const depth = (r.showWhen || []).length
            const req = !!(r.key && data.required[r.key] && r.kind !== 'checkbox')
            return (
              <div key={r.key || `row-${i}`} className="uh-row" style={{ paddingLeft: depth * 24 }}>
                <div className="uh-label">
                  <label id={`uh-${r.key}-label`} htmlFor={r.kind === 'radio' || r.kind === 'multi' ? undefined : `uh-${r.key}`}>
                    {r.label}{req && <span className="stl-req" aria-hidden="true"> *</span>}
                  </label>
                  {r.hint && <span className="muted uh-hint">{r.hint}</span>}
                </div>
                <div className="uh-field">
                  {r.kind === 'assetGroups' ? (
                    <>
                      {data.assetGroupMeta?.length && entryId && !readOnly ? <AssetGroupBlocks entryId={entryId} data={data} onSaved={take} /> : assetGroups}
                    </>
                  ) : r.kind === 'workflows' ? (
                    data.workflows.length ? (
                      <ul className="uh-list">
                        {data.workflows.map(w => <li key={w.id}><Link to={`/settings/approval-workflows/${encodeURIComponent(w.id)}`}>{w.name}</Link>{w.active ? '' : ' (inactive)'}</li>)}
                      </ul>
                    ) : <span className="muted">{entryId ? 'No approval workflow uses this unit head.' : 'Save first.'}</span>
                  ) : field(r)}
                </div>
              </div>
            )
          })}
          </fieldset>
        </form>
      </Card>
      <p className="muted">
        {data.classicEdit && <a href={classicUrl(data.classicEdit)} target="_blank" rel="noopener noreferrer">Open in classic</a>}
      </p>
    </>
  )
}
