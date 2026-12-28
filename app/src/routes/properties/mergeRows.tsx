/*
 * What each classic merge-report row shows in the SPA form (see docs/MERGE-REPORT-INVENTORY.md).
 *
 * Reports are named by their FID (`530024__FID_<name>` → `<name>`); numeric report ids differ by
 * org, so a report without an FID is recognised by the fields it owns (cost lines) or not at all.
 *
 * - List and interactive reports already ported as panels draw in a slot (slots.tsx): the panel
 *   portals itself into its report's row.
 * - Display reports computed from the entry: Status pill, linked Asset, Submit signature.
 * - Group reports that lay out their own fields: the cost lines ("Qty: _ UOM: _ @ _ Per Unit = _
 *   Total (USD)") and Expected life, with the SPA's inputs in place of the classic merge tags.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { applyWorkDateEvent, coerceMonth, isBudgetedCapex, limitsForContext, MONTH_LABELS, monthBlocked, nativeToRelate, relateToNative, workingYearHint, type WorkDateContext, type WorkDateSnapshot } from '../../ported/capex-work-date/workDatePolicy'
import { maestroPost } from '../../lib/useMaestro'
import { Button, Modal } from '../../ui'
import { Link } from 'react-router-dom'
import type { Entry, SignatureValue } from '../../lib/fields'
import type { ClassicRow } from '../../lib/manifest'
import type { ManifestField } from '../../lib/manifestTypes'
import { statusStyle } from '../../ported/projects-search/shared/statusBadge'
import { statusBadgeStyle } from '../../ported/incident-reports/lib/statusPill'
import { classicSigText, type MergeSlot } from './ClassicForm'
import { SlotTarget } from './slots'
import SubStatusRow from './SubStatusRow'
import Reallocations from '../../ported/reallocation/Reallocations'
import ApprovalSignatures from '../../ported/approval-signatures/ApprovalSignatures'
import ChangeHistoryButton from '../../ported/change-history/ChangeHistoryButton'
import { CONVERSION_REPORT, ConvertedBanner, parseConversion } from '../../ported/project-conversion/Conversion'
import ChangeCostButton from '../../ported/change-cost/ChangeCostButton'
import { maestroGet } from '../../lib/useMaestro'
import { cleanHtml } from '../../lib/safeHtml'
import AddRmProject from '../../ported/action-item-rm/AddRmProject'
import NoteEmail from '../../ported/send-notes-email/NoteEmail'
import InvoiceSubmit from '../../ported/invoice-submit/InvoiceSubmit'
import { ContractCard, LienNotice } from '../../ported/invoice-submit/InvoicePage'

type CostReport = 'cost' | 'obr' | 'ins' | 'pca' | 'rev' | 'sol' | 'rm'
/** One read of the entry's Change Cost buttons per loaded entry (every cost row shares it). */
const changeCostReads = new WeakMap<object, Promise<Record<string, string>>>()

/** The cost report's "Change Cost" button (Submitted, Cost Edit): the classic report's own markup. */
function ChangeCost({ ctx, report }: { ctx: MergeCtx; report: CostReport }) {
  const [html, setHtml] = useState('')
  useEffect(() => {
    let live = true
    // A project that is not saved yet has no cost to change.
    if ((ctx.form !== 'projects' && ctx.form !== 'maintenanceReq') || ctx.entry.id === 'new') return
    let read = changeCostReads.get(ctx.entry)
    if (!read) {
      read = maestroGet<{ buttons: Record<string, string> }>('entryChangeCost', { recordId: ctx.recordId, form: ctx.form, entryId: ctx.entry.id })
        .then(d => d.buttons || {})
        .catch(() => ({}))
      changeCostReads.set(ctx.entry, read)
    }
    read.then(b => { if (live) setHtml(b[report] || '') })
    return () => { live = false }
  }, [ctx.entry, ctx.form, ctx.recordId, report])
  if (!html) return null
  return <ChangeCostButton html={html} report={report} onChanged={ctx.reload} />
}

type MergeRow = Extract<ClassicRow, { kind: 'merge' }>

/** `530024__FID_globalPhotosMerge` → `globalPhotosMerge`; '' for a numeric report id. */
export function reportFid(mf: ManifestField): string {
  const id = mf.mergeReport?.id ?? ''
  const i = id.indexOf('FID_')
  return i < 0 ? '' : id.slice(i + 4)
}

