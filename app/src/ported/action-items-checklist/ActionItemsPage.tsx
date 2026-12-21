import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../../components/Icon'
import useMaestro from '../../lib/useMaestro'
import { ErrorState, Spinner } from '../../ui'
import { entryPath, isPlainClick, spaLink } from '../incident-reports/lib/spaLinks'
import { assignToMe, completeItem, convertToRm, newActionItem } from './actions'
import '../project-contracting/styles.css'
import './styles.css'

/**
 * Action Items (menu Action Items): every action item on the caller's properties as attached cards,
 * grouped by property, under Needs your action (open, assigned to the caller), All open and
 * Completed. Data: Maestro actionItems; each item's state and buttons come from the server
 * (faciliq-maestro scripts/actionItemState.ts), which re-checks every write. The Action Items report
 * is under Reports (/reports/action-items).
 */

type ItemState = 'unassigned' | 'mine' | 'rm' | 'others' | 'done'

interface Item {
  id: string
  ticket: string
  actionItem: string
  description: string
  createdBy: string
  created: string
  assignees: string[]
  completedAt: string
  completedBy: string
  rm: { id: string; ticket: string; createdBy: string } | null
  state: ItemState
  needsMe: boolean
  canAssign: boolean
  canComplete: boolean
  canConvert: boolean
}

interface Group {
  propertyId: string
  label: string
  items: Item[]
}

type Tab = 'mine' | 'open' | 'done'

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'mine', label: 'Needs your action' },
  { id: 'open', label: 'All open' },
  { id: 'done', label: 'Completed' },
]

const EMPTY: Record<Tab, { title: string; message?: string }> = {
  mine: { title: 'Nothing assigned to you', message: 'Unassigned items are under All open.' },
  open: { title: 'No open action items' },
  done: { title: 'No completed action items' },
}

const PILL: Record<ItemState, string> = {
  unassigned: 'Needs action',
  mine: 'Assigned to you',
  rm: 'Needs R&M review',
  others: 'Assigned',
  done: 'Completed',
}

/** How long a card shows what happened, then how long it takes to leave (the .ai-card transition). */
const DONE_MS = 1500
const LEAVE_MS = 380

const inTab = (tab: Tab, it: Item): boolean => (tab === 'done' ? it.state === 'done' : it.state !== 'done' && (tab === 'open' || it.needsMe))

const time = (iso: string): number => {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? 0 : t
}

const day = (iso: string): string => {
  const t = time(iso)
  return t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function Clock() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4.5V8l2.25 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function Pill({ state }: { state: ItemState }) {
  return (
    <span className={`ai-pill ai-pill--${state}`}>
      {(state === 'unassigned' || state === 'rm') && <Clock />}
      {state === 'done' && <Icon name="check" size={12} />}
      {PILL[state]}
    </span>
  )
}

/** An SPA link: a plain click goes through the router, a modified click keeps the browser default. */
function SpaAnchor({ path, className, children }: { path: string; className: string; children: ReactNode }) {
  const navigate = useNavigate()
  const link = spaLink(path)
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(e.nativeEvent)) return
    e.preventDefault()
    navigate(link.path)
  }
  return <a href={link.href} className={className} onClick={onClick}>{children}</a>
}

function Card({ item, group, reload }: { item: Item; group: Group; reload: () => void }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const rmPath = item.rm ? entryPath(group.propertyId, 'maintenanceReq', item.rm.id) : ''
  const text = item.description || item.actionItem

  // As Pending Approvals: on success the card says what happened, then (when the item leaves this
  // tab) fades out before the list reloads.
  const [done, setDone] = useState<{ text: string; leave: boolean } | null>(null)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (!done) return
    let inner = 0
    const outer = window.setTimeout(() => {
      if (!done.leave) return reload()
      setLeaving(true)
      inner = window.setTimeout(reload, LEAVE_MS)
    }, DONE_MS)
    return () => {
      window.clearTimeout(outer)
      window.clearTimeout(inner)
    }
  }, [done, reload])

  // The reload drew the item's new state (an assigned item stays under All open): show the card again.
  useEffect(() => {
    setDone(null)
    setLeaving(false)
  }, [item.state])

  const run = async (write: () => Promise<boolean>, text: string, leave: boolean) => {
    if (busy) return
    setBusy(true)
    const ok = await write()
    setBusy(false)
    if (ok) setDone({ text: `${text}: ${item.ticket || 'action item'}.`, leave })
  }

  if (done) {
    return (
      <article className={`ai-card${leaving ? ' is-leaving' : ''}`} aria-label={item.ticket || 'Action item'}>
        <p className="ai-done" role="status">{done.text}</p>
      </article>
    )
  }

  const rmButton = item.rm ? (
    <SpaAnchor path={rmPath} className="ai-btn ai-btn--secondary">View R&amp;M project</SpaAnchor>
  ) : item.canConvert ? (
    <button
      type="button"
      className="ai-btn ai-btn--secondary"
      onClick={() =>
        void convertToRm(
          { propertyId: group.propertyId, entryId: item.id, ticket: item.ticket, actionItem: item.actionItem, actionItemDesc: item.description },
          navigate,
        )
      }
    >
      Add R&amp;M project
    </button>
  ) : null

  return (
    <article className="ai-card" aria-label={item.ticket || 'Action item'}>
      <div className="ai-card-top">
        <span className="ai-ticket" title={item.ticket}>{item.ticket || 'No ticket'}</span>
        <Pill state={item.state} />
        {item.created && <span className="ai-created">Created {day(item.created)}</span>}
      </div>
      <div className="ai-card-body">
        <div>
          <p className="ai-label">What needs fixing?</p>
          <p className={`ai-desc${text ? '' : ' ai-desc--empty'}`}>{text || 'No description'}</p>
        </div>
        <div className="ai-side">
          <p className="ai-label">Who is handling this?</p>
          <p>{item.assignees.length ? item.assignees.join(', ') : <span className="ai-unassigned">Unassigned — needs an owner</span>}</p>
          <p className="ai-label">Which store or R&amp;M project?</p>
          <p>
            {item.rm ? (
              <SpaAnchor path={rmPath} className="ai-link">
                {[item.rm.ticket || 'R&M project', item.rm.createdBy].filter(Boolean).join(' · ')}
              </SpaAnchor>
            ) : (
              [group.label, item.createdBy && `Reported by ${item.createdBy}`].filter(Boolean).join(' · ')
            )}
          </p>
        </div>
      </div>
      <div className="ai-card-foot">
        {item.state === 'done' ? (
          <span className="ai-done-note">
            Completed{item.completedBy ? ` by ${item.completedBy}` : ''}
            {item.completedAt ? `, ${day(item.completedAt)}` : ''}
          </span>
        ) : item.canAssign ? (
          <button type="button" className="ai-btn ai-btn--primary" disabled={busy} onClick={() => void run(() => assignToMe(group.propertyId, item.id), 'Assigned to you', false)}>
            Assign to me
          </button>
        ) : item.canComplete ? (
          <button type="button" className="ai-btn ai-btn--primary" disabled={busy} onClick={() => void run(() => completeItem(group.propertyId, item.id), 'Marked complete', true)}>
            <Icon name="check" size={16} />
            Mark complete
          </button>
        ) : null}
        {rmButton}
        <SpaAnchor path={entryPath(group.propertyId, 'actionItemsForm', item.id)} className="ai-btn ai-btn--link ai-edit">Edit</SpaAnchor>
      </div>
    </article>
  )
}

