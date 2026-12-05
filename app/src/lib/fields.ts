/*
 * Shapes the Maestro returns for records and form entries, and the small amount of
 * knowledge the screens need about them: which input a field type gets, whether a field
 * is empty, which columns make a useful list, and readable form names.
 */

export interface FieldOption {
  value: string
  label: string
}

export interface Field {
  key: string
  label: string
  /** Platform class simple name, e.g. TextDataTypeFieldScript. */
  type: string
  value: unknown
  display: string | null
  writable: boolean
  options?: FieldOption[]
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
}

export interface FormData {
  multi: boolean
  entries: Entry[]
  /** False when the caller may only view this form (Maestro save gate). */
  canEdit?: boolean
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

/** Kinds this screen can edit. Everything else is read-only whatever `writable` says. */
export function isEditableKind(kind: FieldKind): boolean {
  return !(kind === 'relationship' || kind === 'json' || kind === 'document' || kind === 'signature')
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
