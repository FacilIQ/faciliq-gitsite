import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost, useMaestro } from '../../lib/useMaestro'
import type { Entry } from '../../lib/fields'
import { Button, Card, DataTable, ErrorState, PageHeader, Spinner, type Column } from '../../ui'
import InfoEditor, { type EditForm, type InfoEditorForm } from '../contractors/InfoEditor'
import { Gate, classicUrl, partialId, useCatalog } from './SettingsPages'
import './settingsLists.css'

/*
 * Settings > Site Evaluation Editor: the evaluation templates that new site evaluations copy
 * (types → sections → sub-sections and questions → sub-questions). Maestro `siteEvalTemplates`,
 * `siteEvalTemplate`, `siteEvalTemplateSave`, `siteEvalTemplateDelete`; the Maestro gates every call
 * (top level admins and supers, as the classic forms) and checks every value before it writes.
 * Lists show what the classic editor shows: entries with a name that are not archived, by sort order.
 * A new entry is created with its fields filled in (the classic page creates a blank row first).
 * The type's Instruction Template document uploads and clears here (siteEvalTemplateInstruction).
 */

type Kind = 'type' | 'section' | 'question'

interface TypeRow { id: string; name: string; archive: string }
interface ChildRow { id: string; title: string; sortOrder: string; archive: string; negative?: string }
interface Parent { id: string; kind: Kind; title: string }
interface Node extends EditForm {
  kind: Kind
  id: string
  title: string
  entry: Entry
  instruction: { name: string; url: string } | null
  parents: Parent[]
  addKinds: Kind[]
  freeform: boolean
  /** The Question type option that takes no answer (questions only). */
  commentOnlyType?: string
  children: Partial<Record<Kind, ChildRow[]>>
}

const BASE = '/settings/site-evaluation-editor'
const KIND_LABEL: Record<Kind, string> = { type: 'Evaluation type', section: 'Section', question: 'Question' }
const FORMS: Record<Kind, InfoEditorForm> = {
  type: { form: 'siteAuditType', excludeKeys: [] },
  section: { form: 'siteAuditTemplateSections', excludeKeys: [] },
  question: { form: 'siteAuditQuestions', excludeKeys: [] },
}

/**
 * A question's fields in the classic form's sections. Scoring and Required responses hide while the
 * type is Comment only. An org without the Required responses fields keeps the plain list.
 */
function formSpec(node: Node): InfoEditorForm {
  const spec = FORMS[node.kind]
  if (node.kind !== 'question' || !node.entry.fields.photoRequired) return spec
  const commentOnly = (draft: Record<string, unknown>) => {
    const v = draft.questionType
    return !!node.commentOnlyType && String((Array.isArray(v) ? v[0] : v) ?? '') === node.commentOnlyType
  }
  return {
    ...spec,
    sections: [
      { label: 'Question', keys: ['siteAuditQuestion', 'questionHint', 'sortOrder', 'archive', 'questionType', 'includeActualBudgetVar'] },
      { label: 'Scoring', keys: ['questionWeight', 'autoFailQuestion'], hidden: commentOnly },
      { label: 'Required responses', keys: ['negativeResponseQuestion', 'photoRequired', 'commentRequired', 'actionItemRequired'], hidden: commentOnly },
    ],
  }
}

function errText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Request failed.'
}

function useClassic() {
  const catalog = useCatalog()
  const path = catalog.data?.items.find(i => i.id === 'siteEvaluationEditor')?.classic || ''
  return path ? classicUrl(path) : ''
}

function Crumbs({ parents, current }: { parents: Parent[]; current?: string }) {
  return (
    <nav className="muted" aria-label="Breadcrumb">
      <Link to="/settings">Settings</Link> › <Link to={BASE}>Site Evaluation Editor</Link>
      {parents.map(p => (
        <span key={p.id}> › <Link to={`${BASE}/${p.id}`}>{p.title || KIND_LABEL[p.kind]}</Link></span>
      ))}
      {current && <span> › {current}</span>}
    </nav>
  )
}

// ------------------------------------------------------------------ types list

export function SiteEvaluationTypesPage() {
  return <Gate title="Site Evaluation Editor"><TypesList /></Gate>
}

