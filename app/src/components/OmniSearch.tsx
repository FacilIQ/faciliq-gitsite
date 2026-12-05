import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BASENAME } from '../lib/base'
import { CLASSIC_ORIGIN } from '../lib/classic'
import Icon from './Icon'

/*
 * Omni Search: the classic header search (faciliq-omni-search), calling the same endpoint the
 * classic top nav calls (POST /b/faciliqOmniSearch, one request per group, projects as two
 * requests: CapEx and R&M). The endpoint decides scope and who may search. Results open the SPA
 * route for the record when there is one; anything else opens the classic page in a new tab.
 */

type EntityType = 'property' | 'project' | 'contractor'
type ProjectSource = 'capex' | 'rm'

interface ResultItem {
  id: string
  type: EntityType
  title: string
  subtitle: string
  badge?: string
  imageUrl?: string
  url: string
}

interface ResultGroup {
  type: EntityType
  label: string
  total: number
  hasMore: boolean
  results: ResultItem[]
}

/** A result with where it opens: an SPA path, or a classic URL (new tab). */
interface Hit {
  key: string
  item: ResultItem
  spaPath: string
  classicHref: string
}

const ENDPOINT = '/b/faciliqOmniSearch'
const MIN_QUERY = 2
const DEBOUNCE_MS = 350
const GROUP_LIMIT = 8
const ORDER: EntityType[] = ['property', 'project', 'contractor']
const LABELS: Record<EntityType, string> = { property: 'Properties', project: 'Projects', contractor: 'Contractors' }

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

function classicHrefFor(url: string): string {
  const u = String(url || '').trim()
  if (!u.startsWith('/') || u.startsWith('//')) return ''
  return CLASSIC_ORIGIN + u
}

async function searchGroup(q: string, type: EntityType, source: ProjectSource | undefined, signal: AbortSignal): Promise<ResultGroup | null> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ action: 'search', q, types: [type], ...(source ? { projectSource: source } : {}) }),
    signal,
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body || body.status !== 'success') {
    throw new Error(body && typeof body.message === 'string' ? body.message : `Search failed (HTTP ${res.status}).`)
  }
  const groups: ResultGroup[] = Array.isArray(body.data?.groups) ? body.data.groups : []
  return groups.find(g => g && g.type === type) || null
}

interface GroupView {
  type: EntityType
  label: string
  total: number
  hasMore: boolean
  hits: Hit[]
}

function toHits(group: ResultGroup, source: ProjectSource | undefined, contractor: boolean): Hit[] {
  return (group.results || []).map(item => ({
    key: `${item.type}|${item.id}`,
    item,
    spaPath: spaPathFor(item, source, contractor),
    classicHref: classicHrefFor(item.url),
  }))
}

