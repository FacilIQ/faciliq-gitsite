// Mounts the classic Action Items Checklist page (menu Action Items) in the SPA. The Maestro runs the
// page's own server code (action=checklist) and returns its HTML: the caller's open items as cards
// per property, then the Completed Action Items table. This injects it and runs the page's client
// behaviour, ported from faciliq-relate-apps apps/merge-reports/bundled/action-items-checklist
// static/script.ts:
// - property headers fold their cards; the Completed table folds as classic headF does;
// - Add R&M Project: the classic confirm, then the asset step, then /b/propertyAssets
//   createRMFromActionItem with the classic parameters (it creates the R&M, moves the item's notes,
//   documents and photos to it and completes the item); the new R&M opens in the SPA editor.
// Port changes:
// - The asset step is the shared grouped picker (as Projects Created on incidents), not the
//   checklist's older checkbox list; the requests are the same.
// - Record links open SPA routes (the item in the SPA editor, the linked project / R&M / incident /
//   evaluation in theirs, the property's page); classic opened the Relate pages.
// - Complete: classic ticks the Status signature on the item's edit page (confirm, then Save). Each
//   card gets a Complete button with the same confirm, which asks the Maestro to sign that signature
//   (actionItemComplete).
import { BASENAME } from '../../lib/base'
import { setSafeHtml } from '../../lib/safeHtml'
import { createdRecordUrl } from '../../lib/createdUrl'
import { ApiError, maestroPost } from '../../lib/useMaestro'
import { closeWait, popupWait, sanitize, wireCollapse } from '../project-contracting/mount'
import { PROPERTY_ASSETS, fetchText, pickAsset, showError, swal } from '../incident-widgets/pickAsset'
import { entryLink } from '../incident-reports/lib/spaLinks'

export interface ChecklistOptions {
  navigate: (path: string) => void
  /** Read the checklist again (after Complete). */
  reload: () => void
}

/** Card header class (the linked item's kind) → the property form it is on. */
const LINKED_FORM: Record<string, string> = {
  project: 'projects',
  maintenanceRequest: 'maintenanceReq',
  siteAudit: 'siteAuditForm',
  incidentReport: 'incidentReport',
}

function idsOf(href: string): { record: string; entry: string } {
  try {
    const p = new URL(href, 'https://spa.local').searchParams
    return { record: p.get('_id')?.trim() ?? '', entry: p.get('_id2')?.trim() ?? '' }
  } catch {
    return { record: '', entry: '' }
  }
}

/** Points an anchor at an SPA path (href keeps the basename so a new tab works). */
function toSpa(a: HTMLAnchorElement, path: string): void {
  a.setAttribute('href', BASENAME + path)
  a.dataset.spaPath = path
  a.removeAttribute('target')
}

function mapLinks(host: HTMLElement): void {
  host.querySelectorAll<HTMLElement>('.action-item-card').forEach(card => {
    const kind = Array.from(card.querySelector('.card-header')?.classList ?? []).find(c => c !== 'card-header') ?? ''
    card.querySelectorAll<HTMLAnchorElement>('.card-body a[href]').forEach(a => {
      const { record, entry } = idsOf(a.getAttribute('href') || '')
      if (kind === 'property' && record) toSpa(a, `/properties/${encodeURIComponent(record)}`)
      else if (LINKED_FORM[kind]) {
        const link = entryLink(a.getAttribute('href'), LINKED_FORM[kind])
        if (link && link.spa) toSpa(a, link.path)
      } else if (record && entry) toSpa(a, `/properties/${encodeURIComponent(record)}`)
    })
    const edit = card.querySelector<HTMLAnchorElement>('a.icon-edit-btn[href]')
    const link = edit ? entryLink(edit.getAttribute('href'), 'actionItemsForm') : null
    if (edit && link && link.spa) toSpa(edit, link.path)
  })
  // Completed Action Items: the ticket number opens the item.
  host.querySelectorAll<HTMLAnchorElement>('#completedActionItemsTable a[href]').forEach(a => {
    const link = entryLink(a.getAttribute('href'), 'actionItemsForm')
    if (link && link.spa) toSpa(a, link.path)
  })
}

/** headF writes `groups.addHeader("<id>", <open>)` in a script; the SPA honours `open` after the scripts go. */
function closedHeaders(html: string): string[] {
  return [...html.matchAll(/groups\.addHeader\("([^"]+)",\s*false\)/g)].map(m => m[1])
}

function addCompleteButtons(host: HTMLElement): void {
  host.querySelectorAll<HTMLElement>('.action-item-card .add-rm-project-btn').forEach(rm => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'btn btn-default ck-complete'
    btn.textContent = 'Complete'
    btn.dataset.propertyId = rm.getAttribute('data-property-id') || ''
    btn.dataset.entryId = rm.getAttribute('data-entry-id') || ''
    btn.dataset.ticket = rm.getAttribute('data-ticket') || ''
    rm.insertAdjacentElement('afterend', btn)
  })
}

interface RMFromActionItemData {
  propertyId: string
  actionItemEntryId: string
  actionItem: string
  actionItemDesc: string
}

// One request per click: a double click would otherwise create two projects.
let converting = false

