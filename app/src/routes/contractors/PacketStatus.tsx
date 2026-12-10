import { useEffect, useRef } from 'react'
import type { ContractorApprovalCard } from '../../ported/contractor-notes/contractorApprovalCards'

/*
 * The vendor packet's status banner and the contractor approval card, as the classic
 * vendor-packet-documents report draws them on Vendor/Contractor Info. The report prints its state
 * in an inline script (window.__packet*) and a JSON block (contractorApprovalOnRecordData); the
 * SPA does not run the report's scripts, so the state is read out of that markup here and drawn
 * with the same words and colors.
 */

interface PacketType { k: string; l: string; required: boolean }

export interface PacketState {
  types: PacketType[]
  present: Record<string, boolean>
  submitted: boolean
  inFlow: boolean
  active: boolean
  changes: boolean
  staff: boolean
  recordsOnly: boolean
}

export interface ApprovalOnRecord {
  rows: ContractorApprovalCard[]
  summary: string
  signerName: string
  lockActive: boolean
  approvalWarning?: string
}

function jsonAfter<T>(html: string, name: string): T | undefined {
  const m = html.match(new RegExp(`window\\.__packet${name} = (.*?);\\n`))
  if (!m) return undefined
  try { return JSON.parse(m[1]) as T } catch { return undefined }
}

export function readPacketState(html: string): PacketState | null {
  const types = jsonAfter<PacketType[]>(html, 'Types')
  const present = jsonAfter<Record<string, boolean>>(html, 'Present')
  if (!types || !present) return null
  return {
    types,
    present,
    submitted: jsonAfter<boolean>(html, 'Submitted') === true,
    inFlow: jsonAfter<boolean>(html, 'InFlow') === true,
    active: jsonAfter<boolean>(html, 'Active') === true,
    changes: jsonAfter<boolean>(html, 'Changes') === true,
    staff: jsonAfter<boolean>(html, 'Staff') === true,
    recordsOnly: jsonAfter<boolean>(html, 'RecordsOnly') === true,
  }
}

export function readApproval(html: string): ApprovalOnRecord | null {
  const m = html.match(/<script type="application\/json" id="contractorApprovalOnRecordData">([\s\S]*?)<\/script>/)
  if (!m) return null
  try { return JSON.parse(m[1]) as ApprovalOnRecord } catch { return null }
}

type Box = { cls: string; accent: string; bg: string; html: string }

/** The banner the classic page renders for this state (the same branches and copy). */
function packetBox(s: PacketState): Box {
  const box = (cls: string, accent: string, bg: string, html: string): Box => ({ cls, accent, bg, html })
  const staff = s.staff
  const missing = s.types.filter(t => t.required && !s.present[t.k])
  if (s.active) {
    return staff
      ? box('packetActive', '#2e7d32', '#f1f8f2', '<strong>&#10003; This contractor is active.</strong> They can now access projects.')
      : box('packetActive', '#2e7d32', '#f1f8f2', '<strong>&#10003; Your account is active.</strong>')
  }
  if (s.changes) {
    return staff
      ? box('packetChanges', '#c62828', '#fdf1f1', '<strong>&#9888; Changes requested.</strong> An approver rejected the packet; the reason is in Vendor Correspondence. ' + (s.recordsOnly ? 'This contractor does not use FacilIQ: update the packet and Save this form to send it back to approval.' : 'It goes back to approval when the vendor saves this form again.'))
      : box('packetChanges', '#c62828', '#fdf1f1', '<strong>&#9888; Changes requested.</strong> See Notes on this page for what to change. Update your information or documents, then Save to resubmit your packet.')
  }
  if (missing.length) {
    const labels = missing.map(t => esc(t.l)).join(', ')
    return staff
      ? box('packetWarning', '#d9822b', '#fff8ee', '<strong>&#9888; Packet incomplete.</strong> The vendor has not uploaded: ' + labels + '.')
      : box('packetWarning', '#d9822b', '#fff8ee', '<strong>&#9888; Still required:</strong> ' + labels + '. Please upload one of each required document below.')
  }
  if (s.submitted) {
    return staff
      ? box('packetComplete', '#2e7d32', '#f1f8f2', '<strong>&#10003; Packet submitted for review.</strong> ' + (s.inFlow ? 'Approvers act on it under Pending Approvals &rarr; Contractors.' : 'Review the packet, then mark the vendor <a href="#packetActivate" data-jump-active style="color:#1b5e20;text-decoration:underline;font-weight:600;">Active</a> to approve them.'))
      : box('packetComplete', '#2e7d32', '#f1f8f2', '<strong>&#10003; Your packet has been submitted for review.</strong> We\'ll email you once it has been approved.')
  }
  return staff
    ? box('packetReady', '#2b6cb0', '#eef6fc', '<strong>All required documents are uploaded.</strong> The vendor has not submitted yet &mdash; the packet submits when they save this form with the required company fields filled in.')
    : box('packetReady', '#2b6cb0', '#eef6fc', '<strong>All required documents are uploaded.</strong> Complete the required company fields, then Save to submit your packet for review.')
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The Active row of the form (a boolean radio near the bottom). */
function activeRow(): HTMLElement | null {
  return document.querySelector<HTMLElement>('tr[data-key="isactive"]')
}

/** Scroll to Active and flash a green outline round it, as the classic banner link does. */
function jumpToActive(): void {
  const row = activeRow()
  if (!row) { window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); return }
  row.scrollIntoView({ behavior: 'smooth', block: 'center' })
  document.getElementById('packetActivateFlash')?.remove()
  let shown = false
  const flash = () => {
    if (shown) return
    shown = true
    const rect = row.getBoundingClientRect()
    const pad = 6
    const o = document.createElement('div')
    o.id = 'packetActivateFlash'
    o.setAttribute('aria-hidden', 'true')
    o.style.cssText = [
      'position:absolute', `left:${rect.left + window.scrollX - pad}px`, `top:${rect.top + window.scrollY - pad}px`,
      `width:${rect.width + pad * 2}px`, `height:${rect.height + pad * 2}px`, 'border:2px solid #2e7d32',
      'border-radius:8px', 'pointer-events:none', 'z-index:9999', 'opacity:0', 'transition:opacity 0.35s ease',
      'box-sizing:border-box',
    ].join(';')
    document.body.appendChild(o)
    requestAnimationFrame(() => { o.style.opacity = '1' })
    setTimeout(() => { o.style.opacity = '0' }, 1600)
    setTimeout(() => o.remove(), 2100)
  }
  const onEnd = () => { window.removeEventListener('scrollend', onEnd); flash() }
  window.addEventListener('scrollend', onEnd)
  setTimeout(flash, 500)
}