export default function OmniSearch({ contractor }: { contractor: boolean }) {
  const navigate = useNavigate()
  const listId = useId()
  const root = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [groups, setGroups] = useState<GroupView[]>([])
  const [active, setActive] = useState(-1)
  const trimmed = q.trim()

  useEffect(() => {
    setActive(-1)
    if (trimmed.length < MIN_QUERY) {
      setGroups([])
      setError('')
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      const arrived = new Map<EntityType, GroupView>()
      const projectParts = new Map<ProjectSource, { group: ResultGroup; hits: Hit[] }>()
      let pending = 4
      let firstError = ''
      const publish = () => setGroups(ORDER.map(t => arrived.get(t)).filter((g): g is GroupView => !!g))
      const done = () => {
        pending -= 1
        if (pending > 0 || controller.signal.aborted) return
        setLoading(false)
        if (firstError) setError(firstError)
      }
      const run = (type: EntityType, source?: ProjectSource) =>
        searchGroup(trimmed, type, source, controller.signal)
          .then(group => {
            if (controller.signal.aborted || !group) return
            if (type === 'project' && source) {
              projectParts.set(source, { group, hits: toHits(group, source, contractor) })
              if (projectParts.size < 2) return
              // As the classic client: CapEx first, then R&M, up to the group limit.
              const parts = (['capex', 'rm'] as ProjectSource[]).map(s => projectParts.get(s)!)
              const total = parts.reduce((n, p) => n + (p.group.total || 0), 0)
              arrived.set('project', {
                type: 'project',
                label: LABELS.project,
                total: Math.min(total, GROUP_LIMIT),
                hasMore: total > GROUP_LIMIT || parts.some(p => p.group.hasMore),
                hits: parts.flatMap(p => p.hits).slice(0, GROUP_LIMIT),
              })
            } else {
              arrived.set(type, { type, label: group.label || LABELS[type], total: group.total, hasMore: group.hasMore, hits: toHits(group, undefined, contractor) })
            }
            publish()
          })
          .catch((e: unknown) => {
            if (controller.signal.aborted) return
            firstError = firstError || (e instanceof Error ? e.message : 'Search failed.')
          })
          .finally(done)
      void run('property')
      void run('project', 'capex')
      void run('project', 'rm')
      void run('contractor')
    }, DEBOUNCE_MS)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [trimmed, contractor])

  // Close on an outside click.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const flat = useMemo(() => groups.flatMap(g => g.hits), [groups])

  const go = (hit: Hit) => {
    setOpen(false)
    if (hit.spaPath) {
      setQ('')
      navigate(hit.spaPath)
    } else if (hit.classicHref) {
      window.open(hit.classicHref, '_blank', 'noopener')
    }
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!flat.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive(i => (i + 1) % flat.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(i => (i <= 0 ? flat.length - 1 : i - 1))
    } else if (e.key === 'Enter' && active >= 0 && flat[active]) {
      e.preventDefault()
      go(flat[active])
    }
  }

  const showPanel = open && trimmed.length >= MIN_QUERY
  let index = -1

  return (
    <div className="omni" ref={root}>
      <form className="topbar__search" role="search" onSubmit={e => e.preventDefault()}>
        <label className="sr-only" htmlFor="global-search">Search FacilIQ</label>
        <Icon name="search" size={16} />
        <input
          id="global-search"
          type="search"
          autoComplete="off"
          placeholder="Search properties, projects, contractors…"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          value={q}
          onChange={e => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
        />
      </form>
      {showPanel && (
        <div className="omni__panel" id={listId} role="listbox" aria-label="Search results">
          {groups.map(g => (
            <div className="omni__group" key={g.type} role="group" aria-label={g.label}>
              <div className="omni__group-head">
                <span>{g.label}</span>
                <span className="omni__count">{g.hasMore ? `${g.total}+` : g.total}</span>
              </div>
              {g.hits.length === 0 && <div className="omni__none">No matches</div>}
              {g.hits.map(hit => {
                index += 1
                const i = index
                const href = hit.spaPath ? BASENAME + hit.spaPath : hit.classicHref
                return (
                  <a
                    key={hit.key}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={`omni__item${i === active ? ' is-active' : ''}`}
                    href={href || undefined}
                    target={hit.spaPath ? undefined : '_blank'}
                    rel={hit.spaPath ? undefined : 'noopener'}
                    onMouseEnter={() => setActive(i)}
                    onClick={e => {
                      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                      e.preventDefault()
                      go(hit)
                    }}
                  >
                    {hit.item.imageUrl
                      ? <img className="omni__thumb" src={hit.item.imageUrl} alt="" loading="lazy" />
                      : <span className="omni__thumb omni__thumb--icon" aria-hidden="true"><Icon name={hit.item.type === 'property' ? 'building' : hit.item.type === 'project' ? 'hammer' : 'users'} size={16} /></span>}
                    <span className="omni__text">
                      <span className="omni__title">{hit.item.title}</span>
                      {hit.item.subtitle && <span className="omni__sub">{hit.item.subtitle}</span>}
                    </span>
                    {hit.item.badge && <span className="omni__badge">{hit.item.badge}</span>}
                    {!hit.spaPath && hit.classicHref && <Icon name="external" size={14} className="omni__ext" />}
                  </a>
                )
              })}
            </div>
          ))}
          {loading && <div className="omni__status">Searching…</div>}
          {!loading && error && <div className="omni__status omni__status--error">{error}</div>}
          {!loading && !error && groups.length > 0 && flat.length === 0 && <div className="omni__status">No results for “{trimmed}”.</div>}
        </div>
      )}
    </div>
  )
}
