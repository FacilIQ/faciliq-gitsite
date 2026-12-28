/*
 * Shapes the Maestro returns for records and form entries, and the small amount of
 * knowledge the screens need about them: which input a field type gets, whether a field
 * is empty, which columns make a useful list, and readable form names.
 */

export interface FieldOption {
  value: string
  label: string
  /** No longer offered by the form (classic lists it only when the entry holds it). */
  inactive?: boolean
}

export interface Field {
  key: string
  label: string
  /** Platform class simple name, e.g. TextDataTypeFieldScript. */
  type: string
  value: unknown
  display: string | null
  /** A radio Yes / No nobody answered (value false): classic shows no choice / the placeholder. */
  unset?: boolean
  writable: boolean
  options?: FieldOption[]
  /** The tenant's Required checkbox (single-entry reads). */
  required?: boolean
  /** The field control when not NORMAL (single-entry reads). */
  control?: FieldControl
  /** Relationship: more than one entry may be linked (single-entry reads). */
  multiple?: boolean
}

/**
 * A form editor field control, as the Maestro reads it from the tenant. CUSTOM: `view`
 * (READONLY or HIDDEN) applies while field `key` holds `value` ("signed", "unsigned", an
 * option id, "true"/"false"); `active` is that test on the stored entry.
 */
export interface FieldControl {
  type: 'HIDDEN_DEFAULT' | 'READONLY_DEFAULT' | 'SMART_HIDE' | 'READONLY_WHEN_COMPLETED' | 'CUSTOM' | string
  view?: string
  key?: string
  value?: string
  active?: boolean
}

export type Fields = Record<string, Field>

export interface Entry {
  id: string
  fields: Fields
}

export interface PropertiesData {
  rows: Entry[]
}

export interface RecordForm {
  name: string
  multi: boolean
  count: number
  /** False when the caller may only view this form (Maestro save gate). */
  canEdit?: boolean
}

export interface RecordData {
  id: string
  info: Entry | null
  forms: RecordForm[]
  /** The classic property tab bar's rules for the caller (which of these tabs to show). */
  tabs?: PropertyTabRules
}

export interface PropertyTabRules {
  siteVisits: boolean
  opsBudget: boolean
  agreements: boolean
  eom: boolean
  notesDocuments: boolean
}

export interface FormData {
  /** Classic's "Last Modified" for the entry read. */
  modified?: string
  multi: boolean
  entries: Entry[]
  /** New project / R&M request on a property that has none: an empty entry with its fields and people. */
  template?: Entry
  /** Projects / R&M, one entry: the Submit signature and why it cannot be signed now ('' = it can). */
  submit?: { key: string; blocked: string } | null
  /** False when the caller may only view this form (Maestro save gate). */
  canEdit?: boolean
  /** Fields this caller may not change here (workflow steps); they render read-only. */
  readOnlyKeys?: string[]
  /** Rows a classic page script hides on this entry (category/title by org setting, work-date memo, …). */
  hiddenKeys?: string[]
  /** Options a classic page script hides, by field key (hideProjectTypes, completion types). */
  hiddenOptions?: Record<string, string[]>
  /** The entry's linked item (classic "Asset" row): its name and where it lives on the property. */
  linked?: { label: string; form: string; entryId: string } | null
  /** Export values the classic page scripts test (Projects / R&M: status, typeOfProject). */
  facts?: Record<string, string>
}

// ------------------------------------------------------------------ field kinds

export type FieldKind =
  | 'multiselect' | 'select' | 'relationship' | 'boolean' | 'datetime' | 'date'
  | 'money' | 'number' | 'json' | 'memo' | 'document' | 'signature' | 'text'

/**
 * Order matters: Relationship first (as the Maestro reads it: a relationship class name may also
 * say Select), MultiSelect before Select, DateTime before Date, JsonMemo before Memo.
 */
