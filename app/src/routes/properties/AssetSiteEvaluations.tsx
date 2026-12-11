import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { BASENAME } from '../../lib/base'
import { cleanFragment } from '../../lib/safeHtml'

/*
 * An asset's Site Evaluations (classic asset-site-evaluations report): the report's own cards,
 * read-only. Its record links open in the SPA: the evaluation (Site Evaluation) and the linked
 * CapEx project or R&M item pills.
 */

function idsOf(href: string): { id: string; id2: string } {
  try {
    const p = new URL(href, 'https://spa.local').searchParams
    return { id: (p.get('_id') || '').trim(), id2: (p.get('_id2') || '').trim() }
  } catch {
    return { id: '', id2: '' }
  }
}

function spaPath(a: HTMLAnchorElement): string {
  const href = a.getAttribute('href') || ''
  if (!/editdatarecord\.jsp|recordsummary\.jsp/.test(href)) return ''
  const { id, id2 } = idsOf(href)
  if (!id || !id2) return ''
  const e = encodeURIComponent
  const form = a.classList.contains('asePill')
    ? (/^\s*R&M:/.test(a.textContent || '') ? 'maintenanceReq' : 'projects')
    : a.closest('.aseSource') ? 'siteAuditForm' : ''
  return form ? `/properties/${e(id)}/${form}/${e(id2)}` : ''
}

export default function AssetSiteEvaluations({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.replaceChildren(cleanFragment(html))
    el.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(a => {
      const path = spaPath(a)
      if (path) {
        a.setAttribute('href', BASENAME + path)
        a.addEventListener('click', ev => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return
          ev.preventDefault()
          navigate(path)
        })
      } else {
        a.setAttribute('target', '_blank')
        a.setAttribute('rel', 'noopener noreferrer')
      }
    })
  }, [html, navigate])
  return <div ref={ref} className="aseRoot" />
}
