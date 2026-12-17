import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadSite, platformUrl, recordNav, type NavItem } from '../lib/platformPages'
import useMaestro from '../lib/useMaestro'
import { Modal, Spinner } from '../ui'
import Icon from './Icon'
import useDismiss from './useDismiss'

export interface RecordLinkData {
  /** The record's file library. */
  files: string
  /** Supers: Change Unit and Delete Record, as classic. */
  canAdmin: boolean
}

/** A property's links, read on their own (a contractor's come with its header). Opening a record adds it to Recent Records. */
export function PropertyRecordLinks({ recordId, tabFor }: { recordId: string; tabFor?: (label: string) => string }) {
  const { data } = useMaestro<RecordLinkData>(recordId ? 'recordLinks' : null, { recordId })
  return <RecordLinks recordId={recordId} data={data ?? null} summary={`/properties/${encodeURIComponent(recordId)}`} tabFor={tabFor} />
}

/**
 * The classic record title bar's links: Summary, View Full Nav and the Record Settings menu
 * (Record Files, Record Categories; Change Unit and Delete Record for supers).
 */
export default function RecordLinks({ recordId, data, summary, tabFor }: {
  recordId: string
  data: RecordLinkData | null
  /** The record's own page here. */
  summary: string
  /** A page here for a classic navigation item ('' = open the classic page). */
  tabFor?: (label: string) => string
}) {
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [nav, setNav] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, root)
  useEffect(() => {
    let live = true
    loadSite(recordId).then(() => { if (live) setReady(true) })
    return () => { live = false }
  }, [recordId])

  const items = !ready ? [] : [
    ...(data?.files ? [{ label: 'Record Files', href: platformUrl('/shared/files/medialibrary.jsp', { _event: 'view', _id: data.files, _mediaName: 'Record Files', _layout: 'MANAGE' }) }] : []),
    { label: 'Record Categories', href: platformUrl('/shared/relate/changecategory.jsp', { _event: 'view', _id: recordId }) },
    ...(data?.canAdmin ? [
      { label: 'Change Unit', href: platformUrl('/shared/relate/changeunit.jsp', { _event: 'edit', _id: recordId }) },
      { label: 'Delete Record', href: platformUrl('/shared/relate/deleteentity.jsp', { _event: 'edit', _id: recordId }) },
    ] : []),
  ]

  return (
    <div className="reclinks">
      <Link className="reclinks__item" to={summary}><Icon name="clipboard" size={16} />Summary</Link>
      <button type="button" className="reclinks__item" onClick={() => setNav(true)}><Icon name="list" size={16} />View Full Nav</button>
      <div className="reclinks__menu" ref={root}>
        <button type="button" className="reclinks__item" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <Icon name="settings" size={16} />Record Settings <span className="caret" aria-hidden="true" />
        </button>
        {open && (
          <ul className="dropmenu dropmenu--right">
            {items.map(i => <li key={i.label}><a className="dropmenu__item" href={i.href} target="_blank" rel="noopener" onClick={close}>{i.label}</a></li>)}
          </ul>
        )}
      </div>
      {nav && <FullNav recordId={recordId} tabFor={tabFor} onClose={() => setNav(false)} />}
    </div>
  )
}

/** Classic's "Full Record Navigation" box: every page of the record, with a filter. */
function FullNav({ recordId, tabFor, onClose }: { recordId: string; tabFor?: (label: string) => string; onClose: () => void }) {
  const [filter, setFilter] = useState('')
  return (
    <Modal open title="Full Record Navigation" onClose={onClose} width={600}>
      <input type="search" className="input fullnav__filter" placeholder="Filter" aria-label="Filter" value={filter} onChange={e => setFilter(e.target.value)} />
      <NavLoader recordId={recordId} parent="" filter={filter.trim().toLowerCase()} tabFor={tabFor} onPick={onClose} />
    </Modal>
  )
}

interface NavListProps { recordId: string; filter: string; tabFor?: (label: string) => string; onPick: () => void }

function NavLoader({ parent, ...rest }: NavListProps & { parent: string }) {
  const { recordId } = rest
  const [items, setItems] = useState<NavItem[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    recordNav(recordId, parent).then(
      v => { if (live) setItems(v) },
      (e: unknown) => { if (live) setError(e instanceof Error ? e.message : 'The navigation did not load.') },
    )
    return () => { live = false }
  }, [recordId, parent])
  if (error) return <p className="muted">{error}</p>
  if (!items) return <div className="dt__state"><Spinner /></div>
  return <NavList items={items} {...rest} />
}

function NavList({ items, ...rest }: NavListProps & { items: NavItem[] }) {
  const { filter, tabFor, onPick } = rest
  return (
    <ul className="fullnav">
      {items.map(i => {
        const hit = !filter || i.label.toLowerCase().includes(filter)
        if (i.children !== undefined) {
          const below = { ...rest, filter: hit ? '' : filter }
          if (i.children && !hit && !i.children.some(c => c.children !== undefined || c.label.toLowerCase().includes(filter))) return null
          return (
            <li key={i.id || i.label}>
              <span className="fullnav__folder">{i.label}</span>
              {i.children ? <NavList items={i.children} {...below} /> : <NavLoader parent={i.id} {...below} />}
            </li>
          )
        }
        if (!hit) return null
        const here = tabFor?.(i.label) || ''
        return (
          <li key={i.id || i.label}>
            {here ? <Link to={here} onClick={onPick}>{i.label}</Link>
              : i.url ? <a href={i.url} target="_blank" rel="noopener" onClick={onPick}>{i.label}</a>
              : <span>{i.label}</span>}
          </li>
        )
      })}
    </ul>
  )
}
