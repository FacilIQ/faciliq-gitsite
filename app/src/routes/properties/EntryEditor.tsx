import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { assignablePeople } from '../../lib/assignablePeople'
import PropertyFrame from './PropertyFrame'
import FieldValue from '../../components/FieldValue'
import EntryAttachments, { ATTACHMENT_FORMS } from './EntryAttachments'
import BuildingSystemPanel from './BuildingSystemPanel'
import SiteVisitPanel from './SiteVisitPanel'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { formatText } from '../../lib/textFormats'
import { blankEntry, classicRows, entryTitle, fieldIndex, isSmartHide, manifestFor, ownedFields, type ViewItem } from '../../lib/manifest'
import ClassicForm, { ClassicInput, type MergeSlot } from './ClassicForm'
import { defaultMerge, isSectionReport, reportFid } from './mergeRows'
import FormTools from '../../components/FormTools'
import { ENTRY_LOCK_CODES, keepTyping, rebase, refusals, refusedFor } from '../../lib/rebase'
import EditClashes, { ValueText, type Clash } from './EditClashes'
import { FORM_END, InSlot, SlotHost, SlotTarget, useSetSlotsReady } from './slots'
import { CONVERSION_REPORT, ConvertButton, ConvertedBanner, LinkedCard, TicketHistoryRow, parseConversion } from '../../ported/project-conversion/Conversion'
import type { ClassicRow } from '../../lib/manifest'
import {
  ASSET_LINKED_FORMS, BOX_SIGNATURES, SUBMIT_SIGNATURES, controlLock, fieldKind, formLabel, pageTitle, isEditableKind, looksLikeHtml,
  type Entry, type Field, type FieldKind, type FormData, type SignatureValue,
} from '../../lib/fields'
import {
  Button, Card, Checkbox, DateInput, EmptyState, ErrorState, FormField, Modal, MoneyInput, NumberInput,
  PageHeader, Select, Spinner, TextArea, TextInput,
} from '../../ui'

type Values = Record<string, unknown>

// RFPs / Contracts and Assignments on an existing CapEx project or R&M item (classic widget, lazy:
// it bundles SweetAlert and the classic page script).
const ContractingPanel = lazy(() => import('../../ported/project-contracting/ContractingPanel'))
// Change Orders, Invoices and Complete / Cancel on the same entries (classic widgets, lazy).
const ProjectPanels = lazy(() => import('../../ported/project-panels/ProjectPanels'))
const IncidentPanels = lazy(() => import('../../ported/incident-widgets/IncidentPanels'))
const CONTRACTING_FORMS = ['projects', 'maintenanceReq']

/** Where Cancel and the back link go: the record, on this form's tab. */
export function recordTabPath(recordId: string, form: string): string {
  return `/properties/${encodeURIComponent(recordId)}?tab=${encodeURIComponent(form)}`
}

function entryPath(recordId: string, form: string, entryId: string): string {
  return `/properties/${encodeURIComponent(recordId)}/${encodeURIComponent(form)}/${encodeURIComponent(entryId)}`
}

// ------------------------------------------------------------------ value helpers

function blankValue(kind: FieldKind): unknown {
  if (kind === 'boolean') return false
  if (kind === 'multiselect' || kind === 'relationship') return []
  if (kind === 'number' || kind === 'money') return null
  return ''
}

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (v === null || v === undefined || v === '') return null
  const n = Number(String(v).replace(/[,$\s]/g, ''))
  return Number.isFinite(n) ? n : null
}

