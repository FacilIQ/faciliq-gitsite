import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { recordNav } from '../../lib/platformPages'
import { ApiError, maestroGet } from '../../lib/useMaestro'
import { EmptyState, ErrorState, Spinner } from '../../ui'
import { mountPropertySummary } from './mount'
import '../project-contracting/styles.css'
import './classic.css'
import './rm.css'
import './styles.css'

/** What the classic Property Summary page shows the caller (its permission branches). */
type Mode = 'summary' | 'rmOnly' | 'incidentOnly' | 'none'

interface SummaryData {
  mode: Mode
  html: string
  canAddCapex?: boolean
  canAddRm?: boolean
}

/**
 * The classic Property Summary page: Budget Summary, the KPI cards, and the budget table by
 * building, section and asset. The Maestro runs the classic report (action=propertySummary). A
 * caller with R&M but no CapEx access gets the classic R&M Property Summary instead (mode rmOnly:
 * this year's R&M items, Budget and Actual by building, section and asset).
 */
export default function PropertySummaryTab({ recordId }: { recordId: string }) {
  const navigate = useNavigate()
  // Supers may preview what an R&M-only caller sees (?summaryView=rmOnly); the Maestro ignores it for anyone else.
  const view = new URLSearchParams(useLocation().search).get('summaryView') === 'rmOnly' ? 'rmOnly' : ''
  const hostRef = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<SummaryData | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const navRef = useRef(navigate)
  navRef.current = navigate

  useEffect(() => {
    let live = true
    setError(null)
    setData(null)
    maestroGet<SummaryData>('propertySummary', view ? { recordId, view } : { recordId })
      .then(d => { if (live) setData(d) })
      .catch((e: unknown) => {
        if (live) setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
      })
    return () => { live = false }
  }, [recordId, attempt, view])

  useEffect(() => {
    if (!data || (data.mode !== 'summary' && data.mode !== 'rmOnly') || !hostRef.current) return
    return mountPropertySummary(hostRef.current, data.html || '', {
      recordId,
      navigate: p => navRef.current(p),
      propertyAction: action => {
        if (action !== 'history') {
          navRef.current(`/properties/${encodeURIComponent(recordId)}?tab=asset-summary`, { state: { assetAction: action } })
          return
        }
        void recordNav(recordId).then(items => {
          const url = items.find(i => /^property category history$/i.test(i.label))?.url
          if (url) window.open(url, '_blank', 'noopener')
        }, () => {})
      },
      canAddCapex: data.mode === 'summary' && !!data.canAddCapex,
      canAddRm: data.mode === 'summary' && !!data.canAddRm,
      rmOnly: data.mode === 'rmOnly',
    })
  }, [data, recordId])

  if (error) {
    const denied = error.code === 'FORBIDDEN' || error.status === 403 || error.code === 'NOT_FOUND' || error.status === 404
    return (
      <div className="tabpad">
        {denied
          ? <EmptyState icon="building" title="No access" message="Your account cannot open this property's summary." />
          : <ErrorState title="The property summary did not load" message={error.message} onRetry={() => setAttempt(n => n + 1)} />}
      </div>
    )
  }
  if (!data) return <div className="tabpad"><div className="dt__state"><Spinner /></div></div>

  // R&M access without CapEx: the classic R&M Property Summary (Maestro runs that report).
  if (data.mode === 'rmOnly') {
    return (
      <div className="tabpad">
        <div className="psrm-root" ref={hostRef} />
      </div>
    )
  }
  if (data.mode !== 'summary') {
    return (
      <div className="tabpad">
        <EmptyState
          title="No budget summary"
          message={data.mode === 'incidentOnly'
            ? 'Your access does not include this property’s budget summary. Use the other tabs.'
            : 'You do not have any access to anything on this property. Contact FacilIQ if this is a mistake.'}
        />
      </div>
    )
  }
  return (
    <div className="tabpad">
      <div className="ps-root" ref={hostRef} />
    </div>
  )
}