export function fieldKind(type: string): FieldKind {
  const t = type || ''
  if (/Relationship/.test(t)) return 'relationship'
  if (/MultiSelect/.test(t)) return 'multiselect'
  if (/Select/.test(t)) return 'select'
  if (/Boolean/.test(t)) return 'boolean'
  if (/DateTime/.test(t)) return 'datetime'
  if (/Date/.test(t)) return 'date'
  if (/Money|Currency/.test(t)) return 'money'
  if (/Number/.test(t)) return 'number'
  if (/JsonMemo/.test(t)) return 'json'
  if (/Memo/.test(t)) return 'memo'
  if (/Document|Photo|File/.test(t)) return 'document'
  if (/Signature/.test(t)) return 'signature'
  return 'text'
}

/**
 * Kinds this screen can edit. Everything else is read-only whatever `writable` says. A
 * relationship is editable when the Maestro sent the entries it may link (`options`).
 */
export function isEditableKind(kind: FieldKind, field?: Field): boolean {
  if (kind === 'relationship') return !!field?.options
  return !(kind === 'json' || kind === 'document' || kind === 'signature')
}

/** The form's Submit signature, signed through save `submit: true` (Maestro SUBMIT_SIGNATURES). */
export const SUBMIT_SIGNATURES: Record<string, string> = { projects: 'fsmSubmit', maintenanceReq: 'rmFsmSubmit', incidentReport: 'submitSig' }

/**
 * Signatures the classic edit page signs in place (a box + Save), as the Maestro's BOX_SIGNATURES:
 * the save sends true to sign. Every other signature is signed by its own flow.
 */
export const BOX_SIGNATURES: Record<string, string[]> = { vendorContractorInfo: ['authorizedSignature'], incidentReport: ['jobCompleted'], actionItemsForm: ['actionItemComplete'], contractorChangeOrders: ['submit'], propertyInvoices: ['invoiceApproved', 'paymentComplete', 'submitInvoice', 'skipAccounting'], siteVisits: ['completeSig'] }

/** Forms whose new entries hang off an asset (the classic "New project" starts from one). */
export const ASSET_LINKED_FORMS = ['projects', 'maintenanceReq']

/** Whether a CUSTOM control's condition holds for these values (the controller's value). */
export function controlHolds(c: FieldControl, controller: unknown): boolean {
  const want = String(c.value ?? '')
  const isSig = !!controller && typeof controller === 'object' && !Array.isArray(controller) && 'signed' in (controller as object)
  // A signature condition on a blank (new) entry: nothing is signed yet.
  if (isSig || ((want === 'signed' || want === 'unsigned') && (controller === '' || controller == null))) {
    const signed = isSig && !!(controller as { signed?: boolean }).signed
    return want === 'signed' || want === 'true' ? signed : want === 'unsigned' || want === 'false' ? !signed : false
  }
  if (typeof controller === 'boolean') return String(controller) === want
  // An unanswered radio Yes / No reads as No, as the platform's own control does.
  if (controller === null && (want === 'true' || want === 'false')) return want === 'false'
  const ids = Array.isArray(controller) ? controller.map(String) : controller == null || controller === '' ? [] : [String(controller)]
  return ids.includes(want)
}

/**
 * Why the user may not type here (the classic edit page's field control), or '' when they may.
 * CUSTOM is tested against `values` (the stored entry; blank for a new one).
 */
export function controlLock(f: Field, values: Record<string, unknown>): '' | 'hidden' | 'readonly' {
  const c = f.control
  if (!c) return ''
  if (c.type === 'HIDDEN_DEFAULT') return 'hidden'
  if (c.type === 'READONLY_DEFAULT' || c.type === 'SMART_HIDE') return 'readonly'
  // Read-only once the stored entry holds a value (the Maestro sets `active`).
  if (c.type === 'READONLY_WHEN_COMPLETED' && c.active) return 'readonly'
  if (c.type === 'CUSTOM' && c.key) {
    // The controller is on the entry: test it (a new entry's blank values too). A controller the
    // entry read does not carry (e.g. the Approved signature): the Maestro's verdict on the stored entry.
    const holds = Object.prototype.hasOwnProperty.call(values, c.key) ? controlHolds(c, values[c.key]) : !!c.active
    if (holds) return c.view === 'HIDDEN' ? 'hidden' : c.view === 'READONLY' ? 'readonly' : ''
  }
  return ''
}

