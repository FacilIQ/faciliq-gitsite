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
 * page. Read-only: Mark read / Mark unread / Mark all read are writes and are left out (like Home).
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

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export default function NotificationsRoute() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const applied = useMemo(() => readFilters(searchParams), [searchParams])
  const [draft, setDraft] = useState<Filters>(applied)
  const [open, setOpen] = useState(false)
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

      <Card title={title} flush>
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
