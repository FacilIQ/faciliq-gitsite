/*
 * Reading the form manifests for the screens. The manifests are the org's own (generated from its
 * form schema, ids included), so they are not in this bundle: the Maestro serves them (`manifests`
 * action) and loadManifests() keeps them by version before any screen renders. For the screens: which fields a form lays out and in which sections, which of them show for the
 * current values (showWhen, walked up the parent chain), and a blank entry built from the
 * schema when the Maestro has no entry to borrow fields from.
 */

import { maestroGet } from '../api'
import type { FieldType, FormManifest, ManifestField, ManifestSection } from './manifestTypes'
import { controlHolds, displayText, fieldKind, isEmptyField, pickColumns, type Entry, type Field, type FieldKind } from './fields'

/**
 * Maestro form name → manifest name, where they differ. Today none do: the Maestro's
 * `propertyInvoices` is also the manifest's key (it resolves to the contractorInvoices form).
 * The reverse alias covers a caller that uses the form's own name.
 */
const FORM_ALIASES: Record<string, string> = {
  contractorInvoices: 'propertyInvoices',
}

// ------------------------------------------------------------------ loading

/** This org's manifests, by form name. Empty until loadManifests() has run (or when the org has none). */
let manifests: Record<string, FormManifest> = {}
let loadedVersion = ''

const STORE_KEY = 'fiq.manifests'

function isManifestSet(v: unknown): v is Record<string, FormManifest> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.values(v as Record<string, unknown>).every(m => !!m && typeof m === 'object' && Array.isArray((m as FormManifest).sections))
}

/**
 * Make the org's manifests available to manifestFor(). `version` is the session's manifestVersion:
 * "" means the org has none (screens show raw fields). A copy kept in localStorage under the same
 * version is used without a request (schema only, no record values). Never throws: on failure the
 * screens fall back to raw fields, and the next load tries again.
 */
export async function loadManifests(version: string | undefined): Promise<void> {
  const want = typeof version === 'string' ? version : ''
  if (!want) {
    manifests = {}
    loadedVersion = ''
    return
  }
  if (want === loadedVersion) return
  try {
    const kept = JSON.parse(localStorage.getItem(STORE_KEY) || 'null')
    if (kept && kept.version === want && isManifestSet(kept.forms)) {
      manifests = kept.forms
      loadedVersion = want
      return
    }
  } catch { /* storage unavailable or unreadable: fetch */ }
  try {
    const d = await maestroGet<{ version: string; forms: unknown }>('manifests')
    if (!isManifestSet(d?.forms)) return
    manifests = d.forms
    loadedVersion = d.version || want
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ version: loadedVersion, forms: d.forms }))
    } catch { /* storage full or off: keep it in memory only */ }
  } catch { /* the screens fall back to raw fields */ }
}

/** The manifest for a Maestro form name, or undefined (the screen then falls back to the raw fields). */
export function manifestFor(form: string): FormManifest | undefined {
  const name = FORM_ALIASES[form] ?? form
  return Object.prototype.hasOwnProperty.call(manifests, name) ? manifests[name] : undefined
}

// ------------------------------------------------------------------ index

export type FieldIndex = Map<string, ManifestField>

const indexes = new WeakMap<FormManifest, FieldIndex>()

/**
 * Every field of the form by key, unfiltered: showWhen parents include merge-report groups
 * and fields in other sections, so the index must hold everything the layout has.
 */
export function fieldIndex(m: FormManifest): FieldIndex {
  let idx = indexes.get(m)
  if (!idx) {
    idx = new Map()
    for (const s of m.sections) for (const f of s.fields) idx.set(f.key, f)
    indexes.set(m, idx)
  }
  return idx
}

// ------------------------------------------------------------------ what renders

const NOT_RENDERED: FieldType[] = ['mergeReport', 'grouper', 'other']

/** Generated reverse "… Relationship" fields (another form's link back to this one). */
function isGeneratedRelationship(f: ManifestField): boolean {
  return f.type === 'relationship' && (!!f.noFormulaId || /\bRelationship$/.test(f.label))
}