export interface DocLink {
  url: string
  name: string
}

/** A document value as zero or more links ({url,name} or an array of them). */
export function docLinks(value: unknown): DocLink[] {
  const list = Array.isArray(value) ? value : value ? [value] : []
  const out: DocLink[] = []
  for (const v of list) {
    if (v && typeof v === 'object' && typeof (v as DocLink).url === 'string' && (v as DocLink).url) {
      const d = v as DocLink
      out.push({ url: d.url, name: d.name || d.url })
    }
  }
  return out
}

export interface SignatureValue {
  signed?: boolean
  by?: string
  at?: string
  /** Signed by a global user: the platform prints [System]. */
  system?: boolean
}

/** True when there is nothing worth showing. */
export function isEmptyField(f: Field | undefined): boolean {
  if (!f) return true
  const kind = fieldKind(f.type)
  if (kind === 'document') return docLinks(f.value).length === 0
  if (kind === 'signature') {
    const s = f.value as SignatureValue | null
    return !s || !s.signed
  }
  if (kind === 'boolean') return f.value !== true
  const display = f.display == null ? '' : String(f.display).trim()
  if (display) return looksLikeHtml(display) ? !htmlToText(display) : false
  const v = f.value
  if (v === null || v === undefined || v === '') return true
  if (Array.isArray(v)) return v.length === 0
  return false
}

// ------------------------------------------------------------------ display cleanup

/** True when a string carries markup (computed text fields that store an HTML snippet). */
export function looksLikeHtml(v: unknown): boolean {
  return typeof v === 'string' && /<\/?[a-z][a-z0-9-]*(\s[^>]*)?\/?>/i.test(v)
}

/**
 * Readable text from an HTML snippet; the markup is never rendered. Block ends become line
 * breaks. DOMParser builds an inert document (scripts do not run, nothing joins the page).
 */
export function htmlToText(html: string): string {
  const marked = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|tr|h[1-6]|table|ul|ol)>/gi, m => `${m}\n`)
    .replace(/<\/(label|td|th|span)>/gi, m => `${m} `)
  const text = typeof DOMParser !== 'undefined'
    ? new DOMParser().parseFromString(marked, 'text/html').body.textContent ?? ''
    : marked.replace(/<[^>]*>/g, '')
  return text
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** "Config Top-Level → Self Storage" → "Self Storage", for each comma-separated item. */
export function shortRelationship(display: string): string {
  return display
    .split(', ')
    .map(item => {
      const parts = item.split(/\s*→\s*/)
      return parts[parts.length - 1].trim() || item
    })
    .join(', ')
}

/** The full relationship path behind a shortened display, for a tooltip; '' when unchanged. */
export function fullText(f: Field | undefined): string {
  if (!f || fieldKind(f.type) !== 'relationship') return ''
  const full = rawText(f)
  return full !== displayText(f) ? full : ''
}

/**
 * Plain text for a field, for tables and filtering. Relationships show the last path segment;
 * a value that looks like HTML is reduced to its text.
 */
export function displayText(f: Field | undefined): string {
  if (!f) return ''
  const text = rawText(f)
  if (fieldKind(f.type) === 'relationship') return shortRelationship(text)
  return looksLikeHtml(text) ? htmlToText(text) : text
}

