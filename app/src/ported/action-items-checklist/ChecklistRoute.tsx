import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, maestroGet } from '../../lib/useMaestro'
import { ErrorState, Spinner } from '../../ui'
import { mountChecklist } from './mount'
import '../project-contracting/styles.css'
import './styles.css'

/**
 * Action Items (the classic menu item opens the Checklist page): the caller's open action items,
 * with Add R&M Project, Complete and Edit, and their completed items. The Action Items report is
 * under Reports (/reports/action-items).
 */
export default function ChecklistRoute() {
  const navigate = useNavigate()
  const hostRef = useRef<HTMLDivElement>(null)
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const navRef = useRef(navigate)
  navRef.current = navigate

  useEffect(() => {
    let live = true
    setError(null)
    maestroGet<{ html: string }>('checklist')
      .then(d => { if (live) setHtml(d.html || '') })
      .catch((e: unknown) => {
        if (live) setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
      })
    return () => { live = false }
  }, [attempt])

  useEffect(() => {
    if (html === null || !hostRef.current) return
    return mountChecklist(hostRef.current, html, {
      navigate: p => navRef.current(p),
      reload: () => setAttempt(n => n + 1),
    })
  }, [html])

  return (
    <>
      {/* Classic draws no title or card here: the property headers start the page. */}
      <h1 className="sr-only">Action Items</h1>
      <div>
        {error ? (
          <ErrorState title="Action items did not load" message={error.message} onRetry={() => setAttempt(n => n + 1)} />
        ) : html === null ? (
          <div className="dt__state"><Spinner /></div>
        ) : null}
        <div className="ck-root" ref={hostRef} />
      </div>
    </>
  )
}
