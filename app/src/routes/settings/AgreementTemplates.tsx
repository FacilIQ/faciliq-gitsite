import { useEffect, useMemo, useRef, useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, maestroPost, useMaestro } from '../../lib/useMaestro'
import { cleanHtml, setSafeHtml } from '../../lib/safeHtml'
import { Button, Card, Checkbox, DataTable, ErrorState, Modal, PageHeader, Select, Spinner, Tabs, TextArea, TextInput, type Column } from '../../ui'
import { Gate, classicUrl, partialId, useCatalog } from './SettingsPages'
import {
  DATABASE_FIELD_TAGS, DATABASE_FIELDS, FIELD_TYPES, fieldsInUse, formatDateTime, maxCustomCounter, mergeTagFor,
  renderPreview, setContractAmountRole, type FieldDefinition, type TemplateData,
} from '../../ported/agreement-template-builder/model'
import type { TemplateEditor } from '../../ported/agreement-template-builder/editor'
import './settingsLists.css'
import './agreementTemplates.css'

/*
 * Settings > Template Builder. Notifications links to the classic page, where the Vendor invite is
 * edited. Agreements: the RFP and contract templates staff pick when they send an RFP or a contract to
 * a contractor. Maestro agreementTemplates, agreementTemplate,
 * agreementTemplateSave, agreementTemplateArchive, agreementTemplateCopy; the Maestro gates every
 * call (top level admins and supers, as the classic Settings menu) and checks every value before it
 * writes. The builder is the classic one: a rich-text body with database and custom merge fields.
 * A change reaches agreements sent after it; sent agreements keep their own copy.
 */

interface ListRow {
  entryId: string
  templateId: string
  templateName: string
  createdDate: string
  modifiedDate: string
  discontinued: boolean
  fieldCount: number
  agreementType: string
}
interface ListData { templates: ListRow[]; types: string[] }
interface ReadData { entryId: string; template: TemplateData; discontinued: boolean; agreementType: string; types: string[] }
interface NewState { templateName: string; agreementType: string; discontinued: boolean }

const BASE = '/settings/agreement-templates'

