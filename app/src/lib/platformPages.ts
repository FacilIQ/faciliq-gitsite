/**
 * Platform pages the classic record page links to (change history, print, PDF, record categories…).
 * They open on this site's own host, so the sign-in carries over. A non-super may open them only
 * with the classic site named in the address (`_a`). The Maestro's session answer names it. The links
 * in `/nav` carry one too, but it is whichever site the session opened last, so it is replaced.
 */

export interface NavItem {
  label: string
  id: string
  url: string
  /** A folder's items; null when they are read on their own (recordNav with `parent`). */
  children?: NavItem[] | null
}

interface RawItem { n?: unknown; id?: unknown; u?: unknown; c?: unknown }
interface RawNav { nav?: RawItem[] | null }

const navs = new Map<string, Promise<NavItem[]>>()
let site = ''

/** The classic site's id ("" until the session names it). */
export function classicSiteId(): string {
  return site
}

/** Use the Maestro's answer (SessionProvider, before any screen renders). */
export function setClassicSite(id: unknown): void {
  if (typeof id === 'string' && /^\d+___\d+$/.test(id)) site = id
}

/** A platform page on this host only: one leading slash, no scheme or protocol-relative host. */
function localUrl(u: unknown): string {
  const s = typeof u === 'string' ? u : ''
  return /^\/(?![/\\])[^\s\\]*$/.test(s) ? s : ''
}

function withSite(url: string): string {
  return site ? url.replace(/([?&]_a=)[0-9_]+/, `$1${site}`) : url
}

function toItems(list: RawItem[]): NavItem[] {
  return list.map(n => ({
    label: String(n.n ?? ''), id: String(n.id ?? ''), url: withSite(localUrl(n.u)),
    ...(n.c ? { children: Array.isArray(n.c) && n.c.length ? toItems(n.c as RawItem[]) : null } : {}),
  })).filter(n => n.label)
}

/** The record's classic navigation (one level; `parent` for a folder's items). Kept per page load. */
export function recordNav(recordId: string, parent = ''): Promise<NavItem[]> {
  const key = `${recordId}|${parent}`
  const kept = navs.get(key)
  if (kept) return kept
  const q = new URLSearchParams({ _id: recordId, ...(parent ? { _p: parent } : {}) })
  const p = fetch(`/nav?${q}`, { credentials: 'same-origin' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error('The navigation did not load.'))) as Promise<RawNav>)
    .then(d => toItems(Array.isArray(d.nav) ? d.nav : []))
  navs.set(key, p)
  p.catch(() => navs.delete(key))
  return p
}

/** A platform page's address with the classic site in it. */
export function platformUrl(path: string, params: Record<string, string>): string {
  return `${path}?${new URLSearchParams({ ...(site ? { _a: site } : {}), ...params })}`
}

export const historyUrl = (entryId: string) => platformUrl('/shared/changehistories.jsp', { _id: entryId })
export const printUrl = (recordId: string, entryId: string) =>
  platformUrl('/shared/relate/printgenericlayout.jsp', { _layout: 'MANAGE', _event: 'view', _id: recordId, _id2: entryId })

export interface PdfOptions {
  paper: 'Letter' | 'Legal' | 'A4'
  orientation: 'Portrait' | 'Landscape'
  scale: number
  date: boolean
  time: boolean
  name: 'fullName' | 'initials' | 'noName'
}

/** The classic PDF request (printer.js manageHtmlProducer): the print page run through the platform's converter. */
export function pdfUrl(recordId: string, entryId: string, title: string, o: PdfOptions): string {
  const now = new Date()
  const stamp = [o.date ? now.toLocaleDateString() : '', o.time ? now.toLocaleTimeString() : ''].filter(Boolean).join(' ')
  const generator = {
    globalSettings: {
      'print-media-type': true,
      'footer-font-size': 10,
      'page-size': o.paper,
      orientation: o.orientation,
      zoom: o.scale / 100,
      replace: [{ key: 'clientdate', value: stamp }],
      'footer-right': '[section] [subsection] [clientdate] [page] of [toPage]',
    },
    pages: [{ type: 'page', page: `${printUrl(recordId, entryId)}&__pdf&_nameFormat=${o.name}` }],
  }
  const file = (title.replace(/[^\w .-]+/g, ' ').trim() || 'Print') + '.pdf'
  return `/pdfreactor/convert.pdf?forwardCookies&fileName=${encodeURIComponent(file)}&generator=${encodeURIComponent(JSON.stringify(generator))}`
}
