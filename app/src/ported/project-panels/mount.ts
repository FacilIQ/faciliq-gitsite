// Mounts the classic project panels in the SPA entry editor: Change Orders, Invoices, and the
// Complete / Cancel buttons. The Maestro runs each widget's own server code on the entry
// (action=projectPanels) and returns its HTML; this injects it and runs the classic page scripts,
// vendored in ./vendor. Every write still posts to the classic endpoint with the classic body
// (/b/agreements, /b/changeOrders, /b/invoice), and change order documents upload through the
// Maestro's staffCoUpload, so the rules stay in classic code.
//
// Port changes, all here or in the vendoring script:
// - Server <script>, <link> and inline handlers are dropped; section collapse is wired here.
// - Delete links (classic javascript: calls) are removed, except an invoice's trash: it asks "Delete
//   this invoice?", the Maestro deletes it (invoiceDelete) and the SPA saves the project.
// - + Invoice and the invoice pencils open the invoice in the SPA in a new tab (close=1); when that
//   tab closes, the SPA saves the project (Force Edit, as classic's Save and Refresh) and reads it again.
// - Unsaved edits are the SPA editor's: the classic "discard?" gates ask the editor.
// - Change order documents use a plain file input (no Dropzone).
// - Document-level listeners the classic code adds are removed when the panels unmount.
import Swal from 'sweetalert2'
import 'sweetalert2/dist/sweetalert2.min.css'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { BASENAME } from '../../lib/base'
import { maestroPost } from '../../lib/useMaestro'
import { setSafeHtml } from '../../lib/safeHtml'
import { closeWait, contractingSwal, popupWait, sanitize, wireCollapse } from '../project-contracting/mount'
import { initCompleteCancel } from './vendor/completeCancel'
import { initInvoices } from './vendor/invoices'
import { initChangeOrders } from './vendor/changeOrders'

export interface PanelHosts {
  changeOrders: HTMLElement
  invoices: HTMLElement
  completeCancel: HTMLElement
}

export interface PanelHtml {
  changeOrders: string
  invoices: string
  completeCancel: string
}

export interface PanelOptions {
  /** Read the entry and the panels again after a write. */
  reload: () => void
  /** Whether the entry editor has unsaved edits. */
  isDirty: () => boolean
  /** After the classic invoice form closes: save the project (its post-save recomputes Final cost), then reload. */
  resave?: () => void
  /** Open another entry of this form in the SPA (the change order's "return to the master project" link). */
  openEntry?: (propertyId: string, entryId: string) => void
  /** The property and the project / R&M item the panels are on (invoice delete). */
  recordId?: string
  entryId?: string
}

const classicUrl = (u: string): string => (u.startsWith('/') ? CLASSIC_ORIGIN + u : u)

/**
 * + Invoice: /b/invoice commits a blank invoice and opens its classic edit page. The Maestro's
 * invoiceCreate does the same and answers with the new invoice, which opens in the SPA (close=1: the
 * tab closes after a save, as classic's refreshandclose does, so the panel's close watcher re-saves
 * the project). The tab opens at once (a popup must open inside the click). Any other child URL opens
 * on the classic site.
 */
export function openChild(href: string): Window | null {
  let u: URL
  try {
    u = new URL(href, CLASSIC_ORIGIN || location.origin)
  } catch {
    return window.open(classicUrl(href), '_blank')
  }
  const q = u.searchParams
  // An invoice's pencil (the classic edit page): the invoice page in the SPA, closed after a save.
  if (u.pathname === '/shared/relate/editdatarecord.jsp' && q.get('_id') && q.get('_id2')) {
    return window.open(`${location.origin}${BASENAME}/properties/${encodeURIComponent(q.get('_id') || '')}/propertyInvoices/${encodeURIComponent(q.get('_id2') || '')}?close=1`, '_blank')
  }
  if (u.pathname !== '/b/invoice' || q.get('action') || !q.get('formEntryId')) return window.open(classicUrl(href), '_blank')
  const w = window.open('about:blank', '_blank')
  if (!w) return null
  const say = (text: string) => {
    try {
      w.document.title = 'Invoice'
      w.document.body.style.cssText = 'font-family:sans-serif;padding:24px;'
      w.document.body.textContent = text
    } catch {
      /* the tab is gone */
    }
  }
  say('Adding the invoice…')
  maestroPost<{ recordId: string; invoiceId: string }>('invoiceCreate', {
    projectEntryId: q.get('formEntryId'),
    ...(q.get('rfpEntryId') ? { rfpEntryId: q.get('rfpEntryId') } : {}),
    ...(q.get('noContract') === 'true' ? { noContract: true } : {}),
    ...(q.get('historical') === 'true' ? { historical: true } : {}),
  })
    .then(r => {
      w.location.href = `${location.origin}${BASENAME}/properties/${encodeURIComponent(r.recordId)}/propertyInvoices/${encodeURIComponent(r.invoiceId)}?close=1`
    })
    .catch(e => say((e instanceof Error ? e.message : String(e)) + ' Close this tab and use + Invoice again.'))
  return w
}

/** "Unsaved changes" before a classic tab opens: the SPA reads the entry again when it closes. */
function discardGate(): Promise<{ value?: boolean }> {
  return (window as unknown as { Swal: { fire: (p: object) => Promise<{ value?: boolean }> } }).Swal.fire({
    title: 'Unsaved changes',
    text: 'This entry has changes that have not been saved. They will be lost when the invoice form closes. Continue?',
    showCancelButton: true,
    confirmButtonText: 'Continue anyway',
    cancelButtonText: 'Cancel',
  })
}