function toIds(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(x => String(x))
  if (v === null || v === undefined || v === '') return []
  return [String(v)]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** ISO → the `yyyy-MM-ddTHH:mm` a datetime-local input wants, in the browser's zone. */
function isoToLocal(v: unknown): string {
  if (typeof v !== 'string' || !v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function localToIso(s: string): string | null {
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** What the Maestro is sent for one key: blanks become null except for text. */
export function outgoing(kind: FieldKind, v: unknown): unknown {
  if (kind === 'signature') return !!(v && typeof v === 'object' && (v as { pending?: boolean }).pending)
  if (v === '' && kind !== 'text' && kind !== 'memo') return null
  return v
}

export function initialValues(entry: Entry, blank: boolean): Values {
  const out: Values = {}
  for (const f of Object.values(entry.fields)) {
    out[f.key] = blank ? blankValue(fieldKind(f.type)) : f.unset ? null : f.value ?? null
  }
  return out
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** BAD_FIELDS detail names the keys; pick out the ones this entry has. */
export function badKeys(message: string, entry: Entry): string[] {
  const keys = Object.keys(entry.fields)
  const tokens = new Set(message.split(/[^A-Za-z0-9_]+/).filter(Boolean))
  return keys.filter(k => tokens.has(k))
}

// ------------------------------------------------------------------ field inputs

function ReadOnlyField({ field }: { field: Field }) {
  const kind = fieldKind(field.type)
  let body = <FieldValue field={field} empty="—" />
  if (kind === 'signature') {
    const s = (field.value || {}) as SignatureValue
    body = s.signed
      ? <>Signed{s.by ? ` by ${s.by}` : ''}{s.at ? ` on ${new Date(s.at).toLocaleString()}` : ''}</>
      : <span className="muted">Not signed</span>
  }
  return (
    <div className={`field${kind === 'memo' || kind === 'json' ? ' formgrid__wide' : ''}`}>
      <span className="field__label">{field.label}</span>
      <div className="field__static">{body}</div>
    </div>
  )
}

export function FieldInput({ field, value, onChange, error, editable, required }: {
  field: Field
  value: unknown
  onChange: (v: unknown) => void
  error?: string
  /** False renders the value read-only (not writable, manifest readOnly, HTML value, …). */
  editable: boolean
  required?: boolean
}) {
  const kind = fieldKind(field.type)
  if (!editable) return <ReadOnlyField field={field} />

  const common = { label: field.label, name: field.key, error, required }
  switch (kind) {
    case 'boolean':
      return <Checkbox label={required ? `${field.label} *` : field.label} name={field.key} error={error} checked={value === true} onChange={onChange} />
    case 'select': {
      const current = value === null || value === undefined ? '' : String(value)
      const options = [...(field.options ?? [])]
      if (current && !options.some(o => o.value === current)) {
        options.unshift({ value: current, label: field.display || current })
      }
      return <Select {...common} value={current} onChange={onChange} options={options} placeholder="" />
    }
    case 'multiselect': {
      const ids = toIds(value)
      const options = field.options ?? []
      return (
        <fieldset className={`field optgroup${error ? ' field--error' : ''}`}>
          <legend className="field__label">
            {field.label}
            {required && <span className="field__req" aria-hidden="true"> *</span>}
          </legend>
          {options.length === 0 && <p className="field__hint">{field.display || 'No options available.'}</p>}
          {options.map(o => (
            <Checkbox
              key={o.value}
              label={o.label}
              checked={ids.includes(o.value)}
              onChange={on => onChange(on ? [...ids, o.value] : ids.filter(id => id !== o.value))}
            />
          ))}
          {error && <p className="field__error">{error}</p>}
        </fieldset>
      )
    }
    case 'relationship': {
      const ids = toIds(value)
      const options = [...(field.options ?? [])]
      if (!field.multiple) {
        const current = ids[0] ?? ''
        if (current && !options.some(o => o.value === current)) options.unshift({ value: current, label: field.display || current })
        return <Select {...common} value={current} onChange={v => onChange(v ? [v] : [])} options={options} placeholder="" />
      }
      return <RelationshipPicker field={field} ids={ids} error={error} required={required} onChange={onChange} />
    }
    case 'date':
      return <DateInput {...common} value={typeof value === 'string' ? value.slice(0, 10) : ''} onChange={onChange} />
    case 'datetime':
      return (
        <FormField {...common}>
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              name={field.key}
              className="input"
              type="datetime-local"
              value={isoToLocal(value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={e => onChange(localToIso(e.target.value))}
            />
          )}
        </FormField>
      )
    case 'money':
      return <MoneyInput {...common} value={toNumber(value)} onChange={onChange} />
    case 'number':
      return <NumberInput {...common} value={toNumber(value)} onChange={onChange} />
    case 'memo':
      return (
        <TextArea
          {...common}
          className="formgrid__wide"
          value={value === null || value === undefined ? '' : String(value)}
          onChange={onChange}
        />
      )
    default:
      return <TextInput {...common} value={value === null || value === undefined ? '' : String(value)} onChange={onChange} />
  }
}

/** Several linked entries: a filter box over the offered entries, checked ones first. */
function RelationshipPicker({ field, ids, error, required, onChange }: {
  field: Field
  ids: string[]
  error?: string
  required?: boolean
  onChange: (v: unknown) => void
}) {
  const [q, setQ] = useState('')
  const options = field.options ?? []
  const needle = q.trim().toLowerCase()
  const shown = options
    .filter(o => ids.includes(o.value) || !needle || o.label.toLowerCase().includes(needle))
    .sort((a, b) => Number(ids.includes(b.value)) - Number(ids.includes(a.value)))
  return (
    <fieldset className={`field optgroup formgrid__wide${error ? ' field--error' : ''}`}>
      <legend className="field__label">
        {field.label}
        {required && <span className="field__req" aria-hidden="true"> *</span>}
      </legend>
      {options.length > 8 && (
        <input className="input" type="search" placeholder="Filter" aria-label={`Filter ${field.label}`} value={q} onChange={e => setQ(e.target.value)} />
      )}
      <div style={{ maxHeight: '22rem', overflowY: 'auto' }}>
        {shown.slice(0, 200).map(o => (
          <Checkbox
            key={o.value}
            label={o.label}
            checked={ids.includes(o.value)}
            onChange={on => onChange(on ? [...ids, o.value] : ids.filter(id => id !== o.value))}
          />
        ))}
        {shown.length > 200 && <p className="field__hint">{shown.length - 200} more: filter to find them.</p>}
        {options.length === 0 && <p className="field__hint">Nothing to choose from.</p>}
      </div>
      {error && <p className="field__error">{error}</p>}
    </fieldset>
  )
}

// ------------------------------------------------------------------ the editor

type Load =
  | { state: 'loading' }
  | { state: 'error'; error: ApiError }
  | { state: 'none'; reason: string }
  /** `creating`: a blank entry built from the manifest for a single-entry form with no entry. */
  | { state: 'ready'; entry: Entry; creating: boolean }

type Found = { entry: Entry; blank: boolean; creating?: boolean } | { none: string }

const isBlankValue = (v: unknown) =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)

/**
 * Whether the user can change this field here: the server says writable, the kind has an
 * input, the manifest does not mark it read-only (readOnly, or SMART_HIDE: view-only when set),
 * the Maestro does not list it in the form's readOnlyKeys (workflow steps), and the value is not an HTML snippet (a computed field; showing it stripped and saving that
 * back would corrupt it).
 */
function canEdit(item: ViewItem, server: Field | undefined, stored: Values, locked: string[]): boolean {
  const f = item.field
  if (locked.includes(f.key)) return false
  if (!f.writable || !isEditableKind(fieldKind(f.type), f) || item.mf?.readOnly || isSmartHide(item.mf)) return false
  // The tenant's field control, as the classic edit page applies it (CUSTOM on the stored values).
  if (controlLock(f, stored)) return false
  return !looksLikeHtml(server?.value) && !looksLikeHtml(server?.display)
}

/** Required on this tenant (Maestro), else as the manifest was generated. */
const isRequired = (item: ViewItem) => item.field.required ?? !!item.mf?.required

/** Document fields drawn as the classic upload box (the Maestro fieldUpload allowlist). */
const UPLOAD_FIELDS: Record<string, string[]> = { opsBudget: ['uploadBudget'], deposits: ['depositDocument'], financialSummaries: ['mimoGraph', 'financialSummaryDocument'], propertyInformation: ['propertyPhoto'], propertyInsuranceDocuments: ['document'], vendorContractorInfo: ['contractorLogo'], setupTopLevelAssets: ['companyLogo'], globalDocuments: ['document'], globalPhotos: ['document'] }
/** Upload fields classic leaves editable once set (Clear, then a new upload). */
const UPLOAD_CLEARABLE: Record<string, string[]> = { opsBudget: ['uploadBudget'], deposits: ['depositDocument'], financialSummaries: ['mimoGraph', 'financialSummaryDocument'], propertyInsuranceDocuments: ['document'], vendorContractorInfo: ['contractorLogo'], setupTopLevelAssets: ['companyLogo'], globalDocuments: ['document'], globalPhotos: ['document'] }

export interface EntryEditorProps {
  recordId: string
  /** The record the form is on: a property (default) or a contractor (Maestro kind "contractor"). */
  kind?: "property" | "contractor" | "settings" | "self"
  form: string
  /** An entry id, 'new' for a new entry on a multi form, or omitted for a single-entry form. */
  entryId?: string
  /** Shown above the form after a redirect (e.g. "Saved." after creating). */
  flash?: string
  /** Cancel's destination; omit to hide Cancel (inline use). */
  onCancel?: () => void
  /** Called with the saved entry; `created` when it did not exist before. */
  onSaved?: (entry: Entry, created: boolean) => void
  /** New project / R&M: the asset to preselect (e.g. opened from an asset). */
  initialAsset?: string
  /** Called with the entry's display name (entryTitle) once it loads and after each save; '' for a blank entry. */
  onTitle?: (title: string) => void
  /** Called with the loaded entry's id and classic's "Last Modified" ('' when unknown). */
  onModified?: (modified: string, entryId: string) => void
  /** Called when the entry gains or loses unsaved edits. */
  onDirtyChange?: (dirty: boolean) => void
  /** A cancelled incident report or a converted project: the page is view-only (its panels hide their adds too). */
  onLocked?: (locked: boolean) => void
  /** Individuals involved / witnesses: the incident report a new entry belongs to. */
  linkEntryId?: string
  /** What each merge-report row shows (the page's ported widgets), by row. */
  renderMerge?: (row: Extract<ClassicRow, { kind: 'merge' }>, entry: Entry, facts: Record<string, string>, draft: Values) => MergeSlot | null
  /** Buttons at the right of a section rule. */
  sectionTools?: (label: string) => ReactNode
  /** Rows a report puts just above a field's row (the contractor's ticket number history), by field key. */
  rowsAbove?: Record<string, ReactNode>
}

/**
 * Hints classic prints on a field its CUSTOM control shows read-only (in its own markup; other
 * locked fields lose their hint, e.g. a submitted incident's). Seen on Config 2026-12-10.
 */
// Help classic prints under a label the caller cannot edit (an invoice's Invoice paid, as the contractor sees it).
const HELP_WHEN_LOCKED: Record<string, string[]> = { contractorChangeOrders: ['cost'], setupTopLevelAssets: ['aiPhotoDrafts'], propertyInvoices: ['paymentComplete'], opsBudget: ['uploadBudget'] }

/** Drops the Assigned To options outside `ids`; people already picked stay. */
function limitAssignees(entry: Entry, ids: Set<string>) {
  const f = entry.fields.assignedUserRel
  if (!f?.options) return
  const picked = toIds(f.value)
  f.options = f.options.filter(o => ids.has(o.value) || picked.includes(o.value))
}

export function EntryEditor({ kind, recordId, form, entryId, flash, onCancel, onSaved, onTitle, onModified, onDirtyChange, onLocked, initialAsset, linkEntryId, renderMerge: mergeFor, sectionTools, rowsAbove }: EntryEditorProps) {
  const isNew = entryId === 'new'
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [saveQueued, setSaveQueued] = useState(false)
  const [base, setBase] = useState<Values>({})
  const [draft, setDraft] = useState<Values>({})
  const [saving, setSaving] = useState(false)
  const [banner, setBanner] = useState<{ tone: 'good' | 'alert' | 'warn'; text: ReactNode } | null>(flash ? { tone: 'good', text: flash } : null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [viewOnly, setViewOnly] = useState(false)
  /** Workflow fields this caller may not change here (Maestro `readOnlyKeys`). */
  const [lockedKeys, setLockedKeys] = useState<string[]>([])
  /** Rows a classic page script hides on this entry (Maestro `hiddenKeys`). */
  const [hiddenKeys, setHiddenKeys] = useState<string[]>([])
  const [hiddenOptions, setHiddenOptions] = useState<Record<string, string[]>>({})
  const [linked, setLinked] = useState<FormData['linked']>(null)
  const [facts, setFacts] = useState<Record<string, string>>({})
  /** The Submit signature this entry may still be signed through (projects, R&M), and why not. */
  const [submitInfo, setSubmitInfo] = useState<{ key: string; blocked: string } | null>(null)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  /** New project / R&M: the asset it is for (required, as on the classic page) and the choices. */
  const [assetId, setAssetId] = useState(initialAsset ?? '')
  const [assets, setAssets] = useState<{ value: string; label: string }[] | null>(null)
  const needsAsset = isNew && ASSET_LINKED_FORMS.includes(form)

  useEffect(() => {
    if (!needsAsset) return
    let live = true
    maestroGet<FormData>('form', { recordId, form: 'assets' })
      .then(d => {
        if (!live) return
        const name = (e: Entry) => String(e.fields.displayName?.display || e.fields.assetName?.display || e.id)
        setAssets(d.entries
          .filter(e => e.fields.hideAsset?.value !== true)
          .map(e => ({ value: e.id, label: name(e) }))
          .sort((a, b) => a.label.localeCompare(b.label)))
      })
      .catch(() => { if (live) setAssets([]) })
    return () => { live = false }
  }, [needsAsset, recordId])
  const seq = useRef(0)
  // Fields the user and someone else both changed since the entry was read: the user picks.
  const [clashes, setClashes] = useState<Clash[]>([])
  // Fields the Maestro called changed although they read back as loaded: not compared again.
  const uncompared = useRef<string[]>([])
  const draftRef = useRef<Values>({})
  draftRef.current = draft
  // A ref, so a new callback identity does not re-run adopt or the fetch effect.
  const titleRef = useRef(onTitle)
  titleRef.current = onTitle
  const modifiedRef = useRef(onModified)
  modifiedRef.current = onModified

  const adopt = useCallback((source: Entry, blank: boolean, creating = false) => {
    // A new entry borrows an existing entry's fields for their types and options only:
    // strip its values so nothing of that entry shows, read-only fields included.
    const entry: Entry = blank
      ? {
          id: 'new',
          fields: Object.fromEntries(Object.values(source.fields).map(f => [
            // `active` is the borrowed entry's verdict (read-only once it holds a value); a blank entry has none.
            f.key, { ...f, value: blankValue(fieldKind(f.type)), display: '', ...(f.control ? { control: { ...f.control, active: false } } : {}) },
          ])),
        }
      : source
    const values = initialValues(entry, blank)
    setBase(values)
    setDraft(values)
    setFieldErrors({})
    setClashes([])
    setLoad({ state: 'ready', entry, creating })
    titleRef.current?.(blank || creating ? '' : entryTitle(form, entry))
  }, [form])

  useEffect(() => {
    const mine = ++seq.current
    setLoad({ state: 'loading' })
    const manifest = manifestFor(form)
    // The Maestro says per form whether the caller may save; the UI follows it (the server re-checks).
    let readOnly = false
    let locked: string[] = []
    let hidden: string[] = []
    let hiddenOpts: Record<string, string[]> = {}
    let submit: { key: string; blocked: string } | null = null
    let link: FormData['linked'] = null
    let fact: Record<string, string> = {}
    let modified = ''
    const run = async (): Promise<Found> => {
      if (entryId && !isNew) {
        const data = await maestroGet<FormData>('form', { recordId, form, entryId, ...(kind && kind !== "property" ? { kind } : {}) })
        readOnly = data.canEdit === false
        locked = data.readOnlyKeys ?? []
        hidden = data.hiddenKeys ?? []
        hiddenOpts = data.hiddenOptions ?? {}
        submit = data.submit ?? null
        link = data.linked ?? null
        fact = data.facts ?? {}
        modified = data.modified ?? ''
        const entry = data.entries[0]
        return entry ? { entry, blank: false } : { none: 'This entry was not found.' }
      }
      const list = await maestroGet<FormData>('form', { recordId, form, ...(kind && kind !== "property" ? { kind } : {}), ...(isNew && ASSET_LINKED_FORMS.includes(form) ? { newDefaults: '1' } : {}) })
      readOnly = list.canEdit === false
      locked = list.readOnlyKeys ?? []
      hidden = list.hiddenKeys ?? []
      hiddenOpts = list.hiddenOptions ?? {}
      fact = list.facts ?? {}
      modified = list.modified ?? ''
      const first = list.entries[0]
      if (isNew && readOnly) return { none: 'You have view-only access to this form.' }
      if (!isNew) {
        if (first) return { entry: first, blank: false }
        // Single-entry form with no entry yet: the blank form comes from the manifest.
        return manifest
          ? { entry: blankEntry(manifest), blank: false, creating: true }
          : { none: 'This form has no entry for this property yet.' }
      }
      // A new entry needs the form's fields and options: borrow them from an existing entry
      // (the server's types, options and writable flags), else build them from the manifest.
      if (!first) {
        // The property's first project: the Maestro sends the fields and people, without values.
        if (list.template) return { entry: list.template, blank: true }
        return manifest
          ? { entry: blankEntry(manifest), blank: false }
          : { none: 'The first entry on this form cannot be added here yet. Use the classic FacilIQ page.' }
      }
      // A contractor-record form serves its own blank entry for a new row (+ Contact, staff or contractor).
      // Settings forms answer a no-entryId read with the new entry's own writable rows (a new profile's connection rows).
      if (kind === 'self' || kind === 'contractor' || kind === 'settings') return { entry: first, blank: true }
      const one = await maestroGet<FormData>('form', { recordId, form, entryId: first.id })
      // A new entry may be submitted as it is created; the Maestro checks the type rule on save.
      if (one.submit) submit = { key: one.submit.key, blocked: '' }
      return { entry: one.entries[0] ?? first, blank: true }
    }
    // Assigned To on an action item lists every user: leave only the people this user may assign here
    // (classic action-item-groups-mr). On a failed read the list stays whole; the save checks again.
    const allowed = form === 'actionItemsForm' && kind === undefined ? assignablePeople(recordId).catch(() => null) : null
    run()
      .then(async r => {
        const people = allowed && await allowed
        if (people && !('none' in r)) limitAssignees(r.entry, new Set(people.map(p => p.userId)))
        if (mine !== seq.current) return
        setViewOnly(readOnly)
        setLockedKeys(locked)
        setHiddenKeys(hidden)
        setHiddenOptions(hiddenOpts)
        setLinked(link)
        setFacts(fact)
        setSubmitInfo(readOnly ? null : submit)
        if ('none' in r) setLoad({ state: 'none', reason: r.none })
        else {
          adopt(r.entry, r.blank, !!r.creating)
          // Filled in, not saved yet: the user sees who gets the project and can choose someone else.
          const supervisor = isNew && fact.defaultSupervisor
          if (supervisor && r.entry.fields.rfpRecipent?.options?.some(o => o.value === supervisor)) {
            setDraft(d => ({ ...d, rfpRecipent: [supervisor] }))
          }
          if (!r.blank && !r.creating) modifiedRef.current?.(modified, r.entry.id)
        }
      })
      .catch((e: unknown) => {
        if (mine !== seq.current) return
        setLoad({ state: 'error', error: e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.') })
      })
    return () => { if (mine === seq.current) seq.current++ }
  }, [kind, recordId, form, entryId, isNew, attempt, adopt])

  const dirty = Object.keys(draft).some(k => !same(draft[k], base[k]))
  const dirtyRef = useRef(onDirtyChange)
  dirtyRef.current = onDirtyChange
  useEffect(() => { dirtyRef.current?.(dirty) }, [dirty])
  // Classic (incident-report-master-merge cancel.ts): a Cancelled incident report is view-only.
  const irCancelled = form === 'incidentReport' && base.irStatus === 'Cancelled'
  // Classic (capex-rm-project-conversion): the project a conversion left behind is kept for reference,
  // read only for everyone (its values plain, no Save, no section add buttons).
  const conversion = useMemo(() => parseConversion(facts.conversion), [facts.conversion])
  const converted = !!conversion?.converted
  const lockedRef = useRef(onLocked)
  lockedRef.current = onLocked
  useEffect(() => { lockedRef.current?.(irCancelled || converted) }, [irCancelled, converted])

  // The page's panels draw into this form's rows once it has drawn (or with no form, in their cards).
  const setSlotsReady = useSetSlotsReady()
  useEffect(() => { if (load.state !== 'loading') setSlotsReady(true) }, [load.state, setSlotsReady])

  // A report's own Submit sets fields, then saves once they are in the draft (save is read through a ref:
  // it is declared after the early returns).
  const saveRef = useRef<((e: FormEvent | null) => Promise<void>) | null>(null)
  useEffect(() => {
    if (!saveQueued) return
    setSaveQueued(false)
    void saveRef.current?.(null)
  }, [saveQueued])
  if (load.state === 'loading') return <div className="dt__state"><Spinner /></div>
  if (load.state === 'error') {
    const title = load.error.code === 'NOT_FOUND' ? 'Not found' : 'This entry did not load'
    return <ErrorState title={title} message={load.error.message} onRetry={() => setAttempt(n => n + 1)} />
  }
  if (load.state === 'none') {
    return <EmptyState title="Nothing to edit" message={load.reason} action={onCancel && <Button variant="secondary" onClick={onCancel}>Back</Button>} />
  }

  const entry = load.entry
  // Cancelled: classic keeps the controls drawn but makes every field cell inert, and hides Save.
  const ro = viewOnly || converted
  const locked = ro || irCancelled
  const creating = isNew || load.creating
  const fields = Object.values(entry.fields)
  const changed = fields.filter(f => !same(draft[f.key], base[f.key]))
  // Manifest sections, evaluated against the live draft so showWhen follows the user's edits.
  // Fields the tenant's field control hides (HIDDEN_DEFAULT, or CUSTOM hidden for the stored values).
  // Classic rows: headers, fields, merge-report slots, in layout order, for the live draft.
  const liveHidden = [...hiddenKeys, ...scriptHiddenKeys(form, entry, draft)]
  // Classic (fsm-signature) takes the Submit for approval header away with its unsigned box while the
  // entry cannot be submitted (a later year's CapEx project).
  const submitSig = entry.fields[submitInfo?.key ?? (SUBMIT_SIGNATURES[form] || 'fsmSubmit')]?.value as SignatureValue | undefined
  const noSubmitYet = (form === 'projects' || form === 'maintenanceReq') && !creating && !submitSig?.signed && (!submitInfo || !!submitInfo.blocked)
  const rows = incidentLayout(form, classicRows(form, entry, draft, liveHidden, storedValues(base, facts)), liveHidden)
    .filter(r => r.kind !== 'field' || controlLock(r.item.field, base) !== 'hidden')
    .filter(r => !(noSubmitYet && r.kind === 'section' && /^submit for approval$/i.test(r.label.trim())))
  const hasConversionRow = rows.some(r => r.kind === 'merge' && reportFid(r.mf) === CONVERSION_REPORT)
  const firstSection = conversion && hasConversionRow && !creating ? {
    tools: conversion.offer ? <ConvertButton recordId={recordId} form={form} entryId={entry.id} /> : null,
    lead: <TicketHistoryRow key="pcvHistory" recordId={recordId} form={form} entryId={entry.id} />,
    aside: conversion.linked ? <LinkedCard html={conversion.linked} /> : null,
    endsAt: isSectionReport,
  } : null
  const items = rows.flatMap(r => r.kind === 'field' ? [r.item] : [])
  const startSubmit = () => {
    const missing = missingRequired()
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map(i => [i.field.key, 'Required.'])))
      setBanner({ tone: 'alert', text: `Not submitted. Fill in: ${missing.map(i => i.field.label).join(', ')}.` })
      return
    }
    setConfirmSubmit(true)
  }
  // Merge-report rows: the page's own renderer first, then the classic report's SPA counterpart.
  const manifest = manifestFor(form)
  const mIdx = manifest ? fieldIndex(manifest) : null
  const fieldNode = (key: string): ReactNode => {
    const field = entry.fields[key]
    if (!field) return null
    const mf = mIdx?.get(key)
    const item: ViewItem = { field: mf ? { ...field, label: mf.label } : field, mf, visibility: 'shown' }
    return <ClassicInput item={item} value={draft[key]} error={fieldErrors[key]} editable={editable(item)} onChange={v => change(key, v)} hiddenOptions={hiddenOptions[key]} pillStatus={form === 'projects' || form === 'maintenanceReq'} />
  }
  const renderMerge = (r: Extract<ClassicRow, { kind: 'merge' }>): MergeSlot | null => {
    const own = mergeFor?.(r, entry, facts, draft)
    if (own !== undefined && own !== null) return own
    return defaultMerge(r, {
      recordId, form, entry, draft, linked, facts,
      canWrite: !locked,
      reload: () => setAttempt(n => n + 1),
      isDirty: () => Object.keys(draftRef.current).some(k => !same(draftRef.current[k], base[k])),
      setField: change,
      canEditKey: (key: string) => {
        const field = entry.fields[key]
        if (!field) return false
        const mf = mIdx?.get(key)
        return editable({ field, mf, visibility: 'shown' })
      },
      owned: k => ownedFields(form, k, draft),
      hiddenOptions,
      fieldNode,
      submit: { key: submitKey, can: canSubmit && !submitInfo?.blocked, start: startSubmit },
      saveSoon: () => setSaveQueued(true),
    })
  }
  const editable = (item: ViewItem) => {
    const k = item.field.key
    if (ro || fieldKind(item.field.type) !== 'signature') return !ro && canEdit(item, entry.fields[k], base, lockedKeys)
    // Submit IR: its box is the submit (confirm, then save with submit), as classic's box + Save.
    if (form === 'incidentReport' && k === submitKey) {
      // Signed: classic keeps it a checked box its signer (or a super) can untick; the Maestro
      // accepts only clearing it (CLEAR_ONLY_SIGNATURES). Unsigned: its box is the submit.
      const sv = base[k] as (SignatureValue & { canClear?: boolean }) | undefined
      if (sv?.signed) return !lockedKeys.includes(k) && !!item.field.writable && sv.canClear !== false && !controlLock(item.field, base)
      // A cancelled report draws the box too (its cell is inert), as classic.
      return (canSubmit || (irCancelled && !!submitInfo && !ro && !submitSigned)) && !submitInfo?.blocked
    }
    // A box signature (Completed on an incident): ticked or unticked in place, as classic.
    if ((BOX_SIGNATURES[form] ?? []).includes(k)) return !lockedKeys.includes(k) && !!item.field.writable && !controlLock(item.field, base)
    return false
  }
  const submitKey = submitInfo?.key ?? SUBMIT_SIGNATURES[form]
  const submitSigned = !!(entry.fields[submitKey]?.value as SignatureValue | undefined)?.signed
  const canSubmit = !!submitInfo && !locked && !submitSigned
  const anyWritable = !irCancelled && items.some(editable)
  // Classic signs Submit in its own form row (fsm signature report); the bar keeps it when there is none.
  const hasSubmitRow = rows.some(r => r.kind === 'merge' && reportFid(r.mf) === 'fsmSignature')

  /**
   * Required fields the user must fill before saving: required in the manifest, shown for the
   * current values (not merely "unknown" because a controller is missing), and editable here.
   * Checkboxes are skipped (unchecked is a value), as are signatures, documents and
   * relationships, which have no input on this screen.
   */
  function missingRequired(): ViewItem[] {
    // Vendor/Contractor Info: classic lifts Required while "Set as archived" is ticked (AGENTS.md).
    if (form === 'vendorContractorInfo' && draft.archived === true) return []
    // User Profiles: the same while Archived (resetUser) is ticked (user-prof-loc-and-title).
    if (form === 'userProfiles' && draft.resetUser === true) return []
    return items.filter(i =>
      isRequired(i) && i.visibility === 'shown' && editable(i)
      && fieldKind(i.field.type) !== 'boolean' && isBlankValue(draft[i.field.key]))
  }

  saveRef.current = (e: FormEvent | null) => save(e)
  /**
   * A save was refused because the entry changed while it was being edited: read it again and put the
   * user's changes back on top. Says what happened; true when the refusal is explained that way.
   */
  async function mergeFresh(apiErr: ApiError): Promise<boolean> {
    const whole = ENTRY_LOCK_CODES.includes(apiErr.code)
    const refused = refusedFor(apiErr.code === 'BAD_FIELDS' ? refusals(apiErr.message) : {})
    if (creating || (!whole && !refused.changed.length && !refused.locked.length)) return false
    const data = await maestroGet<FormData>('form', {
      recordId, form, ...(entryId && !isNew ? { entryId } : {}), ...(kind && kind !== 'property' ? { kind } : {}),
    })
    const next = data.entries[0]
    if (!next) return false
    const nextBase = initialValues(next, false)
    const nextLocked = [...(data.readOnlyKeys ?? []), ...refused.locked]
    const now = draftRef.current
    const r = rebase(base, now, nextBase, k => {
      const field = next.fields[k]
      if (whole || data.canEdit === false || !field || nextLocked.includes(k) || (data.hiddenKeys ?? []).includes(k)) return false
      if (fieldKind(field.type) === 'signature') return !!field.writable && !controlLock(field, nextBase)
      return canEdit({ field, mf: mIdx?.get(k), visibility: 'shown' }, field, nextBase, nextLocked)
    })
    uncompared.current = refused.changed.filter(k => same(base[k], nextBase[k]))
    const nameOf = (k: string) => mIdx?.get(k)?.label || items.find(i => i.field.key === k)?.field.label || entry.fields[k]?.label || k
    const typed = (k: string) => <ValueText field={entry.fields[k]} value={now[k]} />
    setBase(nextBase)
    setDraft(r.draft)
    setFieldErrors({})
    setViewOnly(data.canEdit === false)
    setLockedKeys(nextLocked)
    setHiddenKeys(data.hiddenKeys ?? [])
    setHiddenOptions(data.hiddenOptions ?? {})
    setFacts(data.facts ?? {})
    setSubmitInfo(data.canEdit === false ? null : data.submit ?? null)
    setLoad({ state: 'ready', entry: next, creating: false })
    setClashes(r.clashes.map(k => ({ key: k, label: nameOf(k), field: next.fields[k], mine: now[k], theirs: nextBase[k] })))
    if (data.modified) modifiedRef.current?.(data.modified, next.id)
    // Save stays on screen at the foot of a long form; the explanation is at its head.
    setTimeout(() => document.querySelector('.cform > .banner')?.scrollIntoView({ block: 'center' }), 0)
    const left = Object.keys(r.draft).some(k => !same(r.draft[k], nextBase[k]))
    if (!r.lost.length && !r.clashes.length && !whole) {
      setBanner({ tone: 'warn', text: 'Not saved: this entry was updated while you were editing. Your changes are still here. Save again.' })
      return true
    }
    setBanner({ tone: 'alert', text: <>
      {whole && <div>{apiErr.message}</div>}
      {r.lost.map(k => <div key={k}>{nameOf(k)} was locked while you were editing. Your change to it ({typed(k)}) was not saved.</div>)}
      {r.clashes.length > 0 && <div>Not saved. {r.clashes.map(nameOf).join(', ')} changed while you were editing. Choose which to keep below, then save.</div>}
      {!r.clashes.length && left && <div>Your other changes are still here and not saved yet. Save again to keep them.</div>}
    </> })
    return true
  }

  function settle(c: Clash, keepMine: boolean) {
    setDraft(d => ({ ...d, [c.key]: keepMine ? d[c.key] : c.theirs }))
    const rest = clashes.filter(x => x.key !== c.key)
    setClashes(rest)
    if (!rest.length) setBanner(null)
  }

  async function save(e: FormEvent | null, submit = false) {
    e?.preventDefault()
    setConfirmSubmit(false)
    if (clashes.length) {
      setBanner({ tone: 'alert', text: `Not saved. Choose which to keep for: ${clashes.map(c => c.label).join(', ')}.` })
      return
    }
    if (needsAsset && !assetId) {
      setFieldErrors({ __asset: 'Required.' })
      setBanner({ tone: 'alert', text: 'Not saved. Choose the asset this is for.' })
      return
    }
    if (changed.length === 0 && !submit) {
      setBanner({ tone: 'good', text: 'Nothing changed.' })
      return
    }
    const missing = missingRequired()
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map(i => [i.field.key, 'Required.'])))
      setBanner({ tone: 'alert', text: `Not saved. Fill in: ${missing.map(i => i.field.label).join(', ')}.` })
      return
    }
    // Classic's text formats (phone, state, zip, URL, email): its value as classic would store it,
    // and classic's message when it cannot be read (the platform refuses such a value).
    const formatted: Values = {}
    const badFormat: Record<string, string> = {}
    for (const f of changed) {
      const tf = mIdx?.get(f.key)?.textFormat
      if (!tf || tf === 'NONE' || typeof draft[f.key] !== 'string') continue
      const r = formatText(tf, draft[f.key] as string)
      if (r.error) badFormat[f.key] = r.error
      else formatted[f.key] = r.value
    }
    if (Object.keys(badFormat).length) {
      setFieldErrors(badFormat)
      setBanner({ tone: 'alert', text: `Not saved. Check: ${changed.filter(f => badFormat[f.key]).map(f => f.label).join(', ')}.` })
      return
    }
    const values: Values = {}
    for (const f of changed) values[f.key] = outgoing(fieldKind(f.type), f.key in formatted ? formatted[f.key] : draft[f.key])
    // What the page loaded for these fields: the Maestro refuses the save when one holds something else now.
    const seen: Values = {}
    if (!creating) for (const f of changed) if (!uncompared.current.includes(f.key)) seen[f.key] = base[f.key] ?? null
    const sent = draft
    setSaving(true)
    setBanner(null)
    setFieldErrors({})
    try {
      const saved = await maestroPost<Entry>('save', {
        ...(kind && kind !== "property" ? { kind } : {}),
        recordId,
        form,
        ...(creating ? {} : { entryId: entry.id }),
        ...(creating && linkEntryId ? { linkEntryId } : {}),
        values,
        ...(creating ? {} : { seen }),
        ...(needsAsset ? { assetId } : {}),
        ...(submit ? { submit: true } : {}),
      })
      const typing = draftRef.current
      adopt(saved, false)
      // Typed while the save was running: still there, still unsaved.
      setDraft(d => keepTyping(d, sent, typing))
      if (submit) setSubmitInfo(null)
      setBanner({ tone: 'good', text: submit ? 'Saved and submitted for approval.' : 'Saved.' })
      const at = (saved as Entry & { modified?: string }).modified
      if (at) modifiedRef.current?.(at, saved.id)
      onSaved?.(saved, creating)
      // Opened by a project's + Invoice (close=1): close after the save, as classic's refreshandclose
      // does; the project page re-saves when this tab closes.
      if (new URLSearchParams(window.location.search).get('close') === '1') setTimeout(() => window.close(), 600)
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : new ApiError(err instanceof Error ? err.message : 'Save failed.')
      if (await mergeFresh(apiErr).catch(() => false)) return
      if (apiErr.code === 'REQUIRED') {
        const keys = badKeys(apiErr.message, entry)
        setFieldErrors(Object.fromEntries(keys.map(k => [k, 'Required.'])))
        const labels = keys.map(k => items.find(i => i.field.key === k)?.field.label || entry.fields[k]?.label || k)
        setBanner({ tone: 'alert', text: `Not saved. Fill in: ${labels.join(', ')}.` })
      } else if (apiErr.code === 'BAD_FIELDS') {
        const keys = badKeys(apiErr.message, entry)
        const errs: Record<string, string> = {}
        for (const k of keys) errs[k] = 'This field could not be saved.'
        setFieldErrors(errs)
        const labels = keys.map(k => items.find(i => i.field.key === k)?.field.label || entry.fields[k]?.label || k)
        setBanner({ tone: 'alert', text: labels.length ? `Not saved. Check: ${labels.join(', ')}.` : 'Not saved. Some fields could not be set.' })
      } else {
        setBanner({ tone: 'alert', text: apiErr.message })
      }
    } finally {
      setSaving(false)
    }
  }

  function change(key: string, v: unknown) {
    // Unsigned Submit IR: ticking it is the submit. A signed one is a plain box (its signer unticks it).
    if (form === 'incidentReport' && key === submitKey && !(base[key] as SignatureValue | undefined)?.signed) {
      if ((v as { pending?: boolean } | null)?.pending) startSubmit()
      return
    }
    setDraft(d => ({ ...d, [key]: v }))
    if (fieldErrors[key]) {
      setFieldErrors(errs => {
        const next = { ...errs }
        delete next[key]
        return next
      })
    }
  }

  return (
    <form className="cform" onSubmit={save} noValidate>
      {/* Panels that classic puts at the head of the form (the vendor packet banner). */}
      <SlotTarget name="formTop" />
      {banner && (
        <div className={`banner banner--${banner.tone}`} role={banner.tone === 'alert' ? 'alert' : 'status'}>
          {banner.text}
        </div>
      )}
      <EditClashes clashes={clashes} onPick={settle} />
      {needsAsset && (
        <section className="fsection">
          <div className="formgrid">
            <Select
              label="Asset"
              name="__asset"
              required
              error={fieldErrors.__asset}
              value={assetId}
              onChange={v => { setAssetId(v); setFieldErrors(e => { const n = { ...e }; delete n.__asset; return n }) }}
              options={assets ?? []}
              placeholder={assets === null ? 'Loading…' : ''}
            />
          </div>
        </section>
      )}
      {rows.length === 0 && <p className="muted">This form has no fields to show here.</p>}
      {converted && !hasConversionRow && <ConvertedBanner form={form} destination={conversion?.destination ?? null} />}
      <div ref={irCancelled ? inertFieldCells : undefined}>
      <ClassicForm
        rows={rows}
        draft={draft}
        errors={fieldErrors}
        editable={editable}
        helpShown={item => editable(item) || (converted && !viewOnly && canEdit(item, entry.fields[item.field.key], base, lockedKeys)) || (HELP_WHEN_LOCKED[form] ?? []).includes(item.field.key)}
        required={isRequired}
        onChange={change}
        renderMerge={renderMerge}
        sectionTools={sectionTools}
        firstSection={firstSection}
        rowsAbove={rowsAbove}
        hiddenOptions={hiddenOptions}
        pillStatus={form === 'projects' || form === 'maintenanceReq' || form === 'incidentReport'}
        hideUnsignedButtons={irCancelled}
        upload={!locked && !creating && UPLOAD_FIELDS[form] ? { keys: UPLOAD_FIELDS[form], recordId, form, entryId: entry.id, clearable: UPLOAD_CLEARABLE[form] } : null}
      />
      </div>
      <SlotTarget name={FORM_END} />
      {(anyWritable || onCancel) && (
        <div className="formactions">
          {anyWritable && (
            <Button type="submit" loading={saving} disabled={changed.length === 0}>
              Save
            </Button>
          )}
          {canSubmit && !hasSubmitRow && (
            <Button
              variant="secondary"
              disabled={saving || !!submitInfo?.blocked}
              title={submitInfo?.blocked || undefined}
              onClick={startSubmit}
            >
              {changed.length ? 'Save and submit for approval' : 'Submit for approval'}
            </Button>
          )}
          {canSubmit && submitInfo?.blocked && <span className="muted">{submitInfo.blocked}</span>}
          {anyWritable && changed.length > 0 && !saving && (
            <Button variant="ghost" onClick={() => { setDraft(base); setFieldErrors({}); setClashes([]) }}>Undo changes</Button>
          )}
          {/* Nothing to cancel on a read-only form: the same button closes it. */}
          {onCancel && <Button variant="secondary" onClick={onCancel}>{anyWritable || canSubmit ? 'Cancel' : 'Close'}</Button>}
          {changed.length > 0 && <span className="muted">{changed.length} unsaved change{changed.length === 1 ? '' : 's'}</span>}
        </div>
      )}
      <Modal
        open={confirmSubmit}
        title="Submit for approval?"
        onClose={() => setConfirmSubmit(false)}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmSubmit(false)}>Cancel</Button>
          <Button loading={saving} onClick={() => void save(null, true)}>Submit</Button>
        </>}
      >
        <p>You won't be able to undo this after submitting, and will no longer be able to edit the {form === 'projects' ? 'project' : form === 'incidentReport' ? 'incident report' : 'request'}.</p>
      </Modal>
    </form>
  )
}

