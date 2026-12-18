import { useCallback, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../lib/classic'
import { App as ClassicOmniSearch } from '../ported/omni-search/report/src/App'
import '../ported/omni-search/report/src/styles.css'
import type { SearchResultItem } from '../ported/omni-search/shared/contract'

/*
 * Omni Search: the classic header search (faciliq-omni-search), ported whole: the "Search… /" button,
 * the "/" shortcut, and the search window (Browse chips, Recent, results by group). It calls the same
 * endpoint classic does. A result opens the SPA route for the record when there is one; anything
 * else opens the classic page in a new tab (on this host, see lib/classicSiteLinks).
 */

type ProjectSource = 'capex' | 'rm'
type ResultItem = SearchResultItem

const ENDPOINT = '/b/faciliqOmniSearch'

function idsFromUrl(url: string): { id: string; id2: string } {
  try {
    const p = new URL(url, 'https://spa.local').searchParams
    return { id: (p.get('_id') || '').trim(), id2: (p.get('_id2') || '').trim() }
  } catch {
    return { id: '', id2: '' }
  }
}

function spaPathFor(item: ResultItem, source: ProjectSource | undefined, contractor: boolean): string {
  const enc = encodeURIComponent
  if (item.type === 'property') return contractor || !item.id ? '' : `/properties/${enc(item.id)}`
  if (item.type === 'contractor') {
    if (!item.id) return ''
    return contractor ? `/contractor/${enc(item.id)}/info` : `/contractors/${enc(item.id)}`
  }
  if (contractor || !source) return ''
  const { id, id2 } = idsFromUrl(item.url)
  if (!id || !id2) return ''
  return `/properties/${enc(id)}/${source === 'rm' ? 'maintenanceReq' : 'projects'}/${enc(id2)}`
}


const OmniSearchApp = ClassicOmniSearch as unknown as ComponentType<{ endpoint: string; onOpen: (item: SearchResultItem) => void }>

export default function OmniSearch({ contractor }: { contractor: boolean }) {
  const navigate = useNavigate()
  const onOpen = useCallback((item: SearchResultItem) => {
    const path = spaPathFor(item, item.projectSource, contractor)
    if (path) { navigate(path); return }
    const u = String(item.url || '').trim()
    if (u.startsWith('/') && !u.startsWith('//')) window.open(CLASSIC_ORIGIN + u, '_blank', 'noopener')
  }, [contractor, navigate])
  return (
    <div id="fios-root" className="omni">
      <OmniSearchApp endpoint={ENDPOINT} onOpen={onOpen} />
    </div>
  )
}
