import { withClassicSite } from '../../lib/classicSiteLinks'
/*
 * CapEx <-> R&M conversion on a project page: the classic "Capex and R/M project conversion" report.
 * The Maestro runs the report's server code with the form read and sends its parts as JSON
 * (facts.conversion): the Linked card, whether the status allows converting, and, on a converted original,
 * the project it became. The pieces go where the classic page script moves them: the Convert button
 * at the right of the first section's header, the ticket number history under it, the Linked card
 * beside that section. The window is the classic one (./vendor/conversion.ts, loaded on click) and
 * calls the classic /b/projectConversion.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { setSafeHtml } from '../../lib/safeHtml'
import { entryLink, isPlainClick, openLink } from '../incident-reports/lib/spaLinks'
import { applyStatusBadges } from '../project-contracting/vendor/statusBadge'
import './styles.css'

export interface Conversion {
  /** The project's status allows converting; the endpoint decides whether this user may. */
  offer: boolean
  /** A converted original: kept for reference, read only for everyone. */
  converted: boolean
  /** The project it became (classic link); null when this user may not open it. */
  destination: { ticket: string; url: string } | null
  /** The Linked card's HTML, or "". */
  linked: string
}

/** The classic report's formula id (530024__FID_<name>), whose row holds the banner. */
export const CONVERSION_REPORT = 'capexRmProjectConversion'

const OTHER_FORM: Record<string, string> = { projects: 'maintenanceReq', maintenanceReq: 'projects' }

export function parseConversion(raw: string | undefined): Conversion | null {
  if (!raw) return null
  try {
    const c = JSON.parse(raw) as Partial<Conversion>
    return { offer: !!c.offer, converted: !!c.converted, destination: c.destination ?? null, linked: String(c.linked || '') }
  } catch {
    return null
  }
}

/** A link to a project or incident by its classic address: in this site, or the classic page in a new tab. */
function RecordAnchor({ url, form, children }: { url: string; form: string; children: string }) {
  const navigate = useNavigate()
  const link = entryLink(url, form)
  if (!link) return <>{children}</>
  return (
    <a
      href={link.href}
      {...(link.spa ? {} : { target: '_blank', rel: 'noopener' })}
      onClick={e => {
        if (!link.spa || !isPlainClick(e as unknown as MouseEvent)) return
        e.preventDefault()
        navigate(link.path)
      }}
    >{children}</a>
  )
}

/** The note at the top of a converted original (scripts/convertedBanner.ts). */
export function ConvertedBanner({ form, destination }: { form: string; destination: Conversion['destination'] }) {
  const label = destination?.ticket || 'the new project'
  return (
    <div className="pcvBanner" role="note">
      This project was converted to {destination ? <RecordAnchor url={destination.url} form={OTHER_FORM[form]}>{label}</RecordAnchor> : label}. Its details are kept here for reference.
    </div>
  )
}

interface PageProps {
  recordId: string
  form: string
  entryId: string
}

async function readConversion(action: 'access' | 'history', { recordId, entryId }: PageProps): Promise<Record<string, unknown> | null> {
  const res = await fetch(`/b/projectConversion?${new URLSearchParams({ action, propertyId: recordId, entryId })}`)
  const json = await res.json()
  return res.ok && json && json.success !== false ? json : null
}

/** Convert to Capex / Convert to R&M: shown once the endpoint says this user has full access to both. */
export function ConvertButton({ recordId, form, entryId }: PageProps) {
  const navigate = useNavigate()
  const navRef = useRef(navigate)
  navRef.current = navigate
  const [show, setShow] = useState(false)
  const live = useRef(true)
  const close = useRef<(() => void) | null>(null)
  useEffect(() => {
    live.current = true
    readConversion('access', { recordId, form, entryId })
      .then(a => { if (live.current && a?.canConvert) setShow(true) })
      .catch(() => { /* no access answer: keep the button hidden */ })
    return () => {
      live.current = false
      close.current?.()
    }
  }, [recordId, form, entryId])
  if (!show) return null
  const start = async () => {
    const w = await import('./vendor/conversion')
    if (!live.current) return
    close.current = w.closeConversion
    await w.startConversion({
      recordId,
      entryId,
      openProject: url => {
        if (!live.current) return
        const link = entryLink(url, OTHER_FORM[form])
        if (link?.spa) navRef.current(link.path)
        else if (link) window.location.assign(withClassicSite(link.href))
      },
    })
  }
  return (
    <div className="capex-convert">
      <button type="button" id="convertButton" className="btn btn-default" onClick={() => void start()}>
        Convert {form === 'maintenanceReq' ? 'to Capex' : 'to R&M'}
      </button>
    </div>
  )
}

