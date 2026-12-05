// The Claims section of an incident report, ported from faciliq-relate-apps
// apps/merge-reports/vanilla/incident-report-master-merge static/claims.ts: the claims opened on
// this report and Add claim. The classic /b/claims endpoint decides what the viewer gets (same
// requests and bodies): without the claims permission it sends no claims and nothing is drawn, and
// nothing shows until the report is submitted.
// Port changes: a claim's number opens the SPA claim page (classic in a new tab when its link cannot
// be read); after Add claim the new claim opens there too. The
// "completed by Claims" sign-off is a line under the section (the SPA has no approvals table to
// add a row to).
import { entryLink, isPlainClick, openLink } from '../incident-reports/lib/spaLinks'
import { statusBadgeHtml } from '../project-contracting/vendor/statusBadge'

/** From faciliq-relate-apps lib/claims/rules.ts. */
const UNASSIGNED_LABEL = 'Claims Department'

interface ClaimSignOff {
  name: string
  claimNumber: string
  date: string
}

/** From faciliq-relate-apps lib/claims/rules.ts. */
function parseClaimSignOff(value: string): ClaimSignOff | null {
  const m = /^(.*) \(Claims(?:, (.*))?\) on (\d{4}-\d{2}-\d{2})$/.exec(String(value || '').trim())
  if (!m || !m[1].trim()) return null
  return { name: m[1].trim(), claimNumber: (m[2] || '').trim(), date: m[3] }
}

interface IncidentClaim {
  id: string
  claimNumber: string
  claimStatus: string
  assignedToName: string
  nextActionDate: string
  overdue: boolean
  created: string
  determination: string
  viewUrl: string
}

interface IncidentClaims {
  ok: boolean
  access: boolean
  canAdd: boolean
  claims: IncidentClaim[]
  incident?: { submitted: boolean } | null
  signOff?: string
  error?: string
}

const ENDPOINT = '/b/claims'

const esc = (value: unknown): string => String(value == null ? '' : value).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)

function formatDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}

async function read(response: Response): Promise<IncidentClaims> {
  const body = await response.json().catch(() => null)
  if (!response.ok || !body || body.ok === false) throw new Error((body && body.error) || `Claims request failed (${response.status}).`)
  return body as IncidentClaims
}

function load(propertyId: string, incidentId: string): Promise<IncidentClaims> {
  const query = new URLSearchParams({ action: 'forIncident', propertyId, incidentId }).toString()
  return fetch(`${ENDPOINT}?${query}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } }).then(read)
}

function addClaim(propertyId: string, incidentId: string): Promise<{ claim?: IncidentClaim }> {
  return fetch(ENDPOINT, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'create', propertyId, incidentId }),
  }).then(read) as Promise<{ claim?: IncidentClaim }>
}

function claimRow(claim: IncidentClaim): string {
  const link = entryLink(claim.viewUrl, 'claims')
  const href = link ? link.href : ''
  const number = esc(claim.claimNumber || 'Claim')
  const next = formatDate(claim.nextActionDate)
  return `<tr>
    <td>${href ? `<a class="irClaims-link" href="${esc(href)}"${link && link.spa ? ` data-path="${esc(link.path)}"` : ' target="_blank" rel="noopener"'}>${number}</a>` : number}</td>
    <td>${statusBadgeHtml('claim', claim.claimStatus)}</td>
    <td>${esc(claim.assignedToName || UNASSIGNED_LABEL)}</td>
    <td>${claim.overdue ? `<span class="irClaims-overdue">${esc(next)} <span class="irClaims-tag">Overdue</span></span>` : esc(next)}</td>
    <td>${esc(formatDate(claim.created))}</td>
    <td>${esc(claim.determination)}</td>
  </tr>`
}

function draw(mount: HTMLElement, data: IncidentClaims, message: string): void {
  const rows = data.claims.map(claimRow).join('')
  mount.innerHTML = `<div class="irClaims-head">
      <h3 class="fsection__title">Claims</h3>
      ${data.canAdd ? `<button type="button" class="irClaims-btn" data-add-claim><span aria-hidden="true">+</span> Add claim</button>` : ''}
    </div>
    ${message ? `<div class="irClaims-error" role="alert">${esc(message)}</div>` : ''}
    ${
      rows
        ? `<div class="irClaims-scroll"><table class="irClaims-table">
            <thead><tr><th>Claim #</th><th>Status</th><th>Assigned to</th><th>Next action</th><th>Created</th><th>Determination</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>`
        : `<div class="irClaims-empty">No claims on this incident report.</div>`
    }`
}

function signOffLine(text: string): string {
  const s = parseClaimSignOff(text)
  if (!s) return ''
  const claim = s.claimNumber ? `Claim ${esc(s.claimNumber)}` : 'Claims'
  return `<div class="irClaims-signoffLine"><span class="irClaims-signoffLabel">Completed by Claims</span> ${esc(s.name)} on ${esc(formatDate(s.date))}${s.claimNumber ? ` (${claim})` : ''}</div>`
}

/**
 * Draws the section into `mount` (left empty when the viewer gets nothing) and calls `shown` with
 * whether anything was drawn. Returns a dispose function.
 */
export function mountIncidentClaims(mount: HTMLElement, propertyId: string, incidentId: string, shown: (on: boolean) => void, navigate: (path: string) => void): () => void {
  let live = true
  const show = (data: IncidentClaims, message = '') => {
    if (!live) return
    const line = signOffLine(data.signOff || '')
    if (data.access && data.incident && data.incident.submitted) {
      draw(mount, data, message)
      if (line) mount.insertAdjacentHTML('beforeend', line)
      shown(true)
    } else if (line) {
      mount.innerHTML = line
      shown(true)
    } else {
      mount.innerHTML = ''
      shown(false)
    }
  }
  const refresh = (message = '') => load(propertyId, incidentId).then(data => show(data, message))

  const onClick = (event: MouseEvent) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>('a.irClaims-link[data-path]')
    if (anchor) {
      if (isPlainClick(event)) {
        event.preventDefault()
        navigate(anchor.dataset.path || '')
      }
      return
    }
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-add-claim]')
    if (!button || button.disabled) return
    if (!window.confirm('Open a new claim on this incident report?')) return
    button.disabled = true
    addClaim(propertyId, incidentId)
      .then(created => {
        const href = created.claim && created.claim.viewUrl
        const link = href ? entryLink(href, 'claims') : null
        if (link) {
          openLink(link, navigate)
          if (link.spa) return
        }
        return refresh()
      })
      .catch(error => refresh(error instanceof Error ? error.message : String(error)).catch(() => (button.disabled = false)))
  }
  mount.addEventListener('click', onClick)
  // A failed load draws nothing: the incident report itself does not depend on claims.
  refresh().catch(() => shown(false))
  return () => {
    live = false
    mount.removeEventListener('click', onClick)
    mount.innerHTML = ''
  }
}
