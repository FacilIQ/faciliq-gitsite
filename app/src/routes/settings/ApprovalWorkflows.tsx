import { useEffect, useMemo, useRef, useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost, useMaestro } from '../../lib/useMaestro'
import { Button, Card, DataTable, ErrorState, PageHeader, Spinner, type Column } from '../../ui'
import { mountWorkflowEditor, type Meta } from '../../ported/approval-workflows/editor'
import { Back, Gate, classicUrl, partialId } from './SettingsPages'
import '../../ported/approval-workflows/editor.css'
import './settingsLists.css'

/*
 * Approval Workflows (classic: Implementation Settings > Hierarchy > Approval Workflows). The list
 * (Name, Active, Summary, Duplicate, Delete, New) and the edit page: Name, Active, Description and
 * the classic workflow editor (vendored in ported/approval-workflows), which edits the workflow memo.
 * Maestro: approvalWorkflows, approvalWorkflow, approvalWorkflowSave, approvalWorkflowDelete. Reads
 * are for Settings users; changes for top-level admins and supers (classic rule), the Maestro checks.
 */

interface Row { id: string; name: string; active: boolean; summary: string }
interface ListData { rows: Row[]; canEdit: boolean; classicList: string }
interface Fields { awName: string; awActive: boolean; awDescription: string; awConfigJson: string }
interface WorkflowData { id: string; fields: Fields; meta: Meta; canEdit: boolean; classicEdit?: string; classicList: string }

const BASE = '/settings/approval-workflows'

function errText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Request failed.'
}

export function ApprovalWorkflowsPage() {
  return <Gate title="Approval Workflows"><WorkflowList /></Gate>
}

function WorkflowList() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<ListData>('approvalWorkflows')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { if (data) setRows(data.rows) }, [data])

  const remove = (r: Row) => {
    if (!window.confirm(`Delete the approval workflow "${r.name}"? Items it routed go back to the property and unit-head approvals.`)) return
    setBusy(r.id)
    setMsg(null)
    maestroPost<ListData>('approvalWorkflowDelete', { entryId: r.id })
      .then(d => { setRows(d.rows); setMsg({ ok: true, text: 'Deleted.' }) })
      .catch(e => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(''))
  }

  const canEdit = !!data?.canEdit
  const columns: Column<Row>[] = [
    { key: 'name', header: 'Name', sortable: true },
    { key: 'active', header: 'Active', sortable: true, value: r => (r.active ? 'Yes' : 'No'), render: r => (r.active ? 'Yes' : 'No') },
    { key: 'summary', header: 'Summary' },
  ]
  if (canEdit) {
    columns.push({
      key: 'actions', header: '', value: () => '',
      render: r => (
        <span className="stl-actions" onClick={e => e.stopPropagation()}>
          <Button size="sm" variant="secondary" aria-label={`Duplicate ${r.name}`} title="A new workflow with the same settings, no name and no ownership entities" onClick={() => navigate(`${BASE}/new?awDuplicateFrom=${encodeURIComponent(r.id)}`)}>Duplicate</Button>
          <Button size="sm" variant="danger" aria-label={`Delete ${r.name}`} loading={busy === r.id} onClick={() => remove(r)}>Delete</Button>
        </span>
      ),
    })
  }

  return (
    <>
      <Back />
      <PageHeader
        title="Approval Workflows"
        subtitle="Approval ladders by ownership entity or for the whole organization. Where a workflow has a project type, it replaces the property and unit-head approvals for that type."
        actions={canEdit ? <Button onClick={() => navigate(`${BASE}/new`)}>+ New workflow</Button> : undefined}
      />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {error ? <ErrorState title="Approval workflows did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable
            columns={columns}
            rows={rows || []}
            rowKey={r => r.id}
            loading={loading || !rows}
            onRowClick={r => navigate(`${BASE}/${encodeURIComponent(r.id)}`)}
            emptyTitle="No approval workflows"
            caption="Approval Workflows"
          />
        </Card>
      )}
      <p className="muted">
        {canEdit ? '' : 'Only top-level admins can change approval workflows. '}
        On the classic site this list is under Implementation Settings, Hierarchy.{' '}
        {data?.classicList && <a href={classicUrl(data.classicList)} target="_blank" rel="noopener noreferrer">Open in classic</a>}
      </p>
    </>
  )
}

export function ApprovalWorkflowPage() {
  const { entryId = '' } = useParams()
  const { search } = useLocation()
  return <Gate title="Approval workflow"><WorkflowEdit key={entryId + search} entryId={entryId === 'new' ? '' : entryId} search={search} /></Gate>
}