/** The banner at the head of the form (classic hoists it to the form's first child). */
export function PacketBanner({ state }: { state: PacketState }) {
  const b = packetBox(state)
  return (
    <div
      id="packetWarning"
      style={{ margin: '0 0 16px' }}
      onClick={e => {
        const a = (e.target as HTMLElement).closest('[data-jump-active]')
        if (a) { e.preventDefault(); jumpToActive() }
      }}
    >
      <div
        className={`cBox ${b.cls}`}
        style={{ borderLeft: `4px solid ${b.accent}`, background: b.bg, padding: '10px 14px', margin: '0 0 14px', borderRadius: 3 }}
        dangerouslySetInnerHTML={{ __html: b.html }}
      />
    </div>
  )
}

const SUMMARY_CSS = `
.caRecord { margin: 0 0 16px; }
.caRecord .caStepLine { display: inline-block; margin: 0 0 10px; padding: 6px 12px; border: 1px solid #C9E4FD; border-radius: 6px; background: #EFF6FE; color: #0664BA; font-size: 13px; font-weight: 600; }
.caActiveLocked { box-sizing: border-box; display: flex; align-items: center; padding: 0 12px; border: 1px solid #EAB308; border-left-width: 3px; border-radius: 6px; background: #FEFCE8; font-size: 12px; font-style: normal; line-height: 1.3; white-space: nowrap; width: max-content; color: #1B2F4E; }
`

/** Active stays unticked while a step is open; the last approval sets it. */
function lockActive(): () => void {
  const row = activeRow()
  const radios = Array.from(row?.querySelectorAll<HTMLInputElement>('input[type=radio]') ?? [])
  if (!row || !radios.length) return () => {}
  for (const r of radios) { r.disabled = true; r.title = 'Set by the approval steps' }
  const opts = radios[0].closest<HTMLElement>('.rform__opts') ?? radios[0].parentElement
  if (!opts || row.querySelector('.caActiveLocked')) return () => {}
  // Classic gives the note its own cell beside Yes / No; here the SPA row has a single value cell, so
  // the note goes right after the radios in that cell, at their height, on one line.
  const height = opts.getBoundingClientRect().height
  const prevDisplay = opts.style.display
  opts.style.display = 'inline-flex'
  const note = document.createElement('div')
  note.className = 'caActiveLocked'
  note.style.display = 'inline-flex'
  note.style.marginLeft = '12px'
  note.style.verticalAlign = 'middle'
  note.textContent = 'The contractor becomes active when every approval step is done.'
  opts.insertAdjacentElement('afterend', note)
  if (height > 0) note.style.height = `${Math.round(height)}px`
  return () => {
    note.remove()
    opts.style.display = prevDisplay
    for (const r of radios) { r.disabled = false; r.removeAttribute('title') }
  }
}

/** The contractor's own approval card: the step line, the waiting steps' cards, and the Active lock. */
export function ApprovalOnRecordCard({ data }: { data: ApprovalOnRecord }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = host.current
    if (!root) return
    if (!document.getElementById('caRecordStyles')) {
      const style = document.createElement('style')
      style.id = 'caRecordStyles'
      style.textContent = SUMMARY_CSS
      document.head.appendChild(style)
    }
    root.replaceChildren()
    if (data.summary) {
      const line = document.createElement('div')
      line.className = 'caStepLine'
      line.textContent = data.summary
      root.appendChild(line)
    }
    let alive = true
    if (data.rows.length) {
      const cards = document.createElement('div')
      root.appendChild(cards)
      void import('../../ported/contractor-notes/contractorApprovalCards').then(m => {
        if (alive) m.mountContractorApprovalCards(cards, data.rows, { signerName: data.signerName, onRecord: true, approveWarning: data.approvalWarning || '' })
      })
    }
    // The form draws its rows after this panel; wait for the Active row.
    let undo = () => {}
    let tries = 0
    const tick = () => {
      if (!alive || !data.lockActive) return
      if (activeRow()) { undo = lockActive(); return }
      if (++tries < 40) setTimeout(tick, 250)
    }
    tick()
    return () => { alive = false; undo() }
  }, [data])
  if (!data.summary && !data.rows.length && !data.lockActive) return null
  return <div ref={host} id="contractorApprovalOnRecord" className="caRecord" />
}