/**
 * The incident report page as incident-report-master-merge arranges it: Claims above the
 * Submit / Complete Report section, Status above Submit IR, and the Complete Report header gone
 * when the Completed signature is hidden.
 */
function incidentLayout<R extends { kind: string; id: string; label?: string; item?: ViewItem; mf?: { mergeReport?: { id?: string } } }>(form: string, rows: R[], hidden: string[]): R[] {
  if (form !== 'incidentReport') return rows
  let out = rows.slice()
  const isSect = (r: R, re: RegExp) => r.kind === 'section' && re.test(String(r.label ?? '').trim())
  if (hidden.includes('jobCompleted')) out = out.filter(r => !isSect(r, /^complete report$/i))
  const move = (pick: (r: R) => boolean, before: (r: R) => boolean) => {
    const i = out.findIndex(pick)
    if (i < 0) return
    const [row] = out.splice(i, 1)
    const j = out.findIndex(before)
    if (j < 0) out.splice(i, 0, row)
    else out.splice(j, 0, row)
  }
  move(r => r.kind === 'merge' && /incidentRmAdd/.test(String(r.mf?.mergeReport?.id ?? '')), r => isSect(r, /^(submit|complete) report$/i))
  move(r => r.kind === 'merge' && /incidentReportMasterMerge/.test(String(r.mf?.mergeReport?.id ?? '')), r => (r.kind === 'merge' && /incidentRmAdd/.test(String(r.mf?.mergeReport?.id ?? ''))) || isSect(r, /^(submit|complete) report$/i))
  move(r => r.item?.field.key === 'irStatus', r => r.item?.field.key === 'submitSig')
  return out
}

