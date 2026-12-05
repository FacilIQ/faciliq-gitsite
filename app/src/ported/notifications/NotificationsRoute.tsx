import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMaestro } from '../../lib/useMaestro'
import { Button, Card, Checkbox, DateInput, EmptyState, ErrorState, PageHeader, Select, TextInput } from '../../ui'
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

  const activeCount = FILTER_KEYS.filter(k => applied[k] && (k !== 'viewRead' || applied[k] === 'true')).length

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

  return (
    <div className="notif-page">
      <PageHeader title="Notifications" subtitle={page?.kind === "message" && page.title === "Notifications" ? undefined : title} />

      <Card>
        <div className="notif-filter-bar">
          <Button variant="secondary" size="sm" onClick={() => setOpen(o => !o)} aria-expanded={open}>
            {open ? '▲' : '▼'} Filter Notifications{activeCount ? ` (${activeCount})` : ''}
          </Button>
          {activeCount > 0 && (
            <Button variant="ghost" size="sm" onClick={() => apply({ dateFrom: '', dateTo: '', notificationType: '', subject: '', viewRead: '' })}>
              Clear all
            </Button>
          )}
        </div>
        {open && (
          <form
            className="notif-filters"
            onSubmit={e => {
              e.preventDefault()
              apply(draft)
            }}
          >
            <DateInput label="From" value={draft.dateFrom} onChange={v => setDraft({ ...draft, dateFrom: v })} />
            <DateInput label="To" value={draft.dateTo} onChange={v => setDraft({ ...draft, dateTo: v })} />
            <Select
              label="Notification Type"
              value={draft.notificationType}
              onChange={v => setDraft({ ...draft, notificationType: v })}
              options={[{ label: 'All Types', value: '' }, ...TYPE_OPTIONS]}
            />
            <TextInput
              label="Subject Search"
              value={draft.subject}
              placeholder="Search subjects..."
              onChange={v => setDraft({ ...draft, subject: v })}
            />
            <Checkbox
              label="View Read Messages"
              checked={draft.viewRead === 'true'}
              onChange={c => setDraft({ ...draft, viewRead: c ? 'true' : '' })}
            />
            <div className="notif-filters__actions">
              <Button type="submit" size="sm">Apply filters</Button>
            </div>
          </form>
        )}
      </Card>

      <Card
        title={title}
        flush
        actions={
          unreadIds.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={markAll} disabled={!!working}>
              Mark all read
            </Button>
          ) : undefined
        }
      >
        {(working || markError) && (
          <div className={`notif-status${markError ? ' is-error' : ''}`} role="status" aria-live="polite">
            {markError || working}
          </div>
        )}
        {error ? (
          <ErrorState title="Notifications could not load" message={error.message} onRetry={reload} />
        ) : loading || !page ? (
          <EmptyState icon="list" title="Loading" message="Reading your notifications." />
        ) : page.kind === 'message' ? (
          <EmptyState icon="list" title={page.message} />
        ) : page.rows.length === 0 ? (
          <EmptyState icon="list" title="No Unread Notifications" />
        ) : (
          <div className="notif-table-wrap">
            <table className="notif-table">
              <thead>
                <tr>
                  <th>Date/Time</th>
                  <th>Subject</th>
                  <th>Content</th>
                  <th>Link</th>
                  <th>Mark Read/Unread</th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((row: NotificationRow, i: number) => {
                  const link = row.link ? rowLink(row.link.href) : null
                  return (
                    <tr key={i} className={row.read ? 'is-read' : ''}>
                      <td className="notif-when">{row.dateTime}</td>
                      <td className="notif-subject">{row.subject}</td>
                      {/* safeHtml keeps only plain formatting tags, no attributes. */}
                      <td className="notif-content" dangerouslySetInnerHTML={{ __html: row.contentHtml }} />
                      <td className="notif-link">
                        {row.link && link?.href ? (
                          <a
                            className="btn btn--secondary btn--sm"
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
                          row.read ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={!!working}
                              onClick={() => mark('Marking notification as unread…', `action=markUnread&entryId=${encodeURIComponent(row.relId)}`)}
                            >
                              Mark unread
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={!!working}
                              onClick={() => mark('Marking notification as read…', `action=markRead&entryId=${encodeURIComponent(row.relId)}`)}
                            >
                              Mark read
                            </Button>
                          )
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
