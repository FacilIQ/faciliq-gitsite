import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { maestroGet } from '../../api'
import useMaestro from '../../lib/useMaestro'
import { ErrorState, Spinner } from '../../ui'
import './SiteVisitPanel.css'

/*
 * The Site Visit merge report (merge-reports/vanilla/site-visit-merge) on a site visit page. Before
 * Complete is signed: "Add Projects", the property's asset tree from classic /b/propertyAssets
 * getSummaryJson (groups, locations, sections), each asset with its CapEx projects and an Add
 * Project that runs classic addProject (a new project tied to this visit; an asset not yet on the
 * property is added first), then opens the new project here. Expand All / Collapse All, the asset
 * search, and which heads are open (sessionStorage "downCaretsSiteVisit") work as classic's.
 * Once signed: the "Projects for this Site Visit" table. Rows and the add rule come from the
 * Maestro `siteVisitPanel`.
 */

interface SvAsset { asset: string; assetName: string; assetId: string | null; defaultAssetId: string }
interface SvSection { section: string; assets: SvAsset[] }
interface SvGroup { group: string; buildingId: string; sections?: SvSection[]; locations?: Array<{ location: string | null; sections: SvSection[] }> }
interface SvPanel {
  complete: boolean
  canAdd: boolean
  byAsset: Record<string, Array<{ id: string; label: string }>>
  rows: Array<{ id: string; workDate: string; location: string; description: string; costEstimate: string }>
}

const STORE = 'downCaretsSiteVisit'

function readOpen(): Set<string> {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(STORE) || '[]')
    return new Set(Array.isArray(v) ? v.map(String) : [])
  } catch {
    return new Set()
  }
}

/** The new project's entry id from the classic page addProject redirects to. */
function entryIdFrom(url: string): string {
  try {
    return new URL(url, window.location.origin).searchParams.get('_id2') || ''
  } catch {
    return ''
  }
}

function Icon({ name }: { name: 'magnify' | 'squarePlus' | 'expand' | 'collapse' }) {
  const d = {
    magnify: 'M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.42 1.4-5.39-5.38A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
    squarePlus: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 2v14h14V5H5zm6 2h2v4h4v2h-4v4h-2v-4H7v-2h4V7z',
    expand: 'M12 18.17 8.83 15l-1.41 1.41L12 21l4.59-4.59L15.17 15 12 18.17zM12 5.83 15.17 9l1.41-1.41L12 3 7.41 7.59 8.83 9 12 5.83z',
    collapse: 'M7.41 18.59 8.83 20 12 16.83 15.17 20l1.41-1.41L12 14l-4.59 4.59zm9.18-13.18L15.17 4 12 7.17 8.83 4 7.41 5.41 12 10l4.59-4.59z',
  }[name]
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d={d} /></svg>
}