export default function ActionItemsPage() {
  const navigate = useNavigate()
  const { data, error, loading, reload } = useMaestro<{ groups: Group[] }>('actionItems')
  const [tab, setTab] = useState<Tab | null>(null)
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ mine: null, open: null, done: null })

  useEffect(() => {
    document.title = 'Action Items · FacilIQ'
  }, [])

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { mine: 0, open: 0, done: 0 }
    for (const g of data?.groups || []) for (const it of g.items) for (const t of TABS) if (inTab(t.id, it)) c[t.id]++
    return c
  }, [data])

  // Default tab once the list is in: Needs your action, or All open when nothing is assigned to the caller.
  const current: Tab = tab ?? (counts.mine ? 'mine' : 'open')

  const groups = useMemo(() => {
    const done = current === 'done'
    const key = (it: Item) => time(done ? it.completedAt : it.created)
    return (data?.groups || [])
      .map(g => ({ ...g, items: g.items.filter(it => inTab(current, it)).sort((a, b) => key(b) - key(a)) }))
      .filter(g => g.items.length)
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }))
  }, [data, current])

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex(t => t.id === current)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = TABS.length - 1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next].id)
    tabRefs.current[TABS[next].id]?.focus()
  }

  const n = counts.mine
  const title = data ? (n ? `${n} ${n === 1 ? 'item needs' : 'items need'} your action` : 'Nothing needs your action') : 'Action items'

  return (
    <div className="ai-root">
      <header className="ai-head">
        <div>
          <p className="ai-eyebrow">Action items</p>
          <h1 className="ai-title">{title}</h1>
        </div>
        <button type="button" className="ai-btn ai-btn--primary" onClick={() => void newActionItem(navigate)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          New action item
        </button>
      </header>

      {error ? (
        <ErrorState title="Action items did not load" message={error.message} onRetry={reload} />
      ) : !data ? (
        <div className="dt__state"><Spinner /></div>
      ) : (
        <>
          <div className="ai-tabs" role="tablist" aria-label="Action items" onKeyDown={onTabKey}>
            {TABS.map(t => (
              <button
                key={t.id}
                ref={el => { tabRefs.current[t.id] = el }}
                type="button"
                role="tab"
                id={`ai-tab-${t.id}`}
                aria-selected={current === t.id}
                aria-controls="ai-panel"
                tabIndex={current === t.id ? 0 : -1}
                className="ai-tab"
                onClick={() => setTab(t.id)}
              >
                {t.label} ({counts[t.id]})
              </button>
            ))}
          </div>
          <div id="ai-panel" role="tabpanel" aria-labelledby={`ai-tab-${current}`} aria-busy={loading || undefined}>
            {groups.length === 0 ? (
              <div className="ai-empty">
                <strong>{EMPTY[current].title}</strong>
                {EMPTY[current].message}
              </div>
            ) : (
              groups.map(g => {
                const open = !closed[g.propertyId]
                const bodyId = `ai-group-${g.propertyId}`
                return (
                  <section key={g.propertyId} className="ai-group">
                    <button
                      type="button"
                      className="ai-group-toggle"
                      aria-expanded={open}
                      aria-controls={bodyId}
                      onClick={() => setClosed(c => ({ ...c, [g.propertyId]: open }))}
                    >
                      <Icon name="chevronDown" size={16} />
                      <span>{g.label || 'Property'}</span>
                      <span className="ai-count">{plural(g.items.length, 'item', 'items')}</span>
                    </button>
                    {open && (
                      <div className="ai-cards" id={bodyId}>
                        {g.items.map(it => <Card key={it.id} item={it} group={g} reload={reload} />)}
                      </div>
                    )}
                  </section>
                )
              })
            )}
          </div>
        </>
      )}
    </div>
  )
}