/** Reports whose ported panel draws in the row (slot name). */
const SLOT_BY_REPORT: Record<string, string> = {
  globalPhotosMerge: 'photos',
  IndividualsInvolved: 'individuals',
  witnesses: 'witnesses',
  incidentRmAdd: 'irProjects',
  incidentReportMasterMerge: 'claims',
  globalDocumentsMerge: 'documents',
  globalFormsMerge: 'notes',
  externalNotesMerge: 'externalNotes',
  contractProjectCapexMerge: 'contracting',
  contractProjectRmMerge: 'contracting',
  contractorChangeOrders: 'changeOrders',
  GlobalInvoices: 'invoices',
  projectCompleteCancelButton: 'completeCancel',
  globalActionItems: 'actionItems',
  globalProjectsMerge: 'capexProjects',
  globalRMItemsMerge: 'rmProjects',
  assetInfoPopulation: 'buildingSystem',
  buildingProjects: 'buildingProjects',
  assetSiteEvaluations: 'siteEvaluations',
  siteVisitMerge: 'siteVisit',
  siteVisitsNotesMerge: 'notes',
  invoiceLienUpload: 'documents',
  // Property Information.
  rmPropertyLevelBudget: 'rmBudgets',
  propertyActiveContractors: 'activeContractors',
  propertyManagementContactsEditor: 'mgmtContacts',
  propertyInsuranceDocumentsEditor: 'insuranceDocs',
  insuranceDocumentsWidget: 'insuranceDocs',
  // Vendor/Contractor Info.
  contractorNotesMerge: 'contractorNotes',
  vendorPacketDocuments: 'vendorPacketDocs',
  vendorInfoPropSearchMerge: 'vendorProperties',
}

/** A report that prints its own section header (change orders, photos, …): classic ends the section above it there. */
export const isSectionReport = (r: ClassicRow): boolean => r.kind === 'merge' && !!SLOT_BY_REPORT[reportFid(r.mf)]

export interface MergeCtx {
  recordId: string
  form: string
  entry: Entry
  draft: Record<string, unknown>
  linked: { label: string; form: string; entryId: string } | null | undefined
  /** Export values the classic scripts test (status, typeOfProject). */
  facts: Record<string, string>
  /** Whether the caller may change this entry (not view-only). */
  canWrite: boolean
  /** Read the entry again (after a write a report made). */
  reload: () => void
  /** Whether the form has unsaved edits now. */
  isDirty: () => boolean
  /** Set a field in the draft (a report's own control writes a field). */
  setField: (key: string, v: unknown) => void
  /** Whether a field is editable here. */
  canEditKey: (key: string) => boolean
  /** The manifest fields a group report lays out, shown for the current values. */
  owned: (reportKey: string) => ManifestField[]
  /** Option ids or labels a classic page script hides, per field (Maestro hiddenOptions). */
  hiddenOptions?: Record<string, string[]>
  /** The SPA input (or read-only text) for one field. */
  fieldNode: (key: string) => ReactNode
  /** Submit for approval (the form's Submit signature), when the caller can. */
  submit?: { key: string; can: boolean; start: () => void }
  /** Save the draft once the fields just set have rendered (a report's own Submit). */
  saveSoon?: () => void
}

function cssObject(css: string): CSSProperties {
  const out: Record<string, string> = {}
  for (const part of css.split(';')) {
    const i = part.indexOf(':')
    if (i < 0) continue
    const k = part.slice(0, i).trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    if (k) out[k] = part.slice(i + 1).trim()
  }
  return out as CSSProperties
}

/** The project status as classic's status report draws it: the shared pill, or plain text. */
export function StatusPill({ label, kind = 'project', text }: { label: string; kind?: 'project' | 'incident' | 'contractor'; text?: string }) {
  const s = label ? statusStyle(kind, label) : null
  if (!s) return <span>{text ?? label}</span>
  return <span className="fqStatusBadge" style={cssObject(statusBadgeStyle(s.tone))}>{text ?? s.label}</span>
}

const FORM_ROUTE: Record<string, string> = {
  claims: 'claims',
  assets: 'assets',
  projects: 'projects',
  maintenanceReq: 'maintenanceReq',
  incidentReport: 'incidentReport',
  actionItemsForm: 'actionItemsForm',
  propertyInvoices: 'propertyInvoices',
  contractorChangeOrders: 'contractorChangeOrders',
  buildings: 'buildings',
  siteAuditForm: 'siteAuditForm',
  propertyInformation: 'propertyInformation',
  siteVisits: 'siteVisits',
}