function TypesList() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<{ rows: TypeRow[] }>('siteEvalTemplates')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const classic = useClassic()
  const remove = (r: TypeRow) => {
    if (!window.confirm(`Delete the evaluation type "${r.name}"? This cannot be undone.`)) return
    setBusy(r.id)
    setMsg(null)
    maestroPost('siteEvalTemplateDelete', { entryId: r.id })
      .then(() => { setMsg({ ok: true, text: 'Deleted.' }); reload() })
      .catch(e => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(''))
  }
  const columns: Column<TypeRow>[] = [
    { key: 'name', header: 'Evaluation name', sortable: true, render: r => <Link to={`${BASE}/${r.id}`}>{r.name}</Link> },
    { key: 'archive', header: 'Archive', sortable: true },
    {
      key: 'actions', header: '', value: () => '',
      render: r => (
        <span className="stl-actions">
          <Button size="sm" variant="secondary" onClick={() => navigate(`${BASE}/${r.id}`)}>Edit</Button>
          <Button size="sm" variant="danger" loading={busy === r.id} onClick={() => remove(r)}>Delete</Button>
        </span>
      ),
    },
  ]
  return (
    <>
      <Crumbs parents={[]} />
      <PageHeader
        title="Site Evaluation Editor"
        subtitle="Evaluation types and their sections and questions. New site evaluations copy the template when they are created."
        actions={<Button onClick={() => navigate(`${BASE}/new?kind=type`)}>+ Evaluation Type</Button>}
      />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {error ? <ErrorState title="Evaluation types did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable columns={columns} rows={data?.rows || []} rowKey={r => r.id} loading={loading} emptyTitle="No evaluation types" caption="Evaluation types" />
        </Card>
      )}
      <p className="muted">
        Archived types are not listed (as on the classic page). A type that evaluations were made from cannot be deleted; archive it instead.
        {classic && <> <a href={classic} target="_blank" rel="noopener noreferrer">Open in classic</a></>}
      </p>
    </>
  )
}

// ------------------------------------------------------------------ one entry

export function SiteEvaluationNodePage() {
  return <Gate title="Site Evaluation Editor"><NodeRoute /></Gate>
}

function NodeRoute() {
  const { entryId = '' } = useParams()
  return entryId === 'new' ? <NewEntry /> : <NodeView key={entryId} entryId={entryId} />
}

function childTitle(kind: Kind, parentKind: Kind): string {
  if (kind === 'section') return parentKind === 'section' ? 'Sub-sections' : 'Sections'
  return parentKind === 'question' ? 'Sub-questions' : 'Questions'
}

function Children({ node, kind, onChanged }: { node: Node; kind: Kind; onChanged: () => void }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const rows = node.children[kind] || []
  const label = kind === 'section' ? 'Header' : 'Question'
  const remove = (r: ChildRow) => {
    if (!window.confirm(`Delete "${r.title}"? This cannot be undone.`)) return
    setBusy(r.id)
    setMsg(null)
    maestroPost('siteEvalTemplateDelete', { entryId: r.id })
      .then(() => { setMsg({ ok: true, text: 'Deleted.' }); onChanged() })
      .catch(e => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(''))
  }
  const columns: Column<ChildRow>[] = [
    { key: 'title', header: label, render: r => <Link to={`${BASE}/${r.id}`}>{r.title}</Link> },
    { key: 'sortOrder', header: 'Sort order', align: 'right' },
    ...(node.kind === 'question' ? [{ key: 'negative', header: 'Show when parent question is:' } as Column<ChildRow>] : []),
    { key: 'archive', header: 'Archive' },
    {
      key: 'actions', header: '', value: () => '',
      render: r => (
        <span className="stl-actions">
          <Button size="sm" variant="secondary" onClick={() => navigate(`${BASE}/${r.id}`)}>Edit</Button>
          <Button size="sm" variant="danger" loading={busy === r.id} onClick={() => remove(r)}>Delete</Button>
        </span>
      ),
    },
  ]
  const title = childTitle(kind, node.kind)
  return (
    <Card
      title={title}
      actions={<Button size="sm" onClick={() => navigate(`${BASE}/new?kind=${kind}&parentId=${encodeURIComponent(node.id)}`)}>+ {KIND_LABEL[kind] === 'Section' ? 'Section' : 'Question'}</Button>}
      flush
    >
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'} style={{ padding: '0 16px' }}>{msg.text}</p>}
      <DataTable columns={columns} rows={rows} rowKey={r => r.id} emptyTitle="No entries found" caption={title} />
    </Card>
  )
}