/**
 * Data fields the SPA renders at all. Merge reports, group closers, spacers/static content and
 * generated relationship fields are skipped. `hidden` is a separate test (lists still use those).
 *
 * Field controls: HIDDEN_DEFAULT / READONLY_DEFAULT come through as `hidden` / `readOnly`.
 * CUSTOM (view READONLY/HIDDEN when another field has a value) is ignored for now: which way
 * the condition applies is unverified (the manifest notes in the Maestro repo). SMART_HIDE ("Calculated") is
 * applied per entry in viewSections (see isSmartHide). READONLY_WHEN_COMPLETED is applied per entry from the Maestro's control.active (lib/fields.ts controlLock).
 */
export function isRenderable(f: ManifestField): boolean {
  return !NOT_RENDERED.includes(f.type) && !isGeneratedRelationship(f)
}

/**
 * SMART_HIDE is the form editor's "Calculated" field control. The platform (B.d.ts
 * fieldControlType): "Generic layout displays view-only when the field has a value or hidden
 * when it is empty". Scripts fill these fields (Final cost, Converted to, Incident report, the
 * asset system fields), so the user never types them.
 */
export function isSmartHide(f: ManifestField | undefined): boolean {
  return f?.control?.type === 'SMART_HIDE'
}

export interface LayoutSection {
  /** Unique within the form (section labels repeat for continued sections). */
  id: string
  label: string
  /** Nested header inside a group (depth > 0): rendered as a smaller heading. */
  nested: boolean
  section: ManifestSection
  fields: ManifestField[]
}

/** Sections in manifest order with their renderable, non-hidden fields; empty sections dropped. */
export function layout(m: FormManifest): LayoutSection[] {
  const out: LayoutSection[] = []
  m.sections.forEach((s, i) => {
    const fields = s.fields.filter(f => isRenderable(f) && !f.hidden)
    if (fields.length) out.push({ id: `${i}:${s.label}`, label: s.label, nested: (s.depth ?? 0) > 0, section: s, fields })
  })
  return out
}

/** Keys the form lays out and the SPA renders (hidden excluded). */
export function renderedKeys(m: FormManifest): Set<string> {
  const keys = new Set<string>()
  for (const s of layout(m)) for (const f of s.fields) keys.add(f.key)
  return keys
}

// ------------------------------------------------------------------ showWhen

/** `shown`, `hidden`, or `unknown` when a controlling field's value is not available. */
export type Visibility = 'shown' | 'hidden' | 'unknown'

type Cond = { field: string | null; equals: (string | boolean)[] } | undefined

function test(cond: Cond, values: Record<string, unknown>, idx?: FieldIndex): Visibility {
  if (!cond || !cond.field) return 'shown'
  // Ad hoc children with no option linked (`equals: []`): the classic edit page never shows
  // them (checked 12-09 on Projects: Reallocation, Phased project, "Invoice & Warranty").
  if (cond.equals.length === 0) return 'hidden'
  // The controller is not in this entry's values: usually a field without a formulaId
  // (Projects "Phased project"), which the Maestro cannot send. Show the field, and do not
  // enforce `required` on it, since we cannot tell whether the real page shows it.
  if (!Object.prototype.hasOwnProperty.call(values, cond.field)) return 'unknown'
  const v = values[cond.field]
  if (cond.equals.some(e => typeof e === 'boolean')) {
    // An unanswered Yes / No radio (no value) shows neither side's ad hoc children on classic
    // (User Profiles: User access unset hides both Location rows).
    if ((v === null || v === undefined || v === '') && (idx?.get(cond.field) as { boolFormat?: string } | undefined)?.boolFormat === 'RADIO') return 'hidden'
    return cond.equals.includes(v === true || v === 'true') ? 'shown' : 'hidden'
  }
  const ids = Array.isArray(v) ? v.map(String) : v === null || v === undefined || v === '' ? [] : [String(v)]
  return ids.some(id => cond.equals.includes(id)) ? 'shown' : 'hidden'
}