function rawText(f: Field): string {
  const kind = fieldKind(f.type)
  if (kind === 'boolean' && (f.display == null || f.display === '')) return f.value === true ? 'Yes' : f.value === false ? 'No' : ''
  if (kind === 'document' && !f.display) return docLinks(f.value).map(d => d.name).join(', ')
  if (kind === 'signature' && !f.display) {
    const s = f.value as SignatureValue | null
    return s?.signed ? `Signed${s.by ? ` by ${s.by}` : ''}` : 'Not signed'
  }
  if (f.display != null && f.display !== '') return String(f.display)
  const v = f.value
  if (v === null || v === undefined) return ''
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'object') return ''
  return String(v)
}

/** Keys that read like a status, rendered as a pill. */
export function isStatusKey(key: string): boolean {
  return /status$/i.test(key)
}

// ------------------------------------------------------------------ list columns

const COLUMN_PREFERENCE: RegExp[] = [
  /name/i, /title/i, /description|desc/i, /status/i, /date/i, /amount|cost|total|price|budget/i,
]

/**
 * Up to `max` useful columns for a list of entries: keys non-empty in at least one entry,
 * preferring name/title/description/status/date/amount, then the first non-empty text
 * fields. Kept in the form's own field order.
 */
export function pickColumns(entries: Entry[], max = 6): Field[] {
  const seen = new Map<string, { field: Field; order: number }>()
  let order = 0
  for (const e of entries) {
    for (const f of Object.values(e.fields)) {
      if (!seen.has(f.key)) seen.set(f.key, { field: f, order: order++ })
    }
  }
  const nonEmpty = [...seen.values()].filter(({ field }) => {
    const kind = fieldKind(field.type)
    if (kind === 'json' || kind === 'signature') return false
    return entries.some(e => !isEmptyField(e.fields[field.key]))
  })
  const score = (f: Field): number => {
    const i = COLUMN_PREFERENCE.findIndex(re => re.test(f.key) || re.test(f.label))
    return i < 0 ? COLUMN_PREFERENCE.length + (fieldKind(f.type) === 'text' ? 0 : 1) : i
  }
  return nonEmpty
    .map(x => ({ ...x, score: score(x.field) }))
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, max)
    .sort((a, b) => a.order - b.order)
    .map(x => x.field)
}

// ------------------------------------------------------------------ form labels

const FORM_LABELS: Record<string, string> = {
  projects: 'Projects (CapEx)',
  maintenanceReq: 'R&M',
  propertyInvoices: 'Invoices',
  externalAgreements: 'Agreements',
  globalNotes: 'Notes',
  globalDocuments: 'Documents',
  globalPhotos: 'Photos',
  actionItemsForm: 'Action Items',
  incidentReport: 'Incidents',
  approvalSignatureForm: 'Approvals',
  contractorChangeOrders: 'Change Orders',
  claims: 'Claims',
  claimsForm: 'Claims',
  audits: 'Audits',
  auditForm: 'Audits',
  propertyAssets: 'Assets',
  assets: 'Assets',
  buildingSystems: 'Building Systems',
  propertyContacts: 'Contacts',
  contacts: 'Contacts',
  propertyInfo: 'Property Info',
  budgets: 'Budgets',
  // Property Information's lists (classic form names).
  rmPropertyBudget: 'R&M Yearly Property Budget',
  propertyActiveContractors: 'Property active contractors',
  propertyInsuranceDocuments: 'Property Insurance Documents',
}

/** The classic page header of a form, where it is not formLabel(). */
const PAGE_TITLES: Record<string, string> = {
  projects: 'Asset Projects',
  maintenanceReq: 'Repair & Maintenance Items',
  siteAuditForm: 'Evaluation',
  globalNotes: 'All Notes',
  globalDocuments: 'All Documents',
  globalPhotos: 'Global Photos',
  incidentReport: 'Incident Report',
}

/** The title classic prints over a form's page. */
export function pageTitle(form: string): string {
  return PAGE_TITLES[form] ?? formLabel(form)
}

/** A readable label for a form name: the table above, else split camelCase. */
export function formLabel(name: string): string {
  if (FORM_LABELS[name]) return FORM_LABELS[name]
  const words = name
    .replace(/Form$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : name
}
