// Mounts the classic project contracting widget (RFPs, bids, Contracts and Assignments, staged
// pre-assignments, outside contracts) in the SPA. The Maestro runs the widget's own server code on
// the entry (action=projectContracting) and returns its HTML; this injects it and runs the classic
// page script, vendored in ./vendor. Every write still posts to the classic /b/agreements endpoint
// with the classic body (and file uploads to the Maestro's staffRfpUpload), so the rules stay in
// classic code.
//
// Port changes, all here or in the vendoring script:
// - The server HTML's <script> tags and inline handlers are dropped; section collapse is wired here.
// - SweetAlert2 is bundled (8.18.4, the version the classic page loads) and exposed as the global
//   the classic code calls; each dialog gets the `pc-swal` container class so the scoped CSS reaches it.
// - popupWait / closeWait (classic page helpers) are a small overlay here.
// - reloadRecordPage refetches the widget and the entry instead of reloading the page.
// - Classic record links open on the classic site in a new tab.
// - Document-level click listeners the classic code adds are removed when the widget unmounts.
import Swal from 'sweetalert2'
// The package's module entry has no styles (the classic page loads the .all build, which injects them).
import 'sweetalert2/dist/sweetalert2.min.css'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { setSafeHtml } from '../../lib/safeHtml'
import { initContracting as initCapex } from './vendor/capex'
import { initContracting as initRm } from './vendor/rm'

type SwalParams = Record<string, unknown>

function withContainerClass(args: unknown[]): SwalParams {
  let p: SwalParams
  if (args.length === 1 && args[0] && typeof args[0] === 'object') p = { ...(args[0] as SwalParams) }
  else p = { title: args[0], html: args[1], type: args[2] }
  const cc = p.customClass && typeof p.customClass === 'object' ? { ...(p.customClass as Record<string, string>) } : {}
  cc.container = [cc.container, 'pc-swal'].filter(Boolean).join(' ')
  p.customClass = cc
  return p
}

/** The Swal global the classic code expects: SweetAlert2 with our container class on every dialog. */
export function contractingSwal(): unknown {
  const s = Object.create(Swal)
  s.fire = (...args: unknown[]) => Swal.fire(withContainerClass(args) as never)
  return s
}

let waitEl: HTMLDivElement | null = null

export function popupWait(message?: string): void {
  if (!waitEl) {
    waitEl = document.createElement('div')
    waitEl.className = 'pc-wait'
    waitEl.setAttribute('role', 'status')
    waitEl.innerHTML = '<div class="pc-wait__box"><span class="pc-wait__spin" aria-hidden="true"></span><span class="pc-wait__text"></span></div>'
    document.body.appendChild(waitEl)
  }
  const text = waitEl.querySelector('.pc-wait__text')
  if (text) text.textContent = message || 'Please wait…'
}

export function closeWait(): void {
  waitEl?.remove()
  waitEl = null
}

/**
 * After setSafeHtml: drops anything active a caller added since, and points classic links at the
 * classic site (new tab).
 */
export function sanitize(root: HTMLElement): void {
  root.querySelectorAll('script').forEach(s => s.remove())
  root.querySelectorAll('*').forEach(el => {
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name)) el.removeAttribute(a.name)
    }
  })
  root.querySelectorAll<HTMLAnchorElement>('a[href^="/shared/"]').forEach(a => {
    a.href = CLASSIC_ORIGIN + a.getAttribute('href')
    a.target = '_blank'
    a.rel = 'noopener'
  })
}

/** Section collapse (the classic page's groups.clickHeader): the title toggles its .groupedRow. */
export function wireCollapse(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.sectionTitle').forEach(title => {
    const id = title.querySelector('img[id]')?.id
    if (!id) return
    title.setAttribute('role', 'button')
    title.setAttribute('tabindex', '0')
    title.setAttribute('aria-expanded', 'true')
    const toggle = () => {
      const closed = !title.classList.contains('is-closed')
      title.classList.toggle('is-closed', closed)
      title.setAttribute('aria-expanded', String(!closed))
      root.querySelectorAll(`.groupedRow.${CSS.escape(id)}`).forEach(r => r.classList.toggle('is-closed', closed))
    }
    title.addEventListener('click', toggle)
    title.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        toggle()
      }
    })
  })
}

export interface MountOptions {
  form: 'projects' | 'maintenanceReq'
  /** Fetch the widget (and the entry) again after a write. */
  reload: () => void
}

/** Injects `html` into `host` and runs the classic page script. Returns a dispose function. */
export function mountContracting(host: HTMLElement, html: string, opts: MountOptions): () => void {
  const w = window as unknown as Record<string, unknown>
  w.Swal = contractingSwal()
  w.popupWait = popupWait
  w.closeWait = closeWait
  setSafeHtml(host, html)
  sanitize(host)
  wireCollapse(host)

  // Record the document listeners the classic init adds, so a remount does not double them.
  const added: Array<[string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined]> = []
  const orig = document.addEventListener
  document.addEventListener = function (this: Document, type: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) {
    added.push([type, fn, o])
    return orig.call(this, type, fn, o)
  } as typeof document.addEventListener
  try {
    const init = opts.form === 'projects' ? initCapex : initRm
    init({ reload: opts.reload, root: host })
  } finally {
    document.addEventListener = orig
  }
  return () => {
    for (const [type, fn, o] of added) document.removeEventListener(type, fn, o)
    closeWait()
    if (Swal.isVisible()) Swal.close()
    host.innerHTML = ''
  }
}