function walk(start: Cond, parent: string | null | undefined, idx: FieldIndex, values: Record<string, unknown>): Visibility {
  let result: Visibility = test(start, values, idx)
  if (result === 'hidden') return result
  const seen = new Set<string>()
  let key = parent ?? null
  while (key && !seen.has(key)) {
    seen.add(key)
    const p = idx.get(key)
    if (!p) break
    // A group its field control hides (Vendor/Contractor Info "Contractor access", HIDDEN_DEFAULT)
    // takes its ad hoc children with it on the classic page. A system field that is sent is not hidden.
    if ((p as { hidden?: boolean }).hidden && !Object.prototype.hasOwnProperty.call(values, p.key)) return 'hidden'
    const r = test(p.showWhen, values, idx)
    if (r === 'hidden') return r
    if (r === 'unknown') result = 'unknown'
    key = p.parent ?? null
  }
  return result
}

/**
 * Whether a field shows for these values: its own showWhen, every ancestor group's, and the
 * section's (a nested header such as Projects "Invoice & Warranty" carries its own showWhen).
 */
export function visibility(f: ManifestField, section: ManifestSection | null, idx: FieldIndex, values: Record<string, unknown>): Visibility {
  const own = walk(f.showWhen, f.parent, idx, values)
  if (own === 'hidden' || !section) return own
  const sec = walk(section.showWhen, section.parent, idx, values)
  if (sec === 'hidden') return sec
  return own === 'unknown' || sec === 'unknown' ? 'unknown' : 'shown'
}

// ------------------------------------------------------------------ kinds and blank entries

/** The screen's field kind for a manifest type. */
export function manifestKind(t: FieldType): FieldKind {
  switch (t) {
    case 'photo': return 'document'
    case 'percent': return 'number'
    case 'time': return 'text'
    case 'multiselect': case 'select': case 'relationship': case 'boolean': case 'datetime': case 'date':
    case 'money': case 'number': case 'json': case 'memo': case 'document': case 'signature': case 'text':
      return t
    default: return 'text'
  }
}

/** A platform-like class name that `fieldKind()` maps back to the same kind. */
const TYPE_NAMES: Record<FieldKind, string> = {
  multiselect: 'MultiSelectDataTypeFieldScript',
  select: 'SelectDataTypeFieldScript',
  relationship: 'RelationshipFieldScript',
  boolean: 'BooleanDataTypeFieldScript',
  datetime: 'DateTimeDataTypeFieldScript',
  date: 'DateDataTypeFieldScript',
  money: 'MoneyDataTypeFieldScript',
  number: 'NumberDataTypeFieldScript',
  json: 'JsonMemoDataTypeFieldScript',
  memo: 'MemoDataTypeFieldScript',
  document: 'DocumentDataTypeFieldScript',
  signature: 'SignatureFieldScript',
  text: 'TextDataTypeFieldScript',
}

function blankFor(kind: FieldKind): unknown {
  if (kind === 'boolean') return false
  if (kind === 'multiselect' || kind === 'relationship') return []
  if (kind === 'text' || kind === 'memo') return ''
  return null
}

/**
 * A blank entry from the manifest, for a form with no entry to borrow fields from (fields
 * without a formulaId go by their field id, as the Maestro reads them); inactive options are not
 * offered. Writable is assumed for everything not hidden or read-only: the Maestro decides
 * on save and answers BAD_FIELDS when it refuses.
 */
export function blankEntry(m: FormManifest): Entry {
  const fields: Record<string, Field> = {}
  for (const s of m.sections) {
    for (const f of s.fields) {
      if (!isRenderable(f)) continue
      const kind = manifestKind(f.type)
      fields[f.key] = {
        key: f.key,
        label: f.label,
        type: TYPE_NAMES[kind],
        value: blankFor(kind),
        display: '',
        writable: !f.hidden && !f.readOnly && !isSmartHide(f),
        options: f.options?.filter(o => !o.inactive).map(o => ({ value: o.value, label: o.label })),
      }
    }
  }
  return { id: 'new', fields }
}