interface History {
  rows: { ticketNumber: string; changedAt: string; changedBy: string; reason: string }[]
  convertedFrom: { ticketNumber: string; url: string } | null
}

/** The ticket number history, as a row under the first section's header; nothing until the number has changed. */
export function TicketHistoryRow({ recordId, form, entryId }: PageProps) {
  const [h, setH] = useState<History | null>(null)
  useEffect(() => {
    let live = true
    readConversion('history', { recordId, form, entryId })
      .then(d => { if (live && d) setH({ rows: (d.rows as History['rows']) || [], convertedFrom: (d.convertedFrom as History['convertedFrom']) || null }) })
      .catch(() => { /* history is informational; a failure leaves the page as it was */ })
    return () => { live = false }
  }, [recordId, form, entryId])
  // Only worth a card once the number has changed or the project came from a conversion.
  if (!h || (h.rows.length < 2 && !h.convertedFrom)) return null
  return (
    <tr className="rform__row">
      <td colSpan={4} style={{ paddingLeft: '12px' }}>
        <div id="pcvHistory">
          <details className="pcvCard">
            <summary className="pcvTitle">Ticket number history</summary>
            <table className="pcvTable">
              <thead><tr><th>Ticket #</th><th>Date</th><th>By</th><th>Reason</th></tr></thead>
              <tbody>
                {h.rows.map((r, i) => <tr key={i}><td>{r.ticketNumber}</td><td>{r.changedAt}</td><td>{r.changedBy}</td><td>{r.reason}</td></tr>)}
              </tbody>
            </table>
            {h.convertedFrom && <div className="pcvMeta">Converted from <RecordAnchor url={h.convertedFrom.url} form={OTHER_FORM[form]}>{h.convertedFrom.ticketNumber}</RecordAnchor></div>}
          </details>
        </div>
      </td>
    </tr>
  )
}

/** The form a Linked row opens, by its type tag (scripts/linkedRecords.ts KIND_LABEL). */
const FORM_BY_TAG: Record<string, string> = { 'Incident report': 'incidentReport', 'R&M': 'maintenanceReq', CapEx: 'projects' }

/** The Linked card: the incident this project was created from, and the other projects created from it. */
export function LinkedCard({ html }: { html: string }) {
  const navigate = useNavigate()
  const navRef = useRef(navigate)
  navRef.current = navigate
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    setSafeHtml(host, html)
    host.querySelector('.pjLinked')?.classList.add('pjLinked--side')
    applyStatusBadges(host as unknown as Document, undefined)
    host.querySelectorAll<HTMLAnchorElement>('a.pjLinked-link').forEach(a => {
      const tag = a.closest('.pjLinked-row')?.querySelector('.pjLinked-tag')?.textContent?.trim() ?? ''
      const link = entryLink(a.getAttribute('href'), FORM_BY_TAG[tag] ?? '')
      if (!link || !FORM_BY_TAG[tag]) return
      a.href = link.href
      if (!link.spa) {
        a.target = '_blank'
        a.rel = 'noopener'
        return
      }
      a.addEventListener('click', e => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        openLink(link, path => navRef.current(path))
      })
    })
    host.querySelectorAll<HTMLButtonElement>('.pjLinked-toggle').forEach(toggle => {
      toggle.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') !== 'true'
        toggle.setAttribute('aria-expanded', String(open))
        toggle.setAttribute('aria-label', open ? 'Collapse linked records' : 'Expand linked records')
        toggle.textContent = open ? '−' : '+'
        const content = host.querySelector<HTMLElement>('.pjLinked-content')
        if (content) content.hidden = !open
      })
    })
    host.querySelectorAll<HTMLButtonElement>('.pjLinked-more').forEach(button => {
      button.addEventListener('click', () => {
        button.closest('.pjLinked-body')?.querySelectorAll<HTMLElement>('.pjLinked-row[hidden]').forEach(row => { row.hidden = false })
        button.remove()
      })
    })
    return () => host.replaceChildren()
  }, [html])
  // display: contents, so the card itself is the flex item (and sticks) beside the section.
  return <div ref={ref} style={{ display: 'contents' }} />
}