/** A group report's cost line: Qty, UOM, per-unit cost and total, from the fields it owns. */
function costLine(owned: ManifestField[], ctx: MergeCtx): ReactNode | null {
  const find = (re: RegExp) => owned.find(f => re.test(f.key))
  const units = find(/units$/i)
  const uom = find(/measurement$/i)
  const per = find(/perunitcost$/i)
  const total = find(/costestimate$/i) ?? find(/^estimatedcost$/i)
  if (!units || !uom || !per || !total) return null
  const cur = String(ctx.entry.fields.currencyType?.display || '').trim()
  return (
    <div className="rform__costline">
      <span>Qty: {ctx.fieldNode(units.key)}</span>
      <span>UOM: {ctx.fieldNode(uom.key)}</span>
      <span className="rform__at">@</span>
      <span>{ctx.fieldNode(per.key)} Per Unit =</span>
      <span>{ctx.fieldNode(total.key)} Total ({/^[A-Z]{3}$/.test(cur) ? cur : 'USD'})</span>
      <ChangeCost ctx={ctx} report={ctx.form === 'maintenanceReq' ? 'rm' : ((/^(obr|ins|pca|rev|sol)/i.exec(total.key)?.[1]?.toLowerCase() ?? 'cost') as CostReport)} />
    </div>
  )
}

/** Expected life: "_ Years", and the renewal estimate when there is a renewal date. */
function expectedLife(owned: ManifestField[], ctx: MergeCtx): ReactNode | null {
  const life = owned.find(f => f.key === 'expectedLife')
  if (!life) return null
  const amt = ctx.entry.fields.renewalAmount
  const date = ctx.entry.fields.renewalDate
  return (
    <div className="rform__costline">
      <span>{ctx.fieldNode(life.key)} Years</span>
      {date?.display && (
        <div>Renewal: <span>${String(amt?.value ?? 0)}</span> on <span>{date.display}</span></div>
      )}
    </div>
  )
}

/**
 * Reschedule project (move-project-timeline): on an approved project, pick a year 1 to 30 years
 * after the work date's (next year preselected); the Maestro writes the moved date into the
 * work-date memo and saves, and the post-save moves the project.
 */
function Reschedule({ ctx }: { ctx: MergeCtx }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const wd = String(ctx.entry.fields.workDate?.value ?? ctx.entry.fields.date?.value ?? '')
  const from = Number(wd.slice(0, 4)) || new Date().getFullYear()
  const [year, setYear] = useState(String(from + 1))
  const go = () => {
    setBusy(true)
    setError('')
    maestroPost('projectReschedule', { recordId: ctx.recordId, form: ctx.form, entryId: ctx.entry.id, year: Number(year) })
      .then(() => { setOpen(false); ctx.reload() })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false))
  }
  return (
    <>
      <button type="button" className="btn btn-default moveProjTimeBtn" onClick={() => setOpen(true)}>Reschedule project</button>
      <Modal
        open={open}
        title="Postpone project to which year?"
        onClose={() => setOpen(false)}
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button loading={busy} onClick={go}>Yes</Button>
        </>}
      >
        <select className="rform__select" aria-label="Year" value={year} onChange={e => setYear(e.target.value)}>
          {Array.from({ length: 30 }, (_, i) => from + 1 + i).map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        {error && <div className="banner banner--alert" role="alert">{error}</div>}
      </Modal>
    </>
  )
}

/**
 * Work date (capex-work-date): Month and Year selects in place of the date, under the classic
 * widget's own rules (workDatePolicy): Budgeted Capex only in a future budget year, other types
 * in the current working year; a month stores its first (or last) day, a blank month January.
 */