/** The manifest's list columns (summary columns), in order, or [] when it has none. */
export function summaryKeys(m: FormManifest | undefined): string[] {
  return m?.summaryFields ?? []
}

/**
 * List columns for a multi form: the manifest's summary columns when the entries carry them
 * (hidden or not: Assets' summary columns are all HIDDEN_DEFAULT), else the heuristic over the
 * fields the form renders. Labels come from the manifest when it has the field.
 */
export function listColumns(form: string, entries: Entry[]): Field[] {
  const m = manifestFor(form)
  const idx = m ? fieldIndex(m) : undefined
  const relabel = (f: Field): Field => ({ ...f, label: idx?.get(f.key)?.label || f.label })
  const sample = (key: string) => entries.find(e => e.fields[key])?.fields[key]
  const summary = summaryKeys(m).map(sample).filter((f): f is Field => !!f)
  if (summary.length) return summary.map(relabel)
  if (!m) return pickColumns(entries)
  const keep = renderedKeys(m)
  const trimmed = entries.map(e => ({
    id: e.id,
    fields: Object.fromEntries(Object.entries(e.fields).filter(([k]) => keep.has(k))),
  }))
  return pickColumns(trimmed).map(relabel)
}

// ------------------------------------------------------------------ view model

export interface ViewItem {
  /** The server field, relabelled with the manifest label when there is one. */
  field: Field
  mf?: ManifestField
  visibility: Visibility
}

export interface ViewSection {
  id: string
  label: string
  nested: boolean
  items: ViewItem[]
}

/** Each field's value, the input showWhen reads. */
export function valuesOf(entry: Entry): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of Object.values(entry.fields)) out[f.key] = f.value
  return out
}

/**
 * What a screen renders for an entry: manifest sections in order, holding only fields the
 * layout places, the SPA renders, the entry carries, and showWhen does not hide for `values`
 * (live values while editing). SMART_HIDE fields show only when the entry's stored value is
 * not empty (and are read-only; see isSmartHide). Without a manifest: one unlabelled section of every field
 * except merge reports and generated "… Relationship" fields.
 */
export function viewSections(form: string, entry: Entry, values: Record<string, unknown>): ViewSection[] {
  const m = manifestFor(form)
  if (!m) {
    const items: ViewItem[] = Object.values(entry.fields)
      .filter(f => !/MergeReport/.test(f.type) && !(/Relationship/.test(f.type) && /\bRelationship$/.test(f.label)))
      .map(field => ({ field, visibility: 'shown' }))
    return items.length ? [{ id: 'all', label: '', nested: false, items }] : []
  }
  const idx = fieldIndex(m)
  const out: ViewSection[] = []
  for (const s of layout(m)) {
    const items: ViewItem[] = []
    for (const mf of s.fields) {
      const f = entry.fields[mf.key]
      if (!f) continue
      // The stored value decides, not the draft: the field is read-only, so they agree anyway.
      if (isSmartHide(mf) && isEmptyField(f)) continue
      const vis = visibility(mf, s.section, idx, values)
      if (vis === 'hidden') continue
      items.push({ field: mf.label ? { ...f, label: mf.label } : f, mf, visibility: vis })
    }
    if (items.length) out.push({ id: s.id, label: s.label, nested: s.nested, items })
  }
  return out
}

// ------------------------------------------------------------------ classic rows

/** One row of the classic edit page, top to bottom. */
export type ClassicRow =
  | { kind: 'section'; id: string; label: string; nested: boolean }
  | { kind: 'field'; id: string; item: ViewItem; depth: number }
  /** A merge-report field: the report's own output goes here (see EntryEditor slots). */
  | { kind: 'merge'; id: string; mf: ManifestField; depth: number }
  | { kind: 'static'; id: string; mf: ManifestField; depth: number }

/**
 * The classic edit page's rows for an entry, in layout order: section headers, data fields
 * (as viewSections decides them), merge-report fields and static content, each kept only
 * while its showWhen chain shows it for `values`. `hide` holds keys a classic page script
 * hides (Maestro `hiddenKeys`). Headers with nothing under them are dropped.
 */
