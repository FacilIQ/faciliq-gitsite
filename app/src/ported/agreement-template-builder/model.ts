/*
 * Agreement Template Builder model, ported from the classic builder's client
 * (merge-reports/vanilla/agreement-template-builder/static/script.ts in the FacilIQ Relate apps).
 * The template JSON shape, merge tag rules and the editor's tag wrapping are kept as classic has
 * them, because /b/agreements and the contracting pages read the same JSON when an RFP or contract
 * is sent. Only the gear icon inside a custom tag changed (classic loaded an image from its host).
 */

export interface FieldDefinition {
  fieldId: string
  fieldLabel: string
  fieldType: string
  dataSource: string
  mergeTag: string
  required: boolean
  showLabel?: boolean
  editable: boolean
  format?: string
  displayAs?: string
  options?: string[]
  allowAddOptions?: boolean
  signatureType?: string
  /** 'contractAmount': on contract sends, this number field's value becomes the contract amount. At most one per template. */
  role?: string
  editableWhen?: { staffSigned?: boolean; contractorSigned?: boolean }
}

export interface TemplateData {
  templateId: string
  templateName: string
  version: string
  createdDate: string
  modifiedDate: string
  fields: FieldDefinition[]
  content: string
}

/** Known database field tags (never configurable), as the classic builder lists them. */
export const DATABASE_FIELD_TAGS = new Set([
  'USER_CREATING_AGREEMENT', 'COMPANY_NAME', 'CONTRACTOR_ADDRESS', 'CONTRACTOR_NAME', 'CURRENT_DATE',
  'PROJECT_SUPERVISOR', 'PROJECT_SUPERVISOR_EMAIL', 'PROJECT_SUPERVISOR_PHONE_NUMBER', 'PROPERTY_ACCESS_SYSTEM',
  'PROPERTY_ADDRESS', 'PROPERTY_DISTRICT_REGIONAL_MANAGER', 'PROPERTY_GATE_CODE', 'PROPERTY_GATE_HOURS',
  'PROPERTY_GATE_TYPE', 'PROPERTY_LEGAL_ENTITY_NAME', 'PROPERTY_MANAGER', 'PROPERTY_NAME', 'PROPERTY_OFFICE_HOURS',
  'PROPERTY_PHONE_NUMBER', 'SCOPE_OF_WORK_DESCRIPTION', 'TICKET_NUMBER',
])

/** The classic "Add Database Field" menu, in its order. */
export const DATABASE_FIELDS: Array<{ tag: string; label: string }> = [
  { tag: 'USER_CREATING_AGREEMENT', label: 'User Creating Agreement' },
  { tag: 'COMPANY_NAME', label: 'Company Name' },
  { tag: 'CONTRACTOR_ADDRESS', label: 'Contractor Address' },
  { tag: 'CONTRACTOR_NAME', label: 'Contractor Name' },
  { tag: 'CURRENT_DATE', label: 'Current Date' },
  { tag: 'PROJECT_SUPERVISOR', label: 'Project Supervisor' },
  { tag: 'PROJECT_SUPERVISOR_EMAIL', label: 'Project Supervisor Email' },
  { tag: 'PROJECT_SUPERVISOR_PHONE_NUMBER', label: 'Project Supervisor Phone Number' },
  { tag: 'PROJECT_TITLE', label: 'Project Title' },
  { tag: 'PROPERTY_ACCESS_SYSTEM', label: 'Property Access System' },
  { tag: 'PROPERTY_ADDRESS', label: 'Property Address' },
  { tag: 'PROPERTY_DISTRICT_REGIONAL_MANAGER', label: 'Property District/Regional Manager' },
  { tag: 'PROPERTY_GATE_CODE', label: 'Property Gate Code' },
  { tag: 'PROPERTY_GATE_HOURS', label: 'Property Gate Hours' },
  { tag: 'PROPERTY_GATE_TYPE', label: 'Property Gate Type' },
  { tag: 'PROPERTY_LEGAL_ENTITY_NAME', label: 'Property Legal Entity Name' },
  { tag: 'PROPERTY_MANAGER', label: 'Property Manager' },
  { tag: 'PROPERTY_NAME', label: 'Property Name' },
  { tag: 'PROPERTY_OFFICE_HOURS', label: 'Property Office Hours' },
  { tag: 'PROPERTY_PHONE_NUMBER', label: 'Property Phone Number' },
  { tag: 'SCOPE_OF_WORK_DESCRIPTION', label: 'Scope of Work (Description)' },
  { tag: 'TICKET_NUMBER', label: 'Ticket Number' },
]

/** The classic "Add Custom Field" menu. */
export const FIELD_TYPES: Array<{ type: string; label: string }> = [
  { type: 'text', label: 'Text' },
  { type: 'memo', label: 'Memo' },
  { type: 'date', label: 'Date' },
  { type: 'boolean', label: 'Boolean' },
  { type: 'number', label: 'Number' },
  { type: 'single-select', label: 'Single Select' },
  { type: 'multi-select', label: 'Multi Select' },
  { type: 'image', label: 'Image' },
  { type: 'signature', label: 'Signature' },
]

