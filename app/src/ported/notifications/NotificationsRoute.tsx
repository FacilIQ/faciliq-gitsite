import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMaestro } from '../../lib/useMaestro'
import { genericLink, propertyLink, type HomeLink } from '../home/lib/links'
import { parseNotificationsHtml, type NotificationRow } from './lib/parse'
import './styles.css'

/*
 * Notifications (classic menu page curUserNotifications, Home's "View all"): the signed-in
 * user's notifications, ported from faciliq-relate-apps
 * apps/merge-reports/vanilla/current-user-notifications. The Maestro runs that page's own server
 * code with the same filter params, so the rows, their order and the filters match the classic
 * page. Mark read / Mark unread / Mark all read post the classic endpoint (/b/notifications
 * markRead, markUnread, markAllRead with entryIds = the unread rows listed, never the whole
 * inbox), then the list is read again (classic reloaded the page).
 */

const FILTER_KEYS = ['dateFrom', 'dateTo', 'notificationType', 'subject', 'viewRead'] as const

/** The classic filter panel's Notification Type options (same values). */
const TYPE_OPTIONS = [
  { label: 'Action Item', value: 'actionItem' },
  { label: 'Bid Submitted', value: 'bidSubmitted' },
  { label: 'Capex', value: 'capex' },
  { label: 'Contractor', value: 'contractor' },
  { label: 'Forecasted Capex - (Future Year Project)', value: 'futureCapexProject' },
  { label: 'Incident Report', value: 'incidentReport' },
  { label: 'Insurance', value: 'insurance' },
  { label: 'Lender Requirement', value: 'lenderReq' },
  { label: 'Off Budget Request - (Current Year Project)', value: 'offBudgetRequest' },
  { label: 'PCA - (Property Condition Assessment)', value: 'pca' },
  { label: 'Pending Approval', value: 'pendingApproval' },
  { label: 'Repair & Maintenance', value: 'repairMaintenance' },
  { label: 'Revenue Add', value: 'revenueAdd' },
  { label: 'Shared Note', value: 'sharedNote' },
  { label: 'Site Audit', value: 'siteAudit' },
  { label: 'Solar', value: 'solar' },
  { label: 'Urgent', value: 'urgent' },
]

type Filters = Record<(typeof FILTER_KEYS)[number], string>

function readFilters(params: URLSearchParams): Filters {
  const f = {} as Filters
  for (const k of FILTER_KEYS) f[k] = params.get(k) || ''
  return f
}

/** Where a notification's button goes: SPA routes Home already maps, else the classic page in a new tab. */
function rowLink(href: string): HomeLink {
  return /recordsummary\.jsp/i.test(href) ? propertyLink(href) : genericLink(href)
}

/** Clears the notification badge cache the classic shell keeps, as the classic page does after a mark. */
function clearNotificationCache(): void {
  try {
    const cache = JSON.parse(sessionStorage.getItem('bs_notif_cache') || '{}')
    delete cache.internalNotifications
    sessionStorage.setItem('bs_notif_cache', JSON.stringify(cache))
  } catch {
    /* ignore */
  }
}

