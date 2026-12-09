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
import { useState, type CSSProperties, type ReactNode } from 'react'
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
  globalDocumentsMerge: 'documents',
  globalFormsMerge: 'notes',
  externalNotesMerge: 'externalNotes',
  contractProjectCapexMerge: 'contracting',
  contractProjectRmMerge: 'contracting',
  contractorChangeOrders: 'changeOrders',
  GlobalInvoices: 'invoices',
  projectCompleteCancelButton: 'completeCancel',
  globalActionItems: 'actionItems',
}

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
  /** The manifest fields a group report lays out, shown for the current values. */
  owned: (reportKey: string) => ManifestField[]
  /** The SPA input (or read-only text) for one field. */
  fieldNode: (key: string) => ReactNode
  /** Submit for approval (the form's Submit signature), when the caller can. */
  submit?: { key: string; can: boolean; start: () => void }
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
export function StatusPill({ label }: { label: string }) {
  const s = label ? statusStyle('project', label) : null
  if (!s) return <span>{label}</span>
  return <span className="fqStatusBadge" style={cssObject(statusBadgeStyle(s.tone))}>{s.label}</span>
}

const FORM_ROUTE: Record<string, string> = {
  assets: 'assets',
  projects: 'projects',
  maintenanceReq: 'maintenanceReq',
  incidentReport: 'incidentReport',
  actionItemsForm: 'actionItemsForm',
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
 * The row for a merge report: a slot for a ported panel, a computed display, a group's own
 * layout, or null when the SPA has nothing for it yet (the harness reports those as MISSING).
 */
export function defaultMerge(r: MergeRow, ctx: MergeCtx): MergeSlot | null {
  const fid = reportFid(r.mf)
  const slot = SLOT_BY_REPORT[fid]
  if (slot) return { node: <SlotTarget name={slot} /> }
  switch (fid) {
    case 'viewOnlyCapexProjectStatus':
    case 'viewOnlyRmProjectStatus':
      return { label: r.mf.label, node: <StatusPill label={String(ctx.entry.fields.status?.display ?? '')} /> }
    case 'globalFormsLinkedItemMerge': {
      const l = ctx.linked
      if (!l) return null
      const route = FORM_ROUTE[l.form]
      return { label: r.mf.label, node: route ? <Link to={`/properties/${ctx.recordId}/${route}/${l.entryId}`}>{l.label}</Link> : <span>{l.label}</span> }
    }
    case 'fsmSignature': {
      const key = ctx.submit?.key ?? 'fsmSubmit'
      const sig = ctx.entry.fields[key]?.value as SignatureValue | undefined
      if (sig?.signed) return { label: r.mf.label, node: <span>{classicSigText(sig)}</span> }
      if (ctx.submit?.can) return { label: r.mf.label, node: <button type="button" className="rform__btn" onClick={ctx.submit.start}>Submit</button> }
      return null
    }
    case 'moveProjectTimeline':
      // Classic shows the button to anyone viewing an approved project; the write needs edit access.
      return ctx.facts.status === 'approved' && ctx.canWrite ? { node: <Reschedule ctx={ctx} /> } : null
    case 'expectedLifeMerge': {
      const node = expectedLife(ctx.owned(r.mf.key), ctx)
      return node ? { label: r.mf.label, node } : null
    }
  }
  // Group reports that lay out their own fields (cost lines have no FID on older orgs).
  const owned = ctx.owned(r.mf.key)
  if (owned.length) {
    const line = costLine(owned, ctx)
    if (line) return { label: r.mf.label, node: line }
  }
  return null
}