export default function SiteVisitPanel({ recordId, entryId }: { recordId: string; entryId: string }) {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<SvPanel>('siteVisitPanel', { recordId, entryId })
  const [tree, setTree] = useState<SvGroup[] | null>(null)
  const [treeError, setTreeError] = useState('')
  const [open, setOpen] = useState<Set<string>>(readOpen)
  const [search, setSearch] = useState('')
  const [flash, setFlash] = useState('')
  const [busy, setBusy] = useState('')
  const [addError, setAddError] = useState('')
  const assetRefs = useRef(new Map<string, HTMLDivElement>())

  const showTree = !!data && !data.complete
  useEffect(() => {
    if (!showTree) return
    let live = true
    fetch(`/b/propertyAssets?action=getSummaryJson&propertyId=${encodeURIComponent(recordId)}`, { credentials: 'include', cache: 'no-store' })
      .then(r => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(t => { if (live) setTree((JSON.parse(t).groups || []) as SvGroup[]) })
      .catch(() => { if (live) setTreeError('The asset list did not load.') })
    return () => { live = false }
  }, [showTree, recordId])

  const remember = (next: Set<string>) => {
    setOpen(next)
    try { window.sessionStorage.setItem(STORE, JSON.stringify([...next])) } catch { /* storage off */ }
  }
  const toggle = (id: string) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    remember(next)
  }

  // Every head id (groups and "group section"), for Expand All.
  const heads = useMemo(() => {
    const ids: string[] = []
    for (const g of tree ?? []) {
      ids.push(g.group)
      const secs = g.locations ? g.locations.flatMap(l => l.sections) : g.sections ?? []
      for (const s of secs) ids.push(`${g.group} ${s.section}`)
    }
    return ids
  }, [tree])

  // Search: assets whose name holds the text, as "<asset> - <group section>".
  const hits = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q || !tree) return []
    const out: Array<{ key: string; text: string; group: string; section: string }> = []
    tree.forEach(g => {
      const secs = g.locations ? g.locations.flatMap(l => l.sections) : g.sections ?? []
      secs.forEach(s => s.assets.forEach((a, i) => {
        if (a.asset.toLowerCase().includes(q)) out.push({ key: `${g.group}|${s.section}|${i}`, text: `${a.asset} - ${g.group} ${s.section}`, group: g.group, section: s.section })
      }))
    })
    return out
  }, [search, tree])

  const goTo = (h: { key: string; group: string; section: string }) => {
    setSearch('')
    const next = new Set(open)
    next.add(h.group)
    next.add(`${h.group} ${h.section}`)
    remember(next)
    setFlash(h.key)
    window.setTimeout(() => {
      const el = assetRefs.current.get(h.key)
      if (el) { el.scrollIntoView(); window.scrollBy(0, -150) }
    }, 0)
    window.setTimeout(() => setFlash(''), 3000)
  }

  const addProject = async (g: SvGroup, a: SvAsset, key: string) => {
    if (busy) return
    setBusy(key)
    setAddError('')
    const p: Record<string, string> = { action: 'addProject', propertyId: recordId, siteVisitsId: entryId, destId: entryId }
    if (a.assetId) p.assetId = a.assetId
    else {
      p.defaultAssetId = a.defaultAssetId
      if (g.buildingId && g.buildingId !== 'none') p.buildingId = g.buildingId
    }
    // addProject answers with a redirect to the new project's classic page. Its id comes from that
    // page's URL when the redirect is followed; otherwise (a redirect to another host) from the
    // project the panel lists now that it did not list before.
    const before = new Set(Object.values(data?.byAsset ?? {}).flat().map(x => x.id))
    let id = ''
    try {
      const r = await fetch(`/b/propertyAssets?${new URLSearchParams(p)}`, { credentials: 'include', cache: 'no-store' })
      if (r.ok) id = entryIdFrom(r.url)
    } catch {
      /* the redirect could not be followed: look the project up below */
    }
    if (!id) {
      try {
        const now = await maestroGet<SvPanel>('siteVisitPanel', { recordId, entryId })
        const added = Object.values(now.byAsset).flat().map(x => x.id).filter(x => !before.has(x))
        if (added.length === 1) id = added[0]
      } catch {
        /* reported below */
      }
    }
    if (id) {
      navigate(`/properties/${encodeURIComponent(recordId)}/projects/${encodeURIComponent(id)}`)
      return
    }
    setAddError('The project was not created.')
    setBusy('')
    reload()
  }

  if (error) return <ErrorState title="Site visit did not load" message={error.message} onRetry={reload} />
  if (loading || !data) return <div className="dt__state"><Spinner /></div>

  if (data.complete) {
    // Classic prints the heading and table even when the visit names no projects.
    return (
      <div className="sv">
        <h4 className="sv__title">Projects for this Site Visit</h4>
        {data.rows.length > 0 && <table className="table table-striped sv__table">
          <thead><tr><th>Select</th><th>Work Date</th><th>Location</th><th>Description of Work</th><th>Cost Estimate</th></tr></thead>
          <tbody>
            {data.rows.map(r => (
              <tr key={r.id}>
                <td><Link to={`/properties/${encodeURIComponent(recordId)}/projects/${encodeURIComponent(r.id)}`}>Select</Link></td>
                <td>{r.workDate}</td>
                <td>{r.location}</td>
                <td>{r.description}</td>
                <td>{r.costEstimate}</td>
              </tr>
            ))}
          </tbody>
        </table>}
      </div>
    )
  }

  const sectionNodes = (g: SvGroup, secs: SvSection[]) => secs.map(s => {
    const sid = `${g.group} ${s.section}`
    const isOpen = open.has(sid)
    return (
      <Fragment key={sid}>
        <div className="sv__sectionHead" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => toggle(sid)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(sid) } }}>
          <span className={`sv__caret${isOpen ? '' : ' sv__caret--up'}`} aria-hidden="true" />{s.section}
        </div>
        {isOpen && (
          <div className="sv__section">
            {s.assets.map((a, i) => {
              const key = `${g.group}|${s.section}|${i}`
              const projects = a.assetId ? data.byAsset[a.assetId] ?? [] : []
              return (
                <div key={key} className={`sv__asset${flash === key ? ' sv__asset--flash' : ''}`} ref={el => { if (el) assetRefs.current.set(key, el); else assetRefs.current.delete(key) }}>
                  <div className="sv__assetName">{a.asset}</div>
                  <div className="sv__projects">
                    {projects.map(p => (
                      <Link key={p.id} className="sv__btn" to={`/properties/${encodeURIComponent(recordId)}/projects/${encodeURIComponent(p.id)}`}>
                        <Icon name="magnify" /><span>{p.label}</span>
                      </Link>
                    ))}
                    {data.canAdd && (
                      <button type="button" className="sv__btn" disabled={!!busy} onClick={() => void addProject(g, a, key)}>
                        <Icon name="squarePlus" /><span>{busy === key ? 'Adding…' : 'Add Project'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Fragment>
    )
  })

  return (
    <div className="sv">
      <h4 className="sv__title">Add Projects</h4>
      <div className="sv__tools">
        <button type="button" className="sv__btn" onClick={() => remember(new Set(heads))}><Icon name="expand" /><span>Expand All</span></button>
        <button type="button" className="sv__btn" onClick={() => remember(new Set())}><Icon name="collapse" /><span>Collapse All</span></button>
        <div className="sv__search">
          <input type="search" placeholder="Search Assets" aria-label="Search Assets" value={search} onChange={e => setSearch(e.target.value)} />
          {hits.length > 0 && (
            <ul className="sv__hits" role="listbox">
              {hits.map(h => (
                <li key={h.key} role="option" aria-selected={false} tabIndex={0} onClick={() => goTo(h)} onKeyDown={e => { if (e.key === 'Enter') goTo(h) }}>{h.text}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {addError && <div className="banner banner--bad" role="alert">{addError}</div>}
      {treeError && <div className="banner banner--bad" role="alert">{treeError}</div>}
      {!tree && !treeError && <div className="dt__state"><Spinner /></div>}
      {(tree ?? []).map(g => {
        const isOpen = open.has(g.group)
        return (
          <Fragment key={g.group}>
            <div className="sv__groupHead" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => toggle(g.group)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(g.group) } }}>
              <span className={`sv__caret${isOpen ? '' : ' sv__caret--up'}`} aria-hidden="true" />{g.group}
            </div>
            {isOpen && (
              <div className="sv__group">
                {g.locations
                  ? g.locations.map((l, li) => <Fragment key={li}><div className="sv__location">{l.location || ''}</div>{sectionNodes(g, l.sections)}</Fragment>)
                  : sectionNodes(g, g.sections ?? [])}
              </div>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}