async function postNotifications(query: string, body?: URLSearchParams): Promise<void> {
  const res = await fetch(`/b/notifications?${query}`, {
    method: 'POST',
    credentials: 'same-origin',
    ...(body
      ? { headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: body.toString() }
      : {}),
  })
  if (!res.ok) {
    console.error('notifications', query, await res.text().catch(() => ''))
    throw new Error('Something went wrong. Please try again.')
  }
  clearNotificationCache()
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export default function NotificationsRoute() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const applied = useMemo(() => readFilters(searchParams), [searchParams])
  const [draft, setDraft] = useState<Filters>(applied)
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  /** A mark in flight (its message), or the last mark's error. */
  const [working, setWorking] = useState<string | null>(null)
  const [markError, setMarkError] = useState<string | null>(null)
  useEffect(() => setDraft(applied), [applied])

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    for (const k of FILTER_KEYS) if (applied[k]) p[k] = applied[k]
    return p
  }, [applied])
  const { data, error, loading, reload } = useMaestro<{ html: string }>('notifications', params)
  const page = useMemo(() => (data ? parseNotificationsHtml(data.html || '') : null), [data])

  const apply = (next: Filters) => {
    const p = new URLSearchParams()
    for (const k of FILTER_KEYS) if (next[k]) p.set(k, next[k])
    setSearchParams(p)
  }

  const openLink = (event: MouseEvent, link: HomeLink) => {
    if (link.spa && isPlainClick(event)) {
      event.preventDefault()
      navigate(link.path)
    }
  }

  const mark = (message: string, query: string, body?: URLSearchParams) => {
    if (working) return
    setWorking(message)
    setMarkError(null)
    postNotifications(query, body)
      .then(() => reload())
      .catch((e: unknown) => setMarkError(e instanceof Error ? e.message : String(e)))
      .finally(() => setWorking(null))
  }
  const unreadIds = page?.kind === 'table' ? page.rows.filter(r => !r.read && r.relId).map(r => r.relId) : []
  const markAll = () => {
    if (!unreadIds.length) return
    const n = unreadIds.length
    mark(`Marking ${n} notification${n === 1 ? '' : 's'} as read…`, 'action=markAllRead', new URLSearchParams({ entryIds: JSON.stringify(unreadIds) }))
  }

  const title = page?.title || (applied.viewRead === 'true' ? 'All Notifications' : 'Unread Notifications')

  // The classic page's filter chips (same labels), each removable.
  const chips: Array<{ label: string; key: keyof Filters }> = []
  if (applied.dateFrom) chips.push({ label: `From: ${chipDate(applied.dateFrom)}`, key: 'dateFrom' })
  if (applied.dateTo) chips.push({ label: `To: ${chipDate(applied.dateTo)}`, key: 'dateTo' })
  if (applied.notificationType) chips.push({ label: TYPE_OPTIONS.find(o => o.value === applied.notificationType)?.label ?? applied.notificationType, key: 'notificationType' })
  if (applied.subject) chips.push({ label: `Subject: ${applied.subject}`, key: 'subject' })
  if (applied.viewRead === 'true') chips.push({ label: 'View: Read Messages', key: 'viewRead' })

  return (
    <div className="notif-page">
      <div className="notif-filter-wrapper">
        <div className="notif-filter-bar">
          <button type="button" className="notif-btn" onClick={() => setOpen(o => !o)} aria-expanded={open}>
            <span className="notif-arrow" aria-hidden="true">▼</span> Filter Notifications
            {chips.length > 0 && <span className="notif-badge">{chips.length}</span>}
          </button>
        </div>
        {chips.length > 0 && (
          <div className="notif-chips">
            {chips.map(c => (
              <span key={c.key} className="notif-chip">
                {c.label}{' '}
                <button type="button" className="notif-chip__remove" aria-label="Remove filter" onClick={() => apply({ ...applied, [c.key]: '' })}>✕</button>
              </span>
            ))}
          </div>
        )}
        {open && (
          <form
            className="notif-panel"
            onSubmit={e => {
              e.preventDefault()
              apply(draft)
              setOpen(false)
            }}
          >
            <div className="notif-panel__header">
              <span className="notif-panel__title">Filter Notifications</span>
              <button type="button" className="notif-linkbtn" onClick={() => setDraft({ dateFrom: '', dateTo: '', notificationType: '', subject: '', viewRead: '' })}>
                Clear all
              </button>
            </div>
            <div className="notif-panel__label">Date Range</div>
            <div className="notif-panel__dates">
              <input type="date" className="notif-input" aria-label="From" value={draft.dateFrom} onChange={e => setDraft({ ...draft, dateFrom: e.target.value })} />
              <span className="notif-panel__sep">to</span>
              <input type="date" className="notif-input" aria-label="To" value={draft.dateTo} onChange={e => setDraft({ ...draft, dateTo: e.target.value })} />
            </div>
            <hr className="notif-panel__rule" />
            <div className="notif-panel__row">
              <label className="notif-panel__col">
                <span className="notif-panel__label">Notification Type</span>
                <select className="notif-input" value={draft.notificationType} onChange={e => setDraft({ ...draft, notificationType: e.target.value })}>
                  <option value="">All Types</option>
                  {TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="notif-panel__col">
                <span className="notif-panel__label">Subject Search</span>
                <input type="text" className="notif-input" placeholder="Search subjects..." value={draft.subject} onChange={e => setDraft({ ...draft, subject: e.target.value })} />
              </label>
            </div>
            <div className="notif-panel__footer">
              <label className="notif-panel__check">
                <input type="checkbox" checked={draft.viewRead === 'true'} onChange={e => setDraft({ ...draft, viewRead: e.target.checked ? 'true' : '' })} /> View Read Messages
              </label>
              <button type="submit" className="notif-btn">Apply filters</button>
            </div>
          </form>
        )}
      </div>

      {unreadIds.length > 0 && (
        <button type="button" className="notif-markall" onClick={markAll} disabled={!!working}>
          <EnvelopeOpen size={24} /> Mark all read
        </button>
      )}

      {(working || markError) && (
        <div className={`notif-status${markError ? ' is-error' : ''}`} role="status" aria-live="polite">
          {markError || working}
        </div>
      )}

      {error ? (
        <p className="notif-message is-error">
          Notifications could not load: {error.message}{' '}
          <button type="button" className="notif-linkbtn" onClick={reload}>Try again</button>
        </p>
      ) : loading || !page ? (
        <p className="notif-message">Loading…</p>
      ) : page.kind === 'message' ? (
        <p className="notif-message">{page.message}</p>
      ) : (
        <>
          <div className="notif-section" role="button" tabIndex={0} aria-expanded={!collapsed}
            onClick={() => setCollapsed(c => !c)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(c => !c) } }}>
            <span className="notif-twisty" aria-hidden="true">{collapsed ? '+' : '−'}</span>
            <span>{title}</span>
          </div>
          {!collapsed && (
            <div className="notif-table-wrap">
              <table className="notif-table">
                <thead>
                  <tr>
                    <th className="notif-when">Date/Time</th>
                    <th className="notif-subject">Subject</th>
                    <th>Content</th>
                    <th className="notif-link">Link</th>
                    <th className="notif-mark">Mark Read/Unread</th>
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((row: NotificationRow, i: number) => {
                    const link = row.link ? rowLink(row.link.href) : null
                    return (
                      <tr key={i}>
                        <td className="notif-when">{row.dateTime}</td>
                        <td className="notif-subject">{row.subject}</td>
                        {/* safeHtml keeps only plain formatting tags, no attributes. */}
                        <td className="notif-content" dangerouslySetInnerHTML={{ __html: row.contentHtml }} />
                        <td className="notif-link">
                          {row.link && link?.href ? (
                            <a
                              className="notif-linkbutton"
                              href={link.href}
                              {...(link.spa ? {} : { target: '_blank', rel: 'noopener' })}
                              onClick={e => openLink(e, link)}
                            >
                              {row.link.label}
                            </a>
                          ) : null}
                        </td>
                        <td className="notif-mark">
                          {row.relId ? (
                            <button
                              type="button"
                              className="notif-markbtn"
                              disabled={!!working}
                              onClick={() =>
                                row.read
                                  ? mark('Marking notification as unread…', `action=markUnread&entryId=${encodeURIComponent(row.relId)}`)
                                  : mark('Marking notification as read…', `action=markRead&entryId=${encodeURIComponent(row.relId)}`)
                              }
                            >
                              {row.read ? <EnvelopeClosed /> : <EnvelopeOpen />} {row.read ? 'Mark unread' : 'Mark read'}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    )
                  })}
                  {page.rows.length === 0 && (
                    <tr><td colSpan={5} className="notif-empty">No {title}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** The classic chip date: "Nov 4th 2026". */
function chipDate(iso: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const [y, m, d] = iso.split('-')
  const day = parseInt(d, 10)
  const month = months[parseInt(m, 10) - 1]
  if (!y || !month || !day) return iso
  const suffix = day === 1 || day === 21 || day === 31 ? 'st' : day === 2 || day === 22 ? 'nd' : day === 3 || day === 23 ? 'rd' : 'th'
  return `${month} ${day}${suffix} ${y}`
}

function EnvelopeOpen({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="notif-icon">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" d="M3 10l9-6 9 6v10H3z M3 10l9 6 9-6" />
    </svg>
  )
}

function EnvelopeClosed({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="notif-icon">
      <path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" d="M3 6h18v12H3z M3 6l9 7 9-7" />
    </svg>
  )
}
