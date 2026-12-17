import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadSite, platformUrl } from '../lib/platformPages'
import { maestroGet } from '../lib/useMaestro'
import useDismiss from './useDismiss'

interface RecentRow { id: string; name: string; kind: 'property' | 'contractor' | 'other' }

/** Classic's Recent Records menu (right end of the main menu): the caller's last records, read when it opens. */
export default function RecentRecords() {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<RecentRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, root)

  function toggle() {
    if (open) return setOpen(false)
    setOpen(true)
    setFailed(false)
    maestroGet<{ rows?: RecentRow[] }>('recentRecords', {}).then(async d => {
      const list = Array.isArray(d.rows) ? d.rows : []
      const other = list.find(r => r.kind === 'other')
      if (other) await loadSite(other.id)
      setRows(list)
    }).catch(() => setFailed(true))
  }

  const item = (r: RecentRow) => {
    const to = r.kind === 'property' ? `/properties/${encodeURIComponent(r.id)}` : r.kind === 'contractor' ? `/contractors/${encodeURIComponent(r.id)}` : ''
    return to
      ? <Link className="dropmenu__item" to={to} onClick={close}>{r.name}</Link>
      : <a className="dropmenu__item" href={platformUrl('/shared/relate/recordsummary.jsp', { _event: 'view', _id: r.id })} target="_blank" rel="noopener" onClick={close}>{r.name}</a>
  }

  return (
    <div className={`mainnav__recent${open ? ' is-open' : ''}`} ref={root}>
      <button type="button" className="mainnav__link" aria-haspopup="true" aria-expanded={open} onClick={toggle}>
        Recent Records <span className="caret" aria-hidden="true" />
      </button>
      {open && (
        <ul className="dropmenu dropmenu--right">
          {failed ? <li className="dropmenu__note">Recent records did not load.</li>
            : !rows ? <li className="dropmenu__note">Loading…</li>
            : rows.length === 0 ? <li className="dropmenu__note">No recent records yet.</li>
            : rows.map(r => <li key={r.id}>{item(r)}</li>)}
        </ul>
      )}
    </div>
  )
}