function prepare(host: HTMLElement, html: string): void {
  setSafeHtml(host, html)
  // Delete stays on the classic page (its javascript: calls need the classic page; setSafeHtml
  // keeps such a call only as data-js-href).
  // "Attach contract" (javascript:void(0)) is handled by the invoices panel's click listener: keep it.
  host.querySelectorAll<HTMLAnchorElement>('a.giAttachContract[data-js-href]').forEach(a => {
    a.removeAttribute('data-js-href')
    a.setAttribute('href', '#')
    a.setAttribute('role', 'button')
  })
  // An invoice's trash (classic delAndPersist(..., '<invoice id>')): kept as a button the panel wires.
  host.querySelectorAll<HTMLAnchorElement>('.documentsTable td.Delete a[data-js-href]').forEach(a => {
    const id = /'([0-9A-Za-z_]+)'\)\s*;?\s*$/.exec(a.getAttribute('data-js-href') || '')?.[1] || ''
    if (!id || !a.closest('table')?.querySelector('th.Invoice.amount')) return
    a.removeAttribute('data-js-href')
    a.removeAttribute('href')
    a.setAttribute('role', 'button')
    a.setAttribute('tabindex', '0')
    a.setAttribute('aria-label', 'Delete')
    a.dataset.invoiceDelete = id
  })
  host.querySelectorAll('a[data-js-href]').forEach(a => a.remove())
  sanitize(host)
  // + Invoice: openChild (above) makes the invoice through the Maestro and opens it in the SPA.
  host.querySelectorAll<HTMLAnchorElement>('a.addInvoiceButton[href^="/b/"]').forEach(a => {
    a.href = CLASSIC_ORIGIN + a.getAttribute('href')
  })
  wireCollapse(host)
}

/** Injects the panels' HTML and runs the classic page scripts. Returns a dispose function. */
export function mountPanels(hosts: PanelHosts, html: PanelHtml, opts: PanelOptions): () => void {
  const w = window as unknown as Record<string, unknown>
  w.Swal = contractingSwal()
  w.popupWait = popupWait
  w.closeWait = closeWait
  prepare(hosts.completeCancel, html.completeCancel)
  prepare(hosts.invoices, html.invoices)
  prepare(hosts.changeOrders, html.changeOrders)
  // "Click here to return to the master project" (global-invoices on a change order) is the master's
  // classic viewUrl: open the master in the SPA instead.
  const openMaster = (e: Event) => {
    const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null
    if (!a || !opts.openEntry || !/return to the master project/i.test(a.textContent || '')) return
    try {
      const q = new URL(a.getAttribute('href') || '', CLASSIC_ORIGIN).searchParams
      const pid = q.get('_id') || ''
      const eid = q.get('_id2') || ''
      if (!pid || !eid) return
      e.preventDefault()
      opts.openEntry(pid, eid)
    } catch {
      /* leave the link as it is */
    }
  }
  hosts.invoices.addEventListener('click', openMaster)
  hosts.changeOrders.addEventListener('click', openMaster)
  // Classic's trash on an invoice row: confirm, delete through the Maestro, then save the project.
  const deleteInvoice = (e: Event) => {
    if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return
    const a = (e.target as HTMLElement).closest?.('[data-invoice-delete]') as HTMLElement | null
    if (!a || !hosts.invoices.contains(a)) return
    e.preventDefault()
    const invoiceId = a.dataset.invoiceDelete || ''
    if (!invoiceId || !opts.recordId || !opts.entryId) return
    void (contractingSwal() as { fire: (p: object) => Promise<{ value?: unknown }> })
      .fire({ title: 'Delete this invoice?', text: 'This cannot be undone.', type: 'warning', showCancelButton: true, confirmButtonText: 'Delete', cancelButtonText: 'Cancel' })
      .then(async (r: { value?: unknown }) => {
        if (!r.value) return
        popupWait('Deleting…')
        try {
          await maestroPost('invoiceDelete', { recordId: opts.recordId, projectEntryId: opts.entryId, invoiceId })
          closeWait()
          if (opts.resave) opts.resave()
          else opts.reload()
        } catch (err) {
          closeWait()
          void (contractingSwal() as { fire: (p: object) => Promise<{ value?: unknown }> }).fire({ title: 'Not deleted', text: err instanceof Error ? err.message : String(err), type: 'error' })
        }
      })
  }
  hosts.invoices.addEventListener('click', deleteInvoice)
  hosts.invoices.addEventListener('keydown', deleteInvoice)

  const spa = { reload: opts.reload, resave: opts.resave ?? null, isDirty: opts.isDirty, discardGate, classicUrl, openChild }
  const added: Array<[string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined]> = []
  const orig = document.addEventListener
  document.addEventListener = function (this: Document, type: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) {
    added.push([type, fn, o])
    return orig.call(this, type, fn, o)
  } as typeof document.addEventListener
  try {
    // Complete / Cancel first, so the change order completion gate finds its button.
    for (const [name, init] of [['complete/cancel', initCompleteCancel], ['invoices', initInvoices], ['change orders', initChangeOrders]] as const) {
      try {
        init(spa)
      } catch (e) {
        console.warn(`${name} panel init failed`, e)
      }
    }
  } finally {
    document.addEventListener = orig
  }
  return () => {
    for (const [type, fn, o] of added) document.removeEventListener(type, fn, o)
    document.querySelectorAll('.co-status-overlay').forEach(el => el.remove())
    closeWait()
    if (Swal.isVisible()) Swal.close()
    hosts.invoices.removeEventListener('click', openMaster)
    hosts.invoices.removeEventListener('click', deleteInvoice)
    hosts.invoices.removeEventListener('keydown', deleteInvoice)
    hosts.changeOrders.removeEventListener('click', openMaster)
    hosts.changeOrders.innerHTML = ''
    hosts.invoices.innerHTML = ''
    hosts.completeCancel.innerHTML = ''
  }
}