async function createAndNavRM(data: RMFromActionItemData, assetId: string, navigate: (path: string) => void): Promise<void> {
  if (converting) return
  converting = true
  // The classic body, encoding included (actionItem / actionItemDesc / dest are encoded once more).
  const usp = new URLSearchParams()
  usp.append('action', 'createRMFromActionItem')
  usp.append('propertyId', data.propertyId)
  usp.append('assetId', assetId)
  usp.append('actionItemEntryId', data.actionItemEntryId)
  usp.append('actionItem', encodeURIComponent(data.actionItem))
  usp.append('actionItemDesc', encodeURIComponent(data.actionItemDesc))
  usp.append('dest', encodeURIComponent(window.location.href))
  popupWait('Please wait')
  try {
    const answer = (await fetchText(`${PROPERTY_ASSETS}?${usp.toString()}`)).trim()
    // Only a link on this site or the classic site is followed.
    const url = createdRecordUrl(answer)
    if (!url) throw new Error(/^(https?:|\/)/i.test(answer) || !answer ? 'No R&M link came back.' : answer)
    closeWait()
    const link = entryLink(url, 'maintenanceReq')
    if (link && link.spa) navigate(link.path)
    else window.open(link ? link.href : url, '_blank', 'noopener')
  } catch (err) {
    closeWait()
    showError(err instanceof Error && err.message ? err.message : 'Could not create the R&M project.')
  } finally {
    converting = false
  }
}

async function addRm(btn: HTMLElement, navigate: (path: string) => void): Promise<void> {
  const ticket = btn.getAttribute('data-ticket') || 'this action item'
  const data: RMFromActionItemData = {
    propertyId: btn.getAttribute('data-property-id') || '',
    actionItemEntryId: btn.getAttribute('data-entry-id') || '',
    actionItem: btn.getAttribute('data-action-item') || '',
    actionItemDesc: btn.getAttribute('data-action-item-desc') || '',
  }
  const ok = await swal().fire({
    title: 'Convert to R&M?',
    text: `Are you sure you want to convert ${ticket} to an R&M Project? This will also mark this action item as complete.`,
    type: 'question',
    showCancelButton: true,
    confirmButtonText: 'Yes, convert it',
    cancelButtonText: 'Cancel',
    customClass: { popup: 'fq-pick-popup' },
  })
  if (!ok.value) return
  const assetId = await pickAsset(data.propertyId)
  if (assetId) await createAndNavRM(data, assetId, navigate)
}

async function complete(btn: HTMLButtonElement, reload: () => void): Promise<void> {
  const ok = await swal().fire({
    title: 'Mark as Complete?',
    text: 'Are you sure you want to mark this action item as complete?',
    type: 'question',
    showCancelButton: true,
    confirmButtonText: 'Yes, mark complete',
    cancelButtonText: 'Cancel',
    customClass: { popup: 'fq-pick-popup' },
  })
  if (!ok.value) return
  btn.disabled = true
  popupWait('Please wait')
  try {
    await maestroPost('actionItemComplete', { recordId: btn.dataset.propertyId || '', entryId: btn.dataset.entryId || '' })
    closeWait()
    reload()
  } catch (err) {
    closeWait()
    btn.disabled = false
    showError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not complete the action item.')
  }
}

/** Injects the checklist HTML and wires it. Returns a dispose function. */
export function mountChecklist(host: HTMLElement, html: string, opts: ChecklistOptions): () => void {
  const closed = closedHeaders(html)
  setSafeHtml(host, html)
  mapLinks(host)
  sanitize(host)
  wireCollapse(host)
  for (const id of closed) {
    const title = host.querySelector<HTMLElement>(`.sectionTitle img[id="${CSS.escape(id)}"]`)?.closest<HTMLElement>('.sectionTitle')
    if (title && !title.classList.contains('is-closed')) title.click()
  }
  addCompleteButtons(host)
  host.querySelectorAll<HTMLElement>('.propHeader').forEach(h => {
    h.setAttribute('role', 'button')
    h.setAttribute('tabindex', '0')
    h.setAttribute('aria-expanded', 'true')
  })

  const toggleProperty = (header: HTMLElement) => {
    const container = header.nextElementSibling as HTMLElement | null
    if (!container || !container.classList.contains('action-items-container')) return
    const isClosed = container.style.display === 'none'
    container.style.display = isClosed ? 'flex' : 'none'
    header.querySelector('.caret')?.classList.toggle('up', !isClosed)
    header.setAttribute('aria-expanded', String(isClosed))
  }

  const onClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement
    const header = t.closest<HTMLElement>('.propHeader')
    if (header && host.contains(header)) {
      toggleProperty(header)
      return
    }
    const rm = t.closest<HTMLElement>('.add-rm-project-btn')
    if (rm && host.contains(rm)) {
      void addRm(rm, opts.navigate)
      return
    }
    const done = t.closest<HTMLButtonElement>('.ck-complete')
    if (done && host.contains(done)) {
      void complete(done, opts.reload)
      return
    }
    const a = t.closest<HTMLAnchorElement>('a[data-spa-path]')
    if (a && host.contains(a) && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      opts.navigate(a.dataset.spaPath || '/')
    }
  }
  const onKey = (e: KeyboardEvent) => {
    const header = (e.target as HTMLElement).closest<HTMLElement>('.propHeader')
    if (header && host.contains(header) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      toggleProperty(header)
    }
  }
  host.addEventListener('click', onClick)
  host.addEventListener('keydown', onKey)
  return () => {
    host.removeEventListener('click', onClick)
    host.removeEventListener('keydown', onKey)
    closeWait()
    host.innerHTML = ''
  }
}