/** A custom field's merge tag from its label (classic rule). */
export function mergeTagFor(label: string): string {
  return label.toUpperCase().replace(/[^A-Z0-9]/g, '_')
}

export function escapeHtml(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

/** Highest custom_field_<n> in use (new fields continue from it). */
export function maxCustomCounter(fields: FieldDefinition[]): number {
  let max = 0
  for (const f of fields) {
    if (f.dataSource === 'custom' && f.fieldId.startsWith('custom_field_')) {
      const n = parseInt(f.fieldId.replace('custom_field_', ''), 10)
      if (!isNaN(n) && n > max) max = n
    }
  }
  return max
}

/** Only one field per template may carry the contract-amount role; claiming it clears any other. */
export function setContractAmountRole(fields: FieldDefinition[], field: FieldDefinition): void {
  fields.forEach(f => {
    if (f !== field && f.role === 'contractAmount') delete f.role
  })
  field.role = 'contractAmount'
}

/** Merge-tag spans (and their asterisk and gear) back to bare {{TAG}} text: the classic GetContent / BeforeSetContent strip. */
export function stripTagSpans(html: string): string {
  let cleaned = html
  let previous = ''
  let iterations = 0
  while (cleaned !== previous && iterations < 10) {
    previous = cleaned
    cleaned = cleaned.replace(/<span class="merge-tag-required"[^>]*>.*?<\/span>/g, '')
    cleaned = cleaned.replace(/<button class="merge-tag-config"[^>]*>.*?<\/button>/g, '')
    cleaned = cleaned.replace(/<span class="merge-tag"[^>]*data-tag="([^"]+)"[^>]*>(.*?)<\/span>/g, (_m, tag) => '{{' + tag + '}}')
    iterations++
  }
  return cleaned
}

/** Bare {{TAG}} text to the styled, non-editable spans the editor shows (classic BeforeSetContent). */
export function wrapTags(html: string, fields: FieldDefinition[]): string {
  return html.replace(/\{\{([A-Z_0-9]+)\}\}/g, (_m, tag: string) => {
    if (DATABASE_FIELD_TAGS.has(tag)) {
      return '<span class="merge-tag" contenteditable="false" data-tag="' + tag + '" data-source="database">{{' + tag + '}}</span>'
    }
    const field = fields.find(f => f.mergeTag === tag && f.dataSource === 'custom')
    if (field) {
      const required = field.required ? '<span class="merge-tag-required">*</span>' : ''
      const config = '<button class="merge-tag-config" data-field-id="' + escapeHtml(field.fieldId) + '" data-tag="' + tag + '" title="Configure">&#9881;</button>'
      return '<span class="merge-tag" contenteditable="false" data-tag="' + tag + '" data-field-id="' + escapeHtml(field.fieldId) + '" data-source="custom">{{' + tag + '}}' + required + config + '</span>'
    }
    return '<span class="merge-tag" contenteditable="false" data-tag="' + tag + '" data-source="database">{{' + tag + '}}</span>'
  })
}

/** Tags used in saved content. */
export function tagsIn(content: string): Set<string> {
  const out = new Set<string>()
  for (const m of content.matchAll(/\{\{([A-Z_0-9]+)\}\}/g)) out.add(m[1])
  return out
}

/** Custom fields no longer in the content are dropped on save; database ones stay (classic handleSave). */
export function fieldsInUse(fields: FieldDefinition[], content: string): FieldDefinition[] {
  const tags = tagsIn(content)
  return fields.filter(f => f.dataSource === 'database' || tags.has(f.mergeTag))
}

/** "1/9/2025, 6:03 PM" as the classic list shows it. */
export function formatDateTime(s: string | undefined): string {
  if (!s) return 'N/A'
  const d = new Date(s)
  if (isNaN(d.getTime())) return s
  return d.toLocaleString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
}

const DB_PLACEHOLDER: Record<string, string> = Object.fromEntries(DATABASE_FIELDS.map(d => [d.tag, '[' + d.label + ']']))