function WorkflowEdit({ entryId, search }: { entryId: string; search: string }) {
  const navigate = useNavigate()
  const stale = useStale()
  const hostRef = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<WorkflowData | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [active, setActive] = useState(true)
  const [description, setDescription] = useState('')
  const [json, setJson] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const params = useMemo(() => new URLSearchParams(search), [search])

  const take = (d: WorkflowData) => {
    setData(d)
    setName(d.fields.awName)
    setActive(d.fields.awActive)
    setDescription(d.fields.awDescription)
    setJson(d.fields.awConfigJson)
  }
  const load = () => {
    setError('')
    maestroGet<WorkflowData>('approvalWorkflow', entryId ? { entryId } : {}).then(take).catch(e => setError(errText(e)))
  }
  useEffect(load, [entryId])

  // Mount the classic editor once per loaded workflow; it reports the memo through onChange.
  useEffect(() => {
    const host = hostRef.current
    if (!data || !host) return
    return mountWorkflowEditor(host, {
      meta: { ...data.meta, canEdit: data.canEdit },
      json: data.fields.awConfigJson,
      params: entryId ? new URLSearchParams() : params,
      onChange: j => { setMsg(null); setJson(j) },
    })
  }, [data])

  const back = <Link className="muted" to={BASE}>← Approval Workflows</Link>
  const title = entryId ? 'Approval workflow' : 'New approval workflow'
  if (error) return (<>{back}<PageHeader title={title} /><ErrorState title="The workflow did not load" message={error} onRetry={load} /></>)
  if (!data) return (<>{back}<PageHeader title={title} /><Card><div className="dt__state"><Spinner /></div></Card></>)

  const stored = data.fields
  const values: Record<string, unknown> = {}
  if (!entryId || name !== stored.awName) values.awName = name
  if (!entryId || active !== stored.awActive) values.awActive = active
  if (!entryId ? description !== '' : description !== stored.awDescription) values.awDescription = description
  if (json !== stored.awConfigJson && json !== '') values.awConfigJson = json
  const dirty = Object.keys(values).length > 0
  const canEdit = data.canEdit

  const save = () => {
    if (!name.trim()) { setMsg({ ok: false, text: 'Name is required.' }); return }
    setSaving(true)
    setMsg(null)
    maestroPost<WorkflowData>('approvalWorkflowSave', { entryId, values, ...(entryId ? { seen: stale.seen(Object.fromEntries(Object.keys(values).map(k => [k, stored[k as keyof typeof stored]]))) } : {}) })
      .then(d => {
        if (!entryId) { navigate(`${BASE}/${encodeURIComponent(d.id)}`, { replace: true }); return }
        stale.reset()
        take(d)
        setMsg({ ok: true, text: 'Saved.' })
      })
      .catch(e => {
        // Created, but not every field was set: open the new workflow instead of offering Save again.
        const created = partialId(e)
        if (created && !entryId) { navigate(`${BASE}/${encodeURIComponent(created)}`, { replace: true, state: { notice: errText(e) } }); return }
        const changed = stale.caught(e, (key, now) => {
          const text = String(now ?? '')
          if (key === 'awName') return { label: 'Name', mine: name, theirs: blankText(now), use: () => setName(text) }
          if (key === 'awActive') return { label: 'Active', mine: active ? 'Yes' : 'No', theirs: now ? 'Yes' : 'No', use: () => setActive(!!now) }
          if (key === 'awDescription') return { label: 'Description', mine: blankText(description), theirs: blankText(now), use: () => setDescription(text) }
          // The rest of the form is one value: using the saved one draws the editor again from it.
          return { label: 'Workflow settings', mine: 'The settings on this page', theirs: 'The settings someone else saved', use: () => { setData(d => d && ({ ...d, fields: { ...d.fields, awConfigJson: text } })); setJson(text) } }
        })
        setMsg({ ok: false, text: changed || errText(e) })
      })
      .finally(() => setSaving(false))
  }

  return (
    <>
      {back}
      <PageHeader
        title={entryId ? stored.awName || 'Approval workflow' : title}
        actions={canEdit ? <Button loading={saving} disabled={!dirty} onClick={save}>Save</Button> : undefined}
      />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      <Card>
        <form className="stl-form" onSubmit={e => { e.preventDefault(); if (canEdit && dirty) save() }}>
          <label className="stl-label" htmlFor="aw-name">Name <span className="stl-req" aria-hidden="true">*</span></label>
          <input id="aw-name" className="input" value={name} maxLength={512} required disabled={!canEdit} onChange={e => { setMsg(null); setName(e.target.value) }} />
          <label className="stl-check">
            <input type="checkbox" checked={active} disabled={!canEdit} onChange={e => { setMsg(null); setActive(e.target.checked) }} /> Active
          </label>
          <label className="stl-label" htmlFor="aw-desc">Description</label>
          <textarea id="aw-desc" className="input" rows={3} value={description} disabled={!canEdit} onChange={e => { setMsg(null); setDescription(e.target.value) }} />
        </form>
      </Card>
      <div ref={hostRef} />
      <p className="muted">
        {data.classicEdit && <a href={classicUrl(data.classicEdit)} target="_blank" rel="noopener noreferrer">Open in classic</a>}
      </p>
    </>
  )
}