/** Two versions of a template as text, from a little before the first difference. */
function differingText(a: string, b: string): [string, string] {
  const plain = (h: string) => (new DOMParser().parseFromString(h.replace(/<\/(p|div|li|h\d|tr)>|<br\s*\/?>/gi, '$& '), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim()
  const x = plain(a)
  const y = plain(b)
  if (x === y) return ['Formatting or merge field settings differ', 'Formatting or merge field settings differ']
  let i = 0
  while (i < x.length && x[i] === y[i]) i++
  const from = Math.max(0, i - 40)
  const cut = (t: string) => (from ? '…' : '') + t.slice(from, from + 240) + (t.length > from + 240 ? '…' : '')
  return [cut(x), cut(y)]
}

function errText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : 'Request failed.'
}

function useClassic() {
  const catalog = useCatalog()
  const path = catalog.data?.items.find(i => i.id === 'agreementTemplates')?.classic || ''
  return path ? classicUrl(path) : ''
}

function Crumbs({ current }: { current?: string }) {
  return (
    <nav className="muted" aria-label="Breadcrumb">
      <Link to="/settings">Settings</Link> › <Link to={BASE}>Template Builder</Link>
      {current && <span> › {current}</span>}
    </nav>
  )
}

// ------------------------------------------------------------------ name / type / discontinue dialog

function NameDialog({ open, creating, initial, types, onClose, onSave }: {
  open: boolean
  creating: boolean
  initial: NewState
  types: string[]
  onClose: () => void
  onSave: (v: NewState) => void
}) {
  const [v, setV] = useState(initial)
  const [err, setErr] = useState('')
  useEffect(() => { if (open) { setV(initial); setErr('') } }, [open])
  const save = () => {
    if (!v.templateName.trim()) return setErr('Template name is required')
    if (creating && !v.agreementType) return setErr('Agreement type is required when creating a new template')
    onSave({ ...v, templateName: v.templateName.trim() })
  }
  return (
    <Modal
      open={open}
      title={creating ? 'Create New Template' : 'Edit Template'}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></>}
    >
      <div className="stl-form">
        <TextInput label="Template Name" required value={v.templateName} onChange={t => setV({ ...v, templateName: t })} />
        <Select label="Agreement Type" required={creating} value={v.agreementType} placeholder="[Select Type]" options={types.map(t => ({ value: t, label: t }))} onChange={t => setV({ ...v, agreementType: t })} />
        <Checkbox
          label="Discontinue Template"
          checked={v.discontinued}
          onChange={c => setV({ ...v, discontinued: c })}
          hint="Discontinued templates cannot be used for new agreements but remain available for existing agreements."
        />
        {err && <p className="stl-error" role="alert">{err}</p>}
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ list

export function AgreementTemplatesPage() {
  return <Gate title="Template Builder"><TemplateBuilder /></Gate>
}

const TABS = [{ id: 'agreements', label: 'Agreements' }, { id: 'notifications', label: 'Notifications' }]

function TemplateBuilder() {
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const tab = params.get('tab') === 'notifications' ? 'notifications' : 'agreements'
  return (
    <>
      <Crumbs />
      <PageHeader
        title="Template Builder"
        subtitle={tab === 'agreements'
          ? 'RFP and contract templates staff choose when they send an RFP or a contract. Changes apply to agreements sent afterwards.'
          : 'Emails FacilIQ sends for your organization. Changes apply to emails sent afterwards.'}
        actions={tab === 'agreements' ? <Button onClick={() => setCreating(true)}>+ Add New Template</Button> : undefined}
      />
      <Tabs tabs={TABS} value={tab} onChange={t => setParams(t === 'agreements' ? {} : { tab: t }, { replace: true })} label="Template categories">
        {tab === 'agreements' ? <TemplateList creating={creating} setCreating={setCreating} /> : <NotificationTemplates />}
      </Tabs>
    </>
  )
}

/** The Vendor invite is edited on the classic page only; this row is the way to it. */
function NotificationTemplates() {
  const catalog = useCatalog()
  const path = catalog.data?.items.find(i => i.id === 'agreementTemplates')?.classic
  if (catalog.error) return <ErrorState title="The classic link did not load" message={catalog.error.message} onRetry={catalog.reload} />
  return (
    <Card title="Vendor invite">
      <p>The email a contractor contact gets with their sign up link. Its subject, body and documents are edited on the classic site.</p>
      {catalog.loading ? <Spinner /> : path
        ? <p><a className="btn btn--secondary" href={classicUrl(path)} target="_blank" rel="noopener noreferrer">Edit on the classic site</a></p>
        : <p className="muted">On the classic site, open Settings, then Template Builder.</p>}
      <p className="muted">Choose Notifications when the classic page opens.</p>
    </Card>
  )
}

function TemplateList({ creating, setCreating }: { creating: boolean; setCreating: (open: boolean) => void }) {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<ListData>('agreementTemplates')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const classic = useClassic()
  const rows = useMemo(() => {
    const t = [...(data?.templates || [])]
    // Most recently modified first, as the classic list.
    t.sort((a, b) => new Date(b.modifiedDate || b.createdDate).getTime() - new Date(a.modifiedDate || a.createdDate).getTime())
    return t
  }, [data])

  const copy = (r: ListRow) => {
    setBusy(r.entryId)
    setMsg(null)
    maestroPost<{ entryId: string }>('agreementTemplateCopy', { entryId: r.entryId })
      .then(() => { setMsg({ ok: true, text: 'Template copied successfully' }); reload() })
      .catch(e => { setMsg({ ok: false, text: errText(e) }); if (partialId(e)) reload() })
      .finally(() => setBusy(''))
  }
  const archive = (r: ListRow) => {
    if (!window.confirm(`Archive Template? This will make "${r.templateName}" Unavailable.`)) return
    setBusy(r.entryId)
    setMsg(null)
    maestroPost('agreementTemplateArchive', { entryId: r.entryId })
      .then(() => { setMsg({ ok: true, text: 'Template archived successfully' }); reload() })
      .catch(e => setMsg({ ok: false, text: errText(e) }))
      .finally(() => setBusy(''))
  }

  const columns: Column<ListRow>[] = [
    { key: 'templateName', header: 'Template Name', render: r => <Link to={`${BASE}/${r.entryId}`}>{r.templateName}</Link> },
    { key: 'agreementType', header: 'Type' },
    { key: 'modifiedDate', header: 'Last Modified', value: r => formatDateTime(r.modifiedDate || r.createdDate) },
    {
      key: 'actions', header: '', value: () => '',
      render: r => (
        <span className="stl-actions">
          <Button size="sm" variant="secondary" onClick={() => navigate(`${BASE}/${r.entryId}`)}>Edit</Button>
          <Button size="sm" variant="secondary" loading={busy === r.entryId} disabled={!!busy} onClick={() => copy(r)}>Copy</Button>
          <Button size="sm" variant="danger" disabled={!!busy} onClick={() => archive(r)}>Archive</Button>
        </span>
      ),
    },
  ]
  return (
    <>
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {error ? <ErrorState title="Templates did not load" message={error.message} onRetry={reload} /> : (
        <Card flush>
          <DataTable columns={columns} rows={rows} rowKey={r => r.entryId} loading={loading} emptyTitle='No templates found. Click "Add New Template" to get started.' caption="Agreement templates" />
        </Card>
      )}
      <p className="muted">
        Archived (discontinued) templates are not listed and are not offered when sending, as on the classic page. Copy makes an active copy named "(Copy)".
        {classic && <> <a href={classic} target="_blank" rel="noopener noreferrer">Open in classic</a></>}
      </p>
      <NameDialog
        open={creating}
        creating
        initial={{ templateName: '', agreementType: '', discontinued: false }}
        types={data?.types || []}
        onClose={() => setCreating(false)}
        onSave={v => { setCreating(false); navigate(`${BASE}/new`, { state: v }) }}
      />
    </>
  )
}

// ------------------------------------------------------------------ builder

export function AgreementTemplatePage() {
  return <Gate title="Template Builder"><BuilderRoute /></Gate>
}

function BuilderRoute() {
  const { entryId = '' } = useParams()
  const location = useLocation()
  if (entryId === 'new') {
    const st = location.state as NewState | null
    if (!st || !st.templateName) {
      return (<><Crumbs /><PageHeader title="Template Editor" /><ErrorState title="Nothing to create" message="Start a new template from the template list (+ Add New Template)." /></>)
    }
    return <NewBuilder init={st} />
  }
  return <ExistingBuilder key={entryId} entryId={entryId} />
}

function NewBuilder({ init }: { init: NewState }) {
  const { data, error, loading, reload } = useMaestro<ListData>('agreementTemplates')
  if (error) return (<><Crumbs /><PageHeader title="Template Editor" /><ErrorState title="The builder did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !data) return (<><Crumbs /><PageHeader title="Template Editor" /><Card><div className="dt__state"><Spinner /></div></Card></>)
  const now = new Date().toISOString()
  const template: TemplateData = { templateId: '', templateName: init.templateName, version: '1.0', createdDate: now, modifiedDate: now, fields: [], content: '' }
  return <Builder entryId="" template={template} agreementType={init.agreementType} discontinued={init.discontinued} types={data.types} />
}

function ExistingBuilder({ entryId }: { entryId: string }) {
  const { data, error, loading, reload } = useMaestro<ReadData>('agreementTemplate', { entryId })
  if (error) return (<><Crumbs /><PageHeader title="Template Editor" /><ErrorState title="This template did not load" message={error.message} onRetry={reload} /></>)
  if (loading || !data) return (<><Crumbs /><PageHeader title="Template Editor" /><Card><div className="dt__state"><Spinner /></div></Card></>)
  return <Builder entryId={data.entryId} template={data.template} agreementType={data.agreementType} discontinued={data.discontinued} types={data.types} />
}

interface FieldDraft {
  fieldType: string
  fieldLabel: string
  required: boolean
  showLabel: boolean
  format: string
  contractAmount: boolean
  displayAs: string
  options: string
  allowAddOptions: boolean
  signatureType: string
}

const BLANK_DRAFT: FieldDraft = { fieldType: '', fieldLabel: '', required: false, showLabel: false, format: 'integer', contractAmount: false, displayAs: 'checkbox', options: '', allowAddOptions: false, signatureType: 'staff' }

function optionLines(s: string): string[] {
  const t = s.trim()
  return t ? t.split('\n').map(x => x.trim()).filter(Boolean) : []
}

function Menu({ label, items }: { label: string; items: Array<{ key: string; label: string; onPick: () => void }> }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div className="atb-menu" ref={ref}>
      <Button variant="secondary" size="sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>{label} ▾</Button>
      {open && (
        <ul className="atb-menu__list" role="menu">
          {items.map(i => (
            <li key={i.key} role="none">
              <button type="button" role="menuitem" className="atb-menu__item" onClick={() => { setOpen(false); i.onPick() }}>{i.label}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Builder(props: { entryId: string; template: TemplateData; agreementType: string; discontinued: boolean; types: string[] }) {
  const navigate = useNavigate()
  const classic = useClassic()
  const stored = props.template
  const tpl = useRef<TemplateData>(JSON.parse(JSON.stringify(stored)) as TemplateData)
  if (!Array.isArray(tpl.current.fields)) tpl.current.fields = []
  const counter = useRef(maxCustomCounter(tpl.current.fields))
  const [meta, setMeta] = useState<NewState>({ templateName: stored.templateName, agreementType: props.agreementType, discontinued: props.discontinued })
  const [metaDirty, setMetaDirty] = useState(!props.entryId)
  const stale = useStale()
  const [editingName, setEditingName] = useState(false)
  const [addDraft, setAddDraft] = useState<FieldDraft | null>(null)
  const [configId, setConfigId] = useState<string | null>(null)
  const [configDraft, setConfigDraft] = useState<FieldDraft | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [ready, setReady] = useState(false)
  const [loadErr, setLoadErr] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const editor = useRef<TemplateEditor | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let ed: TemplateEditor | null = null
    import('../../ported/agreement-template-builder/editor')
      .then(m => m.createTemplateEditor(area.current as HTMLTextAreaElement, {
        fields: () => tpl.current.fields,
        onConfigure: id => openConfig(id),
      }))
      .then(e => {
        ed = e
        if (cancelled) { e.destroy(); return }
        editor.current = e
        e.setContent(cleanHtml(stored.content || ''))
        e.setDirty(false)
        setReady(true)
      })
      .catch(e => { if (!cancelled) setLoadErr(errText(e)) })
    return () => { cancelled = true; ed?.destroy(); editor.current = null }
    // The editor is created once per template page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (preview !== null && previewRef.current) setSafeHtml(previewRef.current, preview)
  }, [preview])

  /** Re-wrap the chips after a field change (classic: getContent then setContent). */
  const rewrap = () => {
    const e = editor.current
    if (!e) return
    const dirty = e.isDirty()
    e.setContent(e.getContent())
    if (dirty) e.setDirty(true)
  }

  function openConfig(fieldId: string) {
    const f = tpl.current.fields.find(x => x.fieldId === fieldId)
    if (!f) return
    setConfigId(fieldId)
    setConfigDraft({
      fieldType: f.fieldType, fieldLabel: f.fieldLabel, required: !!f.required, showLabel: !!f.showLabel,
      format: f.format || 'integer', contractAmount: f.role === 'contractAmount', displayAs: f.displayAs || 'checkbox',
      options: (f.options || []).join('\n'), allowAddOptions: !!f.allowAddOptions, signatureType: f.signatureType || 'staff',
    })
  }

  const addField = () => {
    const d = addDraft
    const e = editor.current
    if (!d || !e) return
    const label = d.fieldLabel.trim()
    if (!d.fieldType || !label) return setMsg({ ok: false, text: 'Please select a field type and enter a label' })
    const tag = mergeTagFor(label)
    if (DATABASE_FIELD_TAGS.has(tag)) return setMsg({ ok: false, text: 'This field name matches a database field. Please choose a different name for your custom field.' })
    if (tpl.current.fields.find(f => f.mergeTag === tag && f.dataSource === 'custom')) {
      return setMsg({ ok: false, text: 'A custom field with this name already exists. Each field can only appear once in the template.' })
    }
    counter.current++
    const field: FieldDefinition = {
      fieldId: 'custom_field_' + counter.current, fieldLabel: label, fieldType: d.fieldType, dataSource: 'custom',
      mergeTag: tag, required: d.required, showLabel: d.showLabel, editable: true,
    }
    if (d.fieldType === 'number') {
      field.format = d.format
      if (d.contractAmount) setContractAmountRole(tpl.current.fields, field)
    } else if (d.fieldType === 'boolean') {
      field.displayAs = d.displayAs
    } else if (d.fieldType === 'single-select' || d.fieldType === 'multi-select') {
      field.options = optionLines(d.options)
      field.allowAddOptions = d.allowAddOptions
    } else if (d.fieldType === 'signature') {
      field.signatureType = d.signatureType
    }
    tpl.current.fields.push(field)
    e.insertContent('{{' + tag + '}} ')
    setAddDraft(null)
    setMsg({ ok: true, text: `Field "${label}" has been inserted into the template.` })
  }

  const saveConfig = () => {
    const d = configDraft
    const f = tpl.current.fields.find(x => x.fieldId === configId)
    const e = editor.current
    if (!d || !f || !e) return
    const label = d.fieldLabel.trim()
    if (!label) return setMsg({ ok: false, text: 'Field label cannot be empty' })
    const oldTag = f.mergeTag
    const newTag = mergeTagFor(label)
    f.fieldLabel = label
    f.mergeTag = newTag
    f.required = d.required
    f.showLabel = d.showLabel
    if (f.fieldType === 'number') {
      f.format = d.format
      if (d.contractAmount) setContractAmountRole(tpl.current.fields, f)
      else if (f.role === 'contractAmount') delete f.role
    } else if (f.fieldType === 'boolean') {
      f.displayAs = d.displayAs
    } else if (f.fieldType === 'single-select' || f.fieldType === 'multi-select') {
      f.options = optionLines(d.options)
      f.allowAddOptions = d.allowAddOptions
    } else if (f.fieldType === 'signature') {
      f.signatureType = d.signatureType
    }
    let content = e.getContent()
    if (oldTag !== newTag) content = content.split('{{' + oldTag + '}}').join('{{' + newTag + '}}')
    e.setContent(content)
    e.setDirty(true)
    setConfigId(null)
    setConfigDraft(null)
  }

  const insertDatabaseField = (tag: string) => {
    const e = editor.current
    if (!e) return
    e.insertContent('{{' + tag + '}} ')
    rewrap()
    e.focus()
  }

  const save = () => {
    const e = editor.current
    if (!e) return
    if (!meta.templateName.trim()) return setMsg({ ok: false, text: 'Template name cannot be empty' })
    // An untouched body is sent as stored, so a name-only change cannot reformat a live template.
    const content = e.isDirty() || !props.entryId ? e.getContent() : (stored.content || '')
    const untouched = !!props.entryId && !e.isDirty()
    const fields = untouched ? stored.fields : fieldsInUse(tpl.current.fields, content)
    setSaving(true)
    setMsg(null)
    maestroPost<ReadData>('agreementTemplateSave', {
      ...(props.entryId ? { entryId: props.entryId } : {}),
      template: { templateName: meta.templateName, content, fields },
      agreementType: meta.agreementType,
      discontinued: meta.discontinued,
      // The text and its merge fields are compared as one value.
      ...(props.entryId ? { seen: stale.seen({ templateName: stored.templateName, content: JSON.stringify([stored.content, stored.fields]), agreementType: props.agreementType, discontinued: props.discontinued }) } : {}),
    })
      .then(() => { e.setDirty(false); navigate(BASE) })
      .catch(err => {
        // Created, but not every field was set: open the new template instead of offering Save again.
        const created = partialId(err)
        if (created && !props.entryId) { e.setDirty(false); navigate(`${BASE}/${encodeURIComponent(created)}`, { replace: true, state: { notice: errText(err) } }); return }
        const changed = stale.caught(err, (key, now) => {
          if (key === 'templateName') return { label: 'Template name', mine: meta.templateName, theirs: blankText(now), use: () => setMeta(m => ({ ...m, templateName: String(now ?? '') })) }
          if (key === 'agreementType') return { label: 'Agreement type', mine: blankText(meta.agreementType), theirs: blankText(now), use: () => setMeta(m => ({ ...m, agreementType: String(now ?? '') })) }
          if (key === 'discontinued') return { label: 'Discontinued', mine: meta.discontinued ? 'Yes' : 'No', theirs: now ? 'Yes' : 'No', use: () => setMeta(m => ({ ...m, discontinued: !!now })) }
          const [theirText, theirFields] = JSON.parse(String(now)) as [string, TemplateData['fields']]
          const [a, b] = differingText(content, theirText || '')
          return {
            label: 'Template text',
            mine: a,
            theirs: b,
            use: () => {
              tpl.current.fields = theirFields
              e.setContent(cleanHtml(theirText || ''))
              e.setDirty(true)
            },
          }
        })
        setMsg({ ok: false, text: changed || errText(err) })
      })
      .finally(() => setSaving(false))
  }

  const cancel = () => {
    const dirty = !!editor.current?.isDirty() || (metaDirty && !!props.entryId)
    if (dirty && !window.confirm('You have unsaved changes. Are you sure you want to cancel?')) return
    navigate(BASE)
  }

  const title = (meta.agreementType ? meta.agreementType + ' Template: ' : 'Template: ') + meta.templateName + (meta.discontinued ? ' (Discontinued)' : '')

  return (
    <>
      <Crumbs current={props.entryId ? meta.templateName : 'New template'} />
      <PageHeader
        title={title}
        subtitle={meta.discontinued ? <span className="atb-discontinued">Discontinued: not offered when sending RFPs or contracts.</span> : undefined}
        actions={<Button variant="secondary" onClick={() => setEditingName(true)}>Edit name and type</Button>}
      />
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      {stale.choices(() => setMsg(null))}
      {loadErr && <ErrorState title="The editor did not load" message={loadErr} />}
      <Card
        flush
        title="Template body"
        actions={(
          <span className="stl-actions">
            <Menu label="Add Database Field" items={DATABASE_FIELDS.map(d => ({ key: d.tag, label: d.label, onPick: () => insertDatabaseField(d.tag) }))} />
            <Menu label="Add Custom Field" items={FIELD_TYPES.map(t => ({ key: t.type, label: t.label, onPick: () => setAddDraft({ ...BLANK_DRAFT, fieldType: t.type }) }))} />
            <Button variant="secondary" size="sm" disabled={!ready} onClick={() => editor.current && setPreview(renderPreview(editor.current.getContent(), tpl.current.fields))}>Preview Template</Button>
          </span>
        )}
      >
        {!ready && !loadErr && <div className="dt__state"><Spinner /></div>}
        <div className="atb-editor"><textarea ref={area} aria-label="Template body" /></div>
      </Card>
      <div className="atb-foot">
        <Button loading={saving} disabled={!ready} onClick={save}>Save</Button>
        <Button variant="secondary" onClick={cancel}>Cancel</Button>
        {classic && <a className="muted" href={classic} target="_blank" rel="noopener noreferrer">Open in classic</a>}
      </div>

      <NameDialog
        open={editingName}
        creating={!props.entryId}
        initial={meta}
        types={props.types}
        onClose={() => setEditingName(false)}
        onSave={v => { setMeta(v); setMetaDirty(true); setEditingName(false) }}
      />

      <Modal open={!!addDraft} title="Add Custom Field" onClose={() => setAddDraft(null)} footer={<><Button variant="secondary" onClick={() => setAddDraft(null)}>Cancel</Button>{addDraft?.fieldType && <Button onClick={addField}>Add Field</Button>}</>}>
        {addDraft && (
          <div className="stl-form">
            <Select label="Field Type" value={addDraft.fieldType} placeholder="-- Select Type --" options={FIELD_TYPES.map(t => ({ value: t.type, label: t.label }))} onChange={t => setAddDraft({ ...addDraft, fieldType: t, fieldLabel: '' })} />
            {addDraft.fieldType && <FieldOptions draft={addDraft} onChange={setAddDraft} />}
          </div>
        )}
      </Modal>

      <Modal open={!!configDraft} title="Configure Field" onClose={() => { setConfigId(null); setConfigDraft(null) }} footer={<><Button variant="secondary" onClick={() => { setConfigId(null); setConfigDraft(null) }}>Cancel</Button><Button onClick={saveConfig}>Save</Button></>}>
        {configDraft && (
          <div className="stl-form">
            <p><span className="stl-label">Field Type:</span> {configDraft.fieldType}</p>
            <p><span className="stl-label">Merge Tag:</span> <code>{'{{' + (tpl.current.fields.find(f => f.fieldId === configId)?.mergeTag || '') + '}}'}</code></p>
            <FieldOptions draft={configDraft} onChange={setConfigDraft} />
          </div>
        )}
      </Modal>

      <Modal open={preview !== null} title="Template Preview" width={900} onClose={() => setPreview(null)} footer={<Button variant="secondary" onClick={() => setPreview(null)}>Close</Button>}>
        <div className="atb-preview" ref={previewRef} />
      </Modal>
    </>
  )
}

function FieldOptions({ draft, onChange }: { draft: FieldDraft; onChange: (d: FieldDraft) => void }) {
  const t = draft.fieldType
  return (
    <>
      <TextInput label="Field Label" value={draft.fieldLabel} placeholder="Enter field label..." onChange={v => onChange({ ...draft, fieldLabel: v })} />
      <Checkbox label="Required Field" checked={draft.required} onChange={c => onChange({ ...draft, required: c })} />
      <Checkbox label="Show Label" checked={draft.showLabel} onChange={c => onChange({ ...draft, showLabel: c })} hint="Display the field label next to the input in the agreement" />
      {t === 'number' && (
        <>
          <Select label="Format" value={draft.format} options={[{ value: 'integer', label: 'Integer' }, { value: 'decimal', label: 'Decimal' }, { value: 'currency', label: 'Currency (USD)' }]} onChange={v => onChange({ ...draft, format: v })} />
          <Checkbox
            label="Contract amount"
            checked={draft.contractAmount}
            onChange={c => onChange({ ...draft, contractAmount: c })}
            hint="On contract agreements, the value entered here is written to the contractor project's contract amount when the agreement is sent. Only one field per template."
          />
        </>
      )}
      {t === 'boolean' && (
        <Select label="Display As" value={draft.displayAs} options={[{ value: 'checkbox', label: 'Checkbox' }, { value: 'yes-no', label: 'Yes / No' }, { value: 'true-false', label: 'True / False' }]} onChange={v => onChange({ ...draft, displayAs: v })} />
      )}
      {(t === 'single-select' || t === 'multi-select') && (
        <>
          <TextArea label="Options (one per line)" rows={4} value={draft.options} placeholder={'Option 1\nOption 2\nOption 3'} onChange={v => onChange({ ...draft, options: v })} />
          <Checkbox label="Allow users to add new options" checked={draft.allowAddOptions} onChange={c => onChange({ ...draft, allowAddOptions: c })} />
        </>
      )}
      {t === 'signature' && (
        <Select label="Signature Type" value={draft.signatureType} options={[{ value: 'staff', label: 'Staff Signature' }, { value: 'contractor', label: 'Contractor Signature' }]} onChange={v => onChange({ ...draft, signatureType: v })} />
      )}
    </>
  )
}
