import { BASENAME } from '../../lib/base'
import { CLASSIC_ORIGIN } from '../../lib/classic'

/*
 * Links inside the classic report markup (Reports > Other). Record links carry `_id` (the record)
 * and `_id2` (an entry) in their query; inside the SPA they open the record's route. Anything else
 * on the classic site opens there in a new tab; `javascript:` links lose their href (the SPA draws
 * its own controls).
 */

export type LinkKind = 'contractor' | 'project' | 'siteAudit' | 'none'

function ids(href: string): { id: string; id2: string } {
  try {
    const p = new URL(href, 'https://spa.local').searchParams
    return { id: (p.get('_id') || '').trim(), id2: (p.get('_id2') || '').trim() }
  } catch {
    return { id: '', id2: '' }
  }
}

/** The SPA path for a record link, or '' when it has none. */
export function spaPathFor(href: string, kind: LinkKind): string {
  if (!/editdatarecord\.jsp|recordsummary\.jsp/.test(href)) return ''
  const { id, id2 } = ids(href)
  const e = encodeURIComponent
  if (kind === 'contractor') return id ? `/contractors/${e(id)}` : ''
  if (kind === 'project') return id && id2 ? `/properties/${e(id)}/projects/${e(id2)}` : ''
  if (kind === 'siteAudit') return id && id2 ? `/properties/${e(id)}/siteAuditForm/${e(id2)}` : ''
  return ''
}

/** Same-site path of a link on the classic or GitSite host ('' when it is another site). */
function sitePath(href: string): string {
  if (href.startsWith('/') && !href.startsWith('//')) return href
  try {
    const u = new URL(href)
    if (/\.bluestep\.net$/i.test(u.hostname) || u.origin === window.location.origin) return u.pathname + u.search
  } catch {
    /* not absolute */
  }
  return ''
}

/**
 * Rewrites every link under `root`: record links → SPA (data-spa-path, href with the basename),
 * other classic pages → the classic site in a new tab, `javascript:` → no href.
 */
export function mapLinks(root: HTMLElement, kind: LinkKind): void {
  root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
    const href = a.getAttribute('href') || ''
    if (/^\s*javascript:/i.test(href)) {
      a.removeAttribute('href')
      return
    }
    const path = sitePath(href)
    if (!path) return
    const spa = spaPathFor(path, kind)
    if (spa) {
      a.setAttribute('href', BASENAME + spa)
      a.dataset.spaPath = spa
      a.removeAttribute('target')
      return
    }
    if (path.startsWith('/shared/')) {
      a.setAttribute('href', CLASSIC_ORIGIN + path)
      a.target = '_blank'
      a.rel = 'noopener'
    }
  })
}

/** Strips scripts, inline handlers and style blocks' scripts; keeps markup and styles. */
export function sanitize(root: HTMLElement): void {
  root.querySelectorAll('script, iframe, object, embed').forEach(s => s.remove())
  root.querySelectorAll('*').forEach(el => {
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name)) el.removeAttribute(a.name)
    }
  })
}

/** Plain left clicks on SPA links go through the router. */
export function routeClicks(root: HTMLElement, navigate: (path: string) => void): () => void {
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as HTMLElement | null)?.closest?.('a[data-spa-path]') as HTMLAnchorElement | null
    if (!a || !root.contains(a)) return
    e.preventDefault()
    navigate(a.dataset.spaPath || '/')
  }
  root.addEventListener('click', onClick)
  return () => root.removeEventListener('click', onClick)
}