/** One custom field as the agreement shows it (classic renderFieldInput); labels and options escaped. */
export function renderFieldInput(field: FieldDefinition): string {
  const id = 'preview-' + escapeHtml(field.fieldId)
  const label = escapeHtml(field.fieldLabel)
  const req = field.required ? ' required' : ''
  const reqLabel = field.required ? ' <span style="color: #dc2626;">*</span>' : ''
  const showLabel = field.showLabel !== false
  const inlineLabel = showLabel ? `<label style="font-weight: 600; margin-right: 8px;">${label}${reqLabel}:</label>` : ''
  const blockLabel = showLabel ? `<label style="font-weight: 600; display: block; margin-bottom: 5px;">${label}${reqLabel}:</label>` : ''
  const ph = !showLabel ? label : ''
  const opts = (field.options || []).map(escapeHtml)
  switch (field.fieldType) {
    case 'memo':
      return `<div class="preview-field" style="margin: 10px 0;">${blockLabel}<textarea id="${id}" class="input" rows="3" placeholder="${ph}" style="width: 100%; max-width: 500px;"${req}></textarea></div>`
    case 'date':
      return `<span class="preview-field">${inlineLabel}<input type="date" id="${id}" class="input" style="display: inline-block; width: auto;"${req} /></span>`
    case 'number': {
      const p = field.format === 'currency' ? '$0.00' : field.format === 'decimal' ? '0.00' : '0'
      return `<span class="preview-field">${inlineLabel}<input type="number" id="${id}" class="input" placeholder="${!showLabel ? label : p}" style="display: inline-block; width: auto; min-width: 120px;"${req} /></span>`
    }
    case 'boolean':
      if (field.displayAs === 'checkbox') {
        return `<span class="preview-field"><label style="font-weight: normal;"><input type="checkbox" id="${id}"${req} /> ${showLabel ? label + reqLabel : ''}</label></span>`
      } else {
        const a = field.displayAs === 'yes-no' ? 'Yes' : 'True'
        const b = field.displayAs === 'yes-no' ? 'No' : 'False'
        return `<span class="preview-field">${inlineLabel}<select id="${id}" class="input" style="display: inline-block; width: auto;"${req}><option value="">${!showLabel ? label : '[Select]'}</option><option value="true">${a}</option><option value="false">${b}</option></select></span>`
      }
    case 'single-select':
      return `<span class="preview-field">${inlineLabel}<select id="${id}" class="input" style="display: inline-block; width: auto; min-width: 150px;"${req}><option value="">${!showLabel ? label : '[Select]'}</option>${opts.map(o => `<option value="${o}">${o}</option>`).join('')}</select></span>`
    case 'multi-select':
      return `<div class="preview-field" style="margin: 10px 0;">${blockLabel}<div style="padding-left: 10px;">${opts.map(o => `<label style="display: block; font-weight: normal;"><input type="checkbox" name="${id}" value="${o}"${req} /> ${o}</label>`).join('')}</div></div>`
    case 'image':
      return `<div class="preview-field" style="margin: 10px 0;">${blockLabel}<input type="file" id="${id}" accept="image/*"${req} /></div>`
    case 'signature': {
      const signer = (field.signatureType || 'staff') === 'staff' ? 'Staff Member' : 'Contractor'
      const sigLabel = showLabel ? `<div style="font-weight: 600; margin-bottom: 10px;">${label}${reqLabel}</div>` : ''
      return `<div class="preview-field" style="margin: 10px 0;">${sigLabel}<label class="atb-sig" title="Sign as: ${signer}"><input type="checkbox" name="${id}" value="preview"> ${label}${reqLabel}</label></div>`
    }
    default:
      return `<span class="preview-field">${inlineLabel}<input type="text" id="${id}" class="input" placeholder="${ph}" style="display: inline-block; width: auto; min-width: 200px;"${req} /></span>`
  }
}

/**
 * The Preview Template dialog's markup (classic renderPreviewContent): custom fields as inputs,
 * database fields as bracketed placeholders, Company Name as the classic sample text and Current
 * Date as today. The caller puts it in the page through safeHtml.
 */
export function renderPreview(content: string, fields: FieldDefinition[]): string {
  let out = stripTagSpans(content)
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  for (const field of fields) {
    let replacement: string
    if (field.dataSource === 'database') {
      const id = field.fieldId
      if (id === 'company_name' || id === 'COMPANY_NAME') replacement = '<span class="db-field-value">Sample Company Name</span>'
      else if (id === 'contractor_name' || id === 'CONTRACTOR_NAME') replacement = '<span class="db-field-value">[Contractor Name]</span>'
      else if (id === 'current_date' || id === 'CURRENT_DATE') replacement = `<span class="db-field-value">${today}</span>`
      else replacement = `<span class="db-field-value">[${escapeHtml(field.fieldLabel)}]</span>`
    } else {
      replacement = renderFieldInput(field)
    }
    out = out.split('{{' + field.mergeTag + '}}').join(replacement)
  }
  out = out.replace(/\{\{CURRENT_DATE\}\}/g, `<span class="db-field-value">${today}</span>`)
  out = out.replace(/\{\{COMPANY_NAME\}\}/g, '<span class="db-field-value">Sample Company Name</span>')
  out = out.replace(/\{\{([A-Z_0-9]+)\}\}/g, (m, tag: string) => (DB_PLACEHOLDER[tag] ? `<span class="db-field-value">${DB_PLACEHOLDER[tag]}</span>` : m))
  return out
}