function WorkDateParts({ ctx }: { ctx: MergeCtx }) {
  const typeField = ctx.entry.fields.typeOfProject
  const typeId = String(ctx.draft.typeOfProject ?? '')
  const projectType = typeField?.options?.find(o => o.value === typeId)?.label ?? (typeId ? String(typeField?.display ?? '') : '')
  const wctx: WorkDateContext = useMemo(() => ({
    projectType,
    budgetedMinIso: ctx.facts.wdBudgetedMin || '',
    currentYear: Number(ctx.facts.wdCurrentYear) || new Date().getFullYear(),
    monthDayAnchor: ctx.facts.wdMonthDay || 'start',
    revenueFutureYears: ctx.facts.wdRevenueFuture === '1',
  }), [projectType, ctx.facts.wdBudgetedMin, ctx.facts.wdCurrentYear, ctx.facts.wdMonthDay, ctx.facts.wdRevenueFuture])
  const iso = String(ctx.draft.workDate ?? '').slice(0, 10)
  const snap = (relate: string, year = '', month = ''): WorkDateSnapshot => ({ relate, native: '', typed: '', year, month, showHint: false })
  const [state, setState] = useState<WorkDateSnapshot>(() => applyWorkDateEvent(snap(nativeToRelate(iso)), wctx, { type: 'load' }))
  const write = (next: WorkDateSnapshot) => {
    setState(next)
    const nextIso = relateToNative(next.relate)
    if (nextIso !== iso) ctx.setField('workDate', nextIso || null)
  }
  // A project type change re-applies the window (Budgeted → future budget year only).
  const lastType = useRef(projectType)
  useEffect(() => {
    if (lastType.current === projectType) return
    lastType.current = projectType
    write(applyWorkDateEvent(snap(nativeToRelate(iso), state.year, state.month), wctx, { type: 'projectTypeChange', projectType }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectType])
  const limits = limitsForContext(wctx, state.year)
  const editable = ctx.canEditKey('workDate')
  const onParts = (year: string, month: string) => {
    const lim = limitsForContext(wctx, year)
    const m = coerceMonth(lim, year, month)
    write(applyWorkDateEvent(snap(nativeToRelate(iso), state.year, state.month), wctx, { type: 'userParts', year, month: m }))
  }
  const yearValue = state.year && limits.years.indexOf(parseInt(state.year, 10)) !== -1 ? state.year : limits.locked ? String(limits.years[0]) : ''
  return (
    <div className="workDateParts">
      <select className="rform__select workDateMonth" aria-label="Work date month" disabled={!editable} value={state.month} onChange={e => onParts(yearValue, e.target.value)}>
        <option value="" disabled={monthBlocked(limits, yearValue, null)}>Month</option>
        {MONTH_LABELS.map((label, i) => <option key={label} value={String(i + 1)} disabled={monthBlocked(limits, yearValue, i + 1)}>{label}</option>)}
      </select>
      <select className="rform__select workDateYear" aria-label="Work date year" disabled={!editable || limits.locked} value={yearValue} onChange={e => onParts(e.target.value, state.month)}>
        {!limits.locked && <option value="">Year</option>}
        {limits.years.map(y => <option key={y} value={String(y)}>{y}</option>)}
      </select>
      {state.showHint && <span className="rform__hint">* Budgeted Capex projects can only be scheduled for a future budget year.</span>}
      {!isBudgetedCapex(projectType) && projectType && <span className="rform__hint">{workingYearHint(projectType, wctx.revenueFutureYears)}</span>}
    </div>
  )
}

/**
 * The row for a merge report: a slot for a ported panel, a computed display, a group's own
 * layout, or null when the SPA has nothing for it yet (the harness reports those as MISSING).
 */
export function defaultMerge(r: MergeRow, ctx: MergeCtx): MergeSlot | null {
  // R&M's FSM signature report has no FID; it is the same widget as the Projects one.
  const label = r.mf.mergeReport?.label ?? ''
  const fid = reportFid(r.mf) || (/fsm signature/i.test(label) ? 'fsmSignature' : /^action item r&m add$/i.test(label) ? 'actionItemRmAdd' : /^asset header$/i.test(label) ? 'assetHeader' : /^building header$/i.test(label) ? 'buildingHeader' : /^building projects$/i.test(label) ? 'buildingProjects' : /^invoice breadcrumb$/i.test(label) ? 'invoiceBreadcrumb' : /^r&m budgets$/i.test(label) ? 'rmPropertyLevelBudget' : /^property active contractors$/i.test(label) ? 'propertyActiveContractors' : /^global forms linked item$/i.test(label) ? 'globalFormsLinkedItemMerge' : '')
  const slot = SLOT_BY_REPORT[fid]
  // Invoice upload: the lien release notice prints above the documents list, as classic.
  if (fid === 'invoiceLienUpload') return { node: <><LienNotice ctx={ctx} /><SlotTarget name={slot} /></> }
  if (slot) return { node: <SlotTarget name={slot} /> }
  switch (fid) {
    case 'viewOnlyCapexProjectStatus':
    case 'viewOnlyRmProjectStatus':
      return {
        label: r.mf.label,
        node: <StatusPill label={String(ctx.entry.fields.status?.display ?? '')} />,
        // Read the entry again for its history row, unless that would drop unsaved edits.
        after: ctx.entry.id !== 'new' && <SubStatusRow projectId={ctx.entry.id} onChanged={() => { if (!ctx.isDirty()) ctx.reload() }} />,
      }
    case 'sendNotesAsEmail': {
      // Send Notes as Email: Share (and Reply on a note with text), as classic's picker and calls.
      const noteText = String(ctx.draft.note ?? ctx.entry.fields.note?.value ?? '').replace(/<[^>]*>/g, '').trim()
      if (!ctx.entry.id) return { label: r.mf.label, node: <span className="muted">Save the note first.</span> }
      return {
        label: r.mf.label,
        node: (
          <NoteEmail
            target={{ recordId: ctx.recordId, noteId: ctx.entry.id }}
            hasNote={noteText !== ''}
            noteText={noteText}
            createdBy={String(ctx.draft.createdBy ?? ctx.entry.fields.createdBy?.value ?? '')}
            onShared={names => {
              if (!names.length) return
              const had = String(ctx.draft.recipients ?? ctx.entry.fields.recipients?.value ?? '').split(',').map(x => x.trim()).filter(Boolean)
              const merged: string[] = []
              for (const n of [...had, ...names]) if (n.trim() && !merged.includes(n.trim())) merged.push(n.trim())
              ctx.setField('recipients', merged.join(', '))
              ctx.saveSoon?.()
            }}
          />
        ),
      }
    }
    case 'defAssetBuildingSystemFieldsSelect':
      return ctx.entry.id
        ? { node: <Link to={'/settings/building-system-fields?asset=' + encodeURIComponent(ctx.entry.id)}>Edit building system fields</Link> }
        : { node: <span className="muted">Save the default asset first.</span> }
    case 'globalFormsLinkedItemMerge': {
      const l = ctx.linked
      if (!l) return null
      const route = FORM_ROUTE[l.form]
      return { label: r.mf.label, node: route ? <Link to={`/properties/${ctx.recordId}/${route}/${l.entryId}`}>{l.label}</Link> : <span>{l.label}</span> }
    }
    case 'fsmSignature': {
      const key = ctx.submit?.key ?? 'fsmSubmit'
      const sig = ctx.entry.fields[key]?.value as SignatureValue | undefined
      if (sig?.signed) return { node: <label className="rform__btn rform__sig"><input type="checkbox" checked disabled />{classicSigText(sig)}</label> }
      // The box asks first, then saves and submits (classic signs it on the next save).
      if (ctx.submit?.can) return { node: <label className="rform__btn rform__sig"><input type="checkbox" checked={false} onChange={ctx.submit.start} />Submit for approval</label> }
      return null
    }
    case 'approvalSignaturesMerge':
      return { label: r.mf.label, node: <ApprovalSignatures recordId={ctx.recordId} form={ctx.form} entryId={ctx.entry.id} onChanged={ctx.reload} /> }
    case 'changeHistoryCapex':
    case 'changeHistoryRm':
      if (ctx.form !== 'projects' && ctx.form !== 'maintenanceReq') return null
      return { node: <ChangeHistoryButton recordId={ctx.recordId} form={ctx.form} entryId={ctx.entry.id} onChanged={ctx.reload} /> }
    case 'buildingHeader':
      // Building Header (building-header): the breadcrumb back to the property summary.
      return {
        node: (
          <ol className="breadcrumb">
            <li><Link to={`/properties/${ctx.recordId}`}>Property Summary</Link></li>
            <li className="active">{String(ctx.entry.fields.buildingName?.value ?? '')}</li>
          </ol>
        ),
      }
    case 'invoiceBreadcrumb': {
      // Invoice Breadcrumb (invoice-breadcrumb): the linked project's / R&M item's ticket number.
      const f = ctx.facts
      const route = FORM_ROUTE[f.linkedForm ?? '']
      return {
        node: (
          <>
            <ol className="breadcrumb">
              <li>{route && f.linkedId ? <Link to={`/properties/${ctx.recordId}/${route}/${f.linkedId}`}>{f.linkedTicket ?? ''}</Link> : null}</li>
            </ol>
            {/* invoice-lien-upload's contract card: above the first field (classic, at this width). */}
            <ContractCard json={f.invoiceCard} />
          </>
        ),
      }
    }
    case 'assetHeader': {
      // Asset Header (asset-header): the breadcrumb back to the property summary.
      const f = ctx.entry.fields
      const name = String(f.displayName?.value || f.assetName?.value || '')
      return {
        node: (
          <ol className="breadcrumb">
            <li><Link to={`/properties/${ctx.recordId}`}>Property Summary</Link></li>
            <li className="active">{name}</li>
          </ol>
        ),
      }
    }
    case 'actionItemGroupsMR':
      // Action Item Groups (action-item-groups-mr): the groups field, offering only the groups the
      // top-level Property Settings turn on (Maestro hiddenOptions).
      if (!ctx.entry.fields.actionItemGroups) return null
      if (ctx.canEditKey('actionItemGroups')) return { label: r.mf.label, node: ctx.fieldNode('actionItemGroups') }
      {
        // Locked (a completed item): classic's mergeTag("F") still prints the checkbox group.
        const f = ctx.entry.fields.actionItemGroups
        const ids = Array.isArray(f.value) ? f.value.map(String) : []
        const hide = (ctx.hiddenOptions?.actionItemGroups ?? []).map(h => h.toLowerCase())
        const opts = (f.options ?? []).filter(o => ids.includes(o.value) || !(o.inactive || hide.includes(o.value.toLowerCase()) || hide.includes(o.label.toLowerCase())))
        return {
          label: r.mf.label,
          node: (
            <div className="rform__opts" role="group" aria-label={r.mf.label}>
              {opts.map(o => (
                <span key={o.value} className="rform__opt">
                  <input id={`aig-${o.value}`} type="checkbox" checked={ids.includes(o.value)} disabled readOnly />
                  <label className="rform__btn rform__btn--off" htmlFor={`aig-${o.value}`}>{o.label}</label>
                </span>
              ))}
            </div>
          ),
        }
      }
    case 'invoiceSubmissionPrecheck': {
      if (ctx.form !== 'propertyInvoices') return null
      return { label: r.mf.label, node: <InvoiceSubmit ctx={ctx} saveSoon={ctx.saveSoon ?? (() => {})} /> }
    }
    case 'actionItemRmAdd': {
      if (ctx.form !== 'actionItemsForm' || !ctx.canWrite) return null
      const f = ctx.entry.fields
      const t = (k: string) => String(f[k]?.display ?? f[k]?.value ?? '')
      return { label: r.mf.label, node: <AddRmProject propertyId={ctx.recordId} entryId={ctx.entry.id} ticket={t('ticketNumber')} actionItem={t('actionItem')} actionItemDesc={t('actionItemDesc')} /> }
    }
    case 'storeInfo': {
      // Store Info (store-info): the property's Email and Phone number, label then value.
      const f = ctx.facts
      const line = (k: string) => f['store' + k + 'Label'] ? (
        <div className="storeInfo" key={k}>
          <label>{f['store' + k + 'Label']}</label>
          <div dangerouslySetInnerHTML={{ __html: cleanHtml(f['store' + k] || '<span class="inactive">[<i>no data</i>]</span>') }} />
        </div>
      ) : null
      return { label: r.mf.label, node: <>{line('Email')}{line('Phone')}</> }
    }
    case CONVERSION_REPORT: {
      // The report's own row: the converted banner. Its button, history and Linked card go to the
      // first section (EntryEditor firstSection).
      const c = parseConversion(ctx.facts.conversion)
      return c?.converted ? { node: <ConvertedBanner form={ctx.form} destination={c.destination} /> } : null
    }
    case 'reallocation':
      // Rows only when the project has moves (the row hides itself while empty).
      return { label: r.mf.label, node: <Reallocations entryId={ctx.entry.id} /> }
    case 'capexWorkDate':
      return { label: r.mf.label, node: <WorkDateParts ctx={ctx} /> }
    case 'moveProjectTimeline':
      // Classic shows the button to anyone viewing an approved project; the write needs edit access.
      return ctx.facts.status === 'approved' && ctx.canWrite ? { node: <Reschedule ctx={ctx} /> } : null
    case 'customYearMerge':
      // Property Settings > Year Start (custom-year-merge): month + day, the working year, and the
      // hidden "M/D" field the classic script keeps in step.
      return { label: r.mf.label, node: <YearStart ctx={ctx} /> }
    case 'BudgetSeason':
      // Property Settings > Budget season (budget-season): Start and End, each Month and Day.
      return {
        label: r.mf.label,
        node: (
          <>
            <div><b>Start</b> <br /> Month: {ctx.fieldNode('startBudgetSeasonMonth')} Day: {ctx.fieldNode('startBudgetSeasonDay')}</div>
            <div><b>End</b> <br /> Month: {ctx.fieldNode('endBudgetSeasonMonth')} Day: {ctx.fieldNode('endBudgetSeasonDay')}</div>
          </>
        ),
      }
    case 'userProfLocAndTitle': {
      // User Profile Location and Title (user-prof-loc-and-title, stored values): "<unit, or the one
      // property, or Multiple properties>: <title>", else nothing; label in the label column.
      const names = (k: string): string[] => {
        const f = ctx.entry.fields[k]
        if (!f) return []
        const ids = Array.isArray(f.value) ? (f.value as unknown[]).map(String) : f.value ? [String(f.value)] : []
        const byId = new Map((f.options ?? []).map(o => [o.value, o.label]))
        const out = ids.map(id => byId.get(id) ?? '').filter(Boolean)
        return out.length || !ids.length ? out : (f.display ? String(f.display).split(/,s*/) : [])
      }
      const loc = names('location')
      const props = names('propLocation')
      const title = names('unitHeadTitle')
      const text = (loc.length || props.length) && title.length ? (loc[0] ? loc[0] : props.length === 1 ? props[0] : 'Multiple properties') + ': ' + title[0] : ''
      return { label: r.mf.label, keep: true, node: <>{text}<br /><br /></> }
    }
    case 'expectedLifeMerge': {
      const node = expectedLife(ctx.owned(r.mf.key), ctx)
      return node ? { label: r.mf.label, node } : null
    }
  }
  // Group reports that lay out their own fields (cost lines have no FID on older orgs).
  const owned = ctx.owned(r.mf.key)
  // A project Reallocate Funds created ($0 budget, money in reallocatedBudget): the cost report
  // prints nothing and hides Budget (cost-estimate; the Maestro hides budget).
  if (ctx.entry.fields.reallocation?.value === true && owned.some(f => f.key === 'costEstimate')) return null
  if (owned.length) {
    const line = costLine(owned, ctx)
    if (line) return { label: r.mf.label, node: line }
  }
  return null
}

const MONTH_NUMBER: Record<string, number> = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 }

/** custom-year-merge calculateDateRange: the working year that holds today, from a start month/day. */
export function workingYear(month: number, day: number, today = new Date()): { start: Date; end: Date } {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const d = new Date(t.getFullYear(), month - 1, day)
  if (d <= t) {
    const end = new Date(d)
    end.setFullYear(end.getFullYear() + 1)
    end.setDate(end.getDate() - 1)
    return { start: d, end }
  }
  const start = new Date(d)
  start.setFullYear(start.getFullYear() - 1)
  const end = new Date(d)
  end.setDate(end.getDate() - 1)
  return { start, end }
}

function YearStart({ ctx }: { ctx: MergeCtx }) {
  const monthField = ctx.entry.fields.yearStartMonth
  const monthId = Array.isArray(ctx.draft.yearStartMonth) ? String(ctx.draft.yearStartMonth[0] ?? '') : String(ctx.draft.yearStartMonth ?? '')
  const monthName = (monthField?.options ?? []).find(o => o.value === monthId)?.label ?? ''
  const month = MONTH_NUMBER[monthName]
  const day = Number(ctx.draft.yearStartDay)
  const range = month && Number.isFinite(day) && day > 0 ? workingYear(month, day) : null
  const md = range ? `${range.start.getMonth() + 1}/${range.start.getDate()}` : ''
  const canWrite = ctx.canEditKey('yearStartMonthDay')
  useEffect(() => {
    if (canWrite && md && ctx.draft.yearStartMonthDay !== md) ctx.setField('yearStartMonthDay', md)
  }, [md, canWrite]) // eslint-disable-line react-hooks/exhaustive-deps
  const us = (d: Date) => d.toLocaleDateString('en-US')
  return (
    <>
      <div>{ctx.fieldNode('yearStartMonth')}{ctx.fieldNode('yearStartDay')}</div>
      <div id="yearStartText">{range && <b>Current working year: {us(range.start)} - {us(range.end)}</b>}</div>
      <br />
    </>
  )
}