/**
 * The stored values a field control tests, with the hidden signature the Maestro reports as a fact
 * (R&M: "Invoice & Warranty" shows once Higherup approval is signed).
 */
function storedValues(base: Values, facts: Record<string, string>): Values {
  if (!facts.higherupApproval || 'higherupApproval' in base) return base
  return { ...base, higherupApproval: { signed: facts.higherupApproval === 'signed' } }
}

/**
 * Rows a classic page script shows or hides as the user edits (the Maestro's hiddenKeys are only
 * the stored state). Default asset: "Custom property types" only while Property types is Custom
 * (def-asset-building-system-fields-select finds the Custom radio by its label).
 */
function scriptHiddenKeys(form: string, entry: Entry, draft: Record<string, unknown>): string[] {
  // Classic hides the raw "Converted to" address on every project page: the banner names the project.
  if (form === 'projects' || form === 'maintenanceReq') return ['convertedToUrl']
  if (form !== 'defaultAssets' || !entry.fields.ptScope || !entry.fields.propertyTypes) return []
  const v = draft.ptScope
  const picked = Array.isArray(v) ? v.map(String) : v == null || v === '' ? [] : [String(v)]
  const custom = (entry.fields.ptScope.options ?? []).find(o => String(o.label).trim() === 'Custom')
  return custom && picked.includes(String(custom.value)) ? [] : ['propertyTypes']
}