/** The type's Instruction Template: the file, Upload (replaces it) and Clear, as its classic document field. */
function InstructionTemplate({ entryId, instruction, onChanged }: { entryId: string; instruction: { name: string; url: string } | null; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const upload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setMsg(null)
    try {
      const fd = new FormData()
      fd.append('file', file, file.name)
      const r = await fetch('/b/faciliqMaestro?' + new URLSearchParams({ action: 'siteEvalTemplateInstruction', entryId }), { method: 'POST', body: fd, credentials: 'same-origin' })
      const j = await r.json().catch(() => null)
      if (!r.ok || !j?.ok) throw new Error(j?.detail || 'The file was not stored.')
      setMsg({ ok: true, text: 'Instruction template uploaded.' })
      onChanged()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }
  const clear = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await maestroPost('siteEvalTemplateInstructionClear', { entryId })
      setMsg({ ok: true, text: 'Instruction template cleared.' })
      onChanged()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError || e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="fsection">
      {msg && <div className={msg.ok ? 'banner banner--good' : 'banner banner--bad'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
      <label className="muted" htmlFor="se-instruction">Instruction Template</label>{' '}
      {instruction ? <a href={instruction.url} target="_blank" rel="noopener noreferrer">{instruction.name}</a> : <span className="inactive">[no data]</span>}
      <div>
        <input id="se-instruction" type="file" disabled={busy} onChange={e => { void upload(e.target.files?.[0]); e.target.value = '' }} />
        {instruction && <Button variant="secondary" size="sm" disabled={busy} onClick={() => void clear()}>Clear</Button>}
      </div>
    </div>
  )
}

function NodeView({ entryId }: { entryId: string }) {
  const { data, error, loading, reload } = useMaestro<Node>('siteEvalTemplate', { entryId })
  const classic = useClassic()
  // The editor reads the node once; later saves answer the re-read entry.
  const api = useMemo(() => ({
    load: () => maestroGet<Node>('siteEvalTemplate', { entryId }),
    save: (values: Record<string, unknown>, seen: Record<string, unknown>) => maestroPost<Node>('siteEvalTemplateSave', { entryId, values, seen }).then(n => { reload(); return n }),
  }), [entryId])
  if (error) return (<><Crumbs parents={[]} /><PageHeader title="Site Evaluation Editor" /><ErrorState title="This entry did not load" message={error.message} onRetry={reload} /></>)
  if (loading && !data) return (<><Crumbs parents={[]} /><PageHeader title="Site Evaluation Editor" /><Card><div className="dt__state"><Spinner /></div></Card></>)
  if (!data) return null
  return (
    <>
      <Crumbs parents={data.parents} />
      <PageHeader
        title={data.title || KIND_LABEL[data.kind]}
        subtitle={KIND_LABEL[data.kind] + (data.freeform ? ' (Freeform: evaluators add entries instead of answering questions)' : '')}
      />
      <Card>
        <InfoEditor contractorId={entryId} classicUrl={classic} spec={formSpec(data)} api={api} />
        {data.kind === 'type' && <InstructionTemplate entryId={entryId} instruction={data.instruction} onChanged={reload} />}
      </Card>
      {data.addKinds.map(k => <Children key={k} node={data} kind={k} onChanged={reload} />)}
      {data.freeform && <p className="muted">Freeform sections don't have questions. Evaluators add entries instead.</p>}
    </>
  )
}

function NewEntry() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const kind = (params.get('kind') || '') as Kind
  const parentId = params.get('parentId') || ''
  const valid = kind === 'type' || kind === 'section' || kind === 'question'
  const { data, error, loading, reload } = useMaestro<Node>(valid ? 'siteEvalTemplate' : null, { kind, parentId })
  const api = useMemo(() => {
    let blank: Node | null = null
    return {
      load: () => maestroGet<Node>('siteEvalTemplate', { kind, parentId }).then(n => (blank = n)),
      // A new entry needs its defaults too (the editor sends only what was changed).
      save: (values: Record<string, unknown>) => {
        const defaults: Record<string, unknown> = {}
        if (blank) {
          for (const f of Object.values(blank.entry.fields)) {
            const v = f.value
            const empty = v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
            if (!empty && blank.editKeys.includes(f.key)) defaults[f.key] = v
          }
        }
        return maestroPost<Node>('siteEvalTemplateSave', { kind, ...(parentId ? { parentId } : {}), values: { ...defaults, ...values } })
          .then(n => { navigate(`${BASE}/${n.id}`, { replace: true }); return n })
          .catch(e => {
            // Created, but not every field was set: open the new entry instead of offering Save again.
            const created = partialId(e)
            if (created) navigate(`${BASE}/${encodeURIComponent(created)}`, { replace: true, state: { notice: errText(e) } })
            throw e
          })
      },
    }
  }, [kind, parentId])
  const label = valid ? KIND_LABEL[kind] : 'Entry'
  if (!valid) return (<><Crumbs parents={[]} /><PageHeader title="Site Evaluation Editor" /><ErrorState title="Nothing to add" message="Open an evaluation type, section or question first." /></>)
  if (error) return (<><Crumbs parents={[]} /><PageHeader title={`New ${label.toLowerCase()}`} /><ErrorState title="The form did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !data) return (<><Crumbs parents={[]} /><PageHeader title={`New ${label.toLowerCase()}`} /><Card><div className="dt__state"><Spinner /></div></Card></>)
  return (
    <>
      <Crumbs parents={data.parents} current={`New ${label.toLowerCase()}`} />
      <PageHeader title={`New ${label.toLowerCase()}`} subtitle="Saved with its sort order and level set as the classic editor sets them." />
      <Card>
        <InfoEditor contractorId={`new-${kind}-${parentId}`} classicUrl="" spec={formSpec(data)} api={api} onDone={() => navigate(-1)} />
      </Card>
    </>
  )
}