export function classicRows(form: string, entry: Entry, values: Record<string, unknown>, hide: string[] = [], stored: Record<string, unknown> = values): ClassicRow[] {
  const m = manifestFor(form)
  if (!m) {
    return viewSections(form, entry, values).flatMap(s => s.items.map(item => ({ kind: 'field' as const, id: item.field.key, item, depth: 0 })))
  }
  const idx = fieldIndex(m)
  const shows = (mf: ManifestField) => walk(mf.showWhen, mf.parent, idx, values) !== 'hidden'
  /**
   * Whether a merge-report group draws its own fields. Classic leaves a shown report's group
   * fields to the report (OBR cost draws Units / Measurement / Cost, Submit draws the
   * signature); when the report is hidden by its field control, the fields render natively
   * (Work date hidden once submitted: Expected date shows as a plain row). Checked 12-09.
   */
  const owner = (mf: ManifestField): ManifestField | null => {
    for (let key = mf.parent ?? null, seen = 0; key && seen < 20; seen++) {
      const p = idx.get(key)
      if (!p) return null
      if (p.type === 'mergeReport' && manifestControl(p, stored) !== 'hidden' && !p.hidden && shows(p)) return p
      key = p.parent ?? null
    }
    return null
  }
  /**
   * Grouping depth classic indents by: ad hoc / checkbox groups, not merge-report groups, and not a
   * group whose own row its field control hides (Contractor Contacts "User connected": its shown
   * children draw at the top level).
   */
  const indent = (mf: ManifestField): number => {
    for (let key = mf.parent ?? null, seen = 0; key && seen < 20; seen++) {
      const p = idx.get(key)
      if (!p) return 0
      if (p.type !== 'mergeReport' && !p.hidden) return 1
      key = p.parent ?? null
    }
    return 0
  }
  const out: ClassicRow[] = []
  m.sections.forEach((s, i) => {
    const rows: ClassicRow[] = []
    for (const mf of s.fields) {
      // A script-data field (system) is shown when the Maestro sent it: classic shows those to supers.
      const sent = (mf as { system?: boolean }).system && entry.fields[mf.key] !== undefined
      if ((mf.hidden && !sent) || hide.includes(mf.key)) continue
      if (mf.type === 'grouper' || isGeneratedRelationship(mf)) continue
      if (mf.type === 'other' && !mf.staticContent) continue
      // The field's own chain only: a nested header hidden by its showWhen (Projects "Invoice &
      // Warranty") hides its header row, not the rows under it, which follow their own showWhen.
      if (!shows(mf)) continue
      if (manifestControl(mf, stored) === 'hidden') continue
      if (owner(mf)) continue
      // A "hide" / "hidden" style class: the site stylesheet hides the row (its report still runs).
      // global-projects-merge / global-rmitems-merge take their row's "hide" off on load (No Access
      // keeps it; the Maestro then sends no list).
      if (/(^|\s)(hide|hidden)(\s|$)/.test(mf.styleClass ?? '') && !/FID_(globalProjectsMerge|globalRMItemsMerge)$/.test(mf.mergeReport?.id ?? '')) continue
      const depth = indent(mf)
      if (mf.type === 'mergeReport') { rows.push({ kind: 'merge', id: mf.key, mf, depth }); continue }
      if (mf.type === 'other') { rows.push({ kind: 'static', id: mf.key, mf, depth }); continue }
      const f = entry.fields[mf.key]
      if (!f) continue
      if (isSmartHide(mf) && isEmptyField(f)) continue
      rows.push({ kind: 'field', id: mf.key, item: { field: mf.label ? { ...f, label: mf.label } : f, mf, visibility: 'shown' }, depth })
    }
    if (!rows.length) return
    if (s.label && !s.continued) {
      if (s.showWhen && walk(s.showWhen, s.parent, idx, values) === 'hidden') { out.push(...rows); return }
      // The header's own field control (classic draws its cell "hide hidden"); its rows still show.
      if (s.hidden || (s.control && manifestControl({ key: s.headerKey ?? '', label: s.label, type: 'other', control: s.control } as ManifestField, stored) === 'hidden')) { out.push(...rows); return }
      out.push({ kind: 'section', id: `s${i}`, label: s.label, nested: (s.depth ?? 0) > 0 })
    }
    out.push(...rows)
  })
  return out
}