/** Route: /properties/:id/:form/:entryId ('new' creates on a multi form). */
/**
 * A cancelled incident report (classic cancel.ts lockPage): every cell that holds a field control is
 * inert, rather than disabled, so the values still read as the form draws them. Merge-report slots
 * (lists, claims) are not field cells and stay live, as on classic. Re-applied as rows redraw.
 */
const inertObservers = new WeakMap<HTMLElement, MutationObserver>()
function inertFieldCells(el: HTMLDivElement | null): void {
  if (!el) return
  inertObservers.get(el)?.disconnect()
  const apply = () => {
    el.querySelectorAll<HTMLElement>('input:not([type=hidden]), select, textarea, button').forEach(c => {
      if (c.closest('.rform__slotbody, .rform__mergebody')) return
      const cell = c.closest('td')
      const target = cell && el.contains(cell) ? cell : c
      if (!target.hasAttribute('inert')) target.setAttribute('inert', '')
    })
  }
  apply()
  const obs = new MutationObserver(apply)
  obs.observe(el, { childList: true, subtree: true })
  inertObservers.set(el, obs)
}

export default function EntryEditorPage() {
  const { id = '', form = '', entryId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const flash = (location.state as { flash?: string } | null)?.flash
  const back = recordTabPath(id, form)
  const label = formLabel(form)
  // The entry's name once it loads (projects: ticket · title; assets: display name); the form
  // label until then and when the entry has none. Reset when the route moves to another entry.
  const routeKey = `${id}|${form}|${entryId}`
  const [named, setNamed] = useState<{ key: string; title: string }>({ key: routeKey, title: '' })
  const entryName = named.key === routeKey ? named.title : ''
  const onTitle = useCallback((title: string) => setNamed({ key: routeKey, title }), [routeKey])
  // Set once the entry has loaded: no History / Print / PDF for one that did not.
  const [meta, setMeta] = useState<{ key: string; modified: string } | { key: ''; modified: '' }>({ key: '', modified: '' })
  const onModified = useCallback((modified: string) => setMeta({ key: routeKey, modified }), [routeKey])
  // A contracting write changes the entry (status, amounts): read it again, as the classic page reloaded.
  const [revision, setRevision] = useState(0)
  // An editor save can change building-system fields too: the asset's Building system card re-reads.
  const [saves, setSaves] = useState(0)
  const [irLocked, setIrLocked] = useState(false)
  const dirtyRef = useRef(false)
  const isDirty = useCallback(() => dirtyRef.current, [])
  const contracting = CONTRACTING_FORMS.includes(form) && entryId !== 'new'
  const attachments = ATTACHMENT_FORMS.includes(form) && entryId !== 'new'
  const incident = form === 'incidentReport' && entryId !== 'new'
  const asset = form === 'assets' && entryId !== 'new'
  const siteVisit = form === 'siteVisits' && entryId !== 'new'

  // Classic draws the entry under the property's record page: name bar, header, record tabs.
  return (
    <PropertyFrame recordId={id} tab={form}>
      <SlotHost key={routeKey}>
      <PageHeader
        title={entryId === 'new' ? `New ${label} entry` : pageTitle(form)}
        documentTitle={entryName || undefined}
        actions={entryId !== 'new' && meta.key === routeKey && <FormTools recordId={id} entryId={entryId} title={entryName || label} modified={meta.modified} />}
      />
      <Card>
        <EntryEditor
          key={`${id}|${form}|${entryId}|${revision}`}
          recordId={id}
          form={form}
          entryId={entryId}
          flash={flash}
          onCancel={() => navigate(back)}
          onTitle={onTitle}
          onModified={onModified}
          onDirtyChange={d => { dirtyRef.current = d }}
          onLocked={setIrLocked}
          initialAsset={new URLSearchParams(location.search).get('asset') ?? undefined}
          linkEntryId={new URLSearchParams(location.search).get('link') ?? undefined}
          onSaved={(saved, created) => {
            if (created) navigate(entryPath(id, form, saved.id), { replace: true, state: { flash: 'Created.' } })
            else setSaves(n => n + 1)
          }}
        />
      </Card>
      {contracting && (() => {
        const panel = (bare: boolean) => (
          <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
            <ContractingPanel
              recordId={id}
              form={form as 'projects' | 'maintenanceReq'}
              entryId={entryId}
              revision={revision}
              onChanged={() => setRevision(n => n + 1)}
              bare={bare}
            />
          </Suspense>
        )
        return <InSlot name="contracting" fallback={manifestFor(form) ? null : <Card>{panel(false)}</Card>}>{panel(true)}</InSlot>
      })()}
      {siteVisit && <InSlot name="siteVisit" fallback={<Card><SiteVisitPanel key={`${routeKey}|${saves}`} recordId={id} entryId={entryId} /></Card>}><SiteVisitPanel key={`${routeKey}|${saves}`} recordId={id} entryId={entryId} /></InSlot>}
      {asset && (() => {
        const panel = (bare: boolean) => (
          <BuildingSystemPanel
            key={`${routeKey}|${saves}`}
            recordId={id}
            entryId={entryId}
            isDirty={isDirty}
            onSaved={() => setRevision(n => n + 1)}
            bare={bare}
          />
        )
        return <InSlot name="buildingSystem" fallback={panel(false)}>{panel(true)}</InSlot>
      })()}
      {incident && (
        <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
          <IncidentPanels key={routeKey} recordId={id} entryId={entryId} isDirty={isDirty} cancelled={irLocked} />
        </Suspense>
      )}
      {contracting ? (
        <Suspense fallback={<div className="dt__state"><Spinner /></div>}>
          <ProjectPanels
            recordId={id}
            form={form as 'projects' | 'maintenanceReq'}
            entryId={entryId}
            isDirty={isDirty}
            revision={revision}
            onChanged={() => setRevision(n => n + 1)}
          >
            {attachments && <EntryAttachments key={routeKey} recordId={id} form={form} entryId={entryId} readOnly={irLocked} />}
          </ProjectPanels>
        </Suspense>
      ) : attachments && <EntryAttachments key={routeKey} recordId={id} form={form} entryId={entryId} readOnly={irLocked} />}
      </SlotHost>
    </PropertyFrame>
  )
}