/**
 * A field's field control on the stored entry, as the classic page applies it when it renders
 * (not live): HIDDEN_DEFAULT, READONLY_DEFAULT, or CUSTOM while its controller holds the value.
 */
export function manifestControl(mf: ManifestField, stored: Record<string, unknown>): '' | 'hidden' | 'readonly' {
  const c = mf.control
  if (!c) return ''
  if (c.type === 'HIDDEN_DEFAULT') return 'hidden'
  if (c.type === 'READONLY_DEFAULT') return 'readonly'
  if (c.type === 'CUSTOM' && c.field && Object.prototype.hasOwnProperty.call(stored, c.field)) {
    const holds = controlHolds({ type: 'CUSTOM', view: c.view ?? undefined, key: c.field, value: c.value ?? undefined }, stored[c.field])
    if (holds) return c.view === 'HIDDEN' ? 'hidden' : c.view === 'READONLY' ? 'readonly' : ''
  }
  return ''
}

/**
 * The fields a merge-report group draws itself (see classicRows), for the report's slot:
 * the group's descendants that its showWhen chain shows.
 */
export function ownedFields(form: string, reportKey: string, values: Record<string, unknown>): ManifestField[] {
  const m = manifestFor(form)
  if (!m) return []
  const idx = fieldIndex(m)
  const out: ManifestField[] = []
  for (const f of idx.values()) {
    if (f.type === 'grouper' || f.hidden) continue
    let key = f.parent ?? null
    for (let seen = 0; key && seen < 20 && key !== reportKey; seen++) key = idx.get(key)?.parent ?? null
    if (key === reportKey && walk(f.showWhen, f.parent, idx, values) !== 'hidden') out.push(f)
  }
  return out
}

// ------------------------------------------------------------------ entry titles

/**
 * Where a form keeps an entry's name, where the summary columns do not lead with it (Projects
 * and R&M lead with the description memo; Assets' names are HIDDEN_DEFAULT fields). `ticket`
 * prefixes the name; `name` is the first non-empty key, or every key joined when `join`.
 */
const TITLE_FIELDS: Record<string, { ticket?: string; name: string[]; join?: boolean }> = {
  projects: { ticket: 'ticketNumber', name: ['title'] },
  maintenanceReq: { ticket: 'ticketNumber', name: ['title'] },
  incidentReport: { ticket: 'ticketNumber', name: [] },
  actionItemsForm: { ticket: 'ticketNumber', name: [] },
  claims: { ticket: 'claimNumber', name: [] },
  assets: { name: ['displayName', 'assetName'] },
  rfpsAndContracts: { name: ['projectTitle'] },
  contractorContacts: { name: ['firstName', 'lastName'], join: true },
  individualsInvolved: { name: ['nameOfPerson'] },
  witnesses: { name: ['nameOfPerson'] },
}

const TITLE_MAX = 80

function clip(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1).trimEnd()}…` : t
}

/**
 * The entry's display name for a page title: the form's ticket and name fields (TITLE_FIELDS),
 * else the first non-empty text summary column, else ''. The caller falls back to the form label.
 */
export function entryTitle(form: string, entry: Entry): string {
  const text = (key: string) => clip(displayText(entry.fields[key]))
  const rule = TITLE_FIELDS[form]
  if (rule) {
    const ticket = rule.ticket ? text(rule.ticket) : ''
    const names = rule.name.map(text).filter(Boolean)
    const name = rule.join ? clip(names.join(' ')) : names[0] ?? ''
    const title = [ticket, name].filter(Boolean).join(' · ')
    if (title) return title
  }
  for (const key of summaryKeys(manifestFor(form))) {
    const f = entry.fields[key]
    if (f && fieldKind(f.type) === 'text' && !isEmptyField(f)) {
      const t = text(key)
      if (t) return t
    }
  }
  return ''
}
