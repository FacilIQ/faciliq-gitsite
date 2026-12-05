import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../api'
import { Card, EmptyState, ErrorState } from '../../ui'
import { BASENAME } from '../../lib/base'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { entryPath } from '../incident-reports/lib/spaLinks'
import { claimHasUnsavedChanges, mountClaimRecord, type ClaimPayload } from './client'
import './styles.css'

/*
 * One claim, ported from the classic claim record page (merge report claim-record). The Maestro
 * (action=claimRecord) runs the classic server code and returns the page's JSON; ./client.ts is the
 * classic page script, drawing and wiring it. Access is the classic claims permission: no claims
 * access reads as not found.
 */
export default function ClaimRecordPage({ propertyId, claimId }: { propertyId: string; claimId: string }) {
  const navigate = useNavigate()
  const navRef = useRef(navigate)
  navRef.current = navigate
  const hostRef = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<ClaimPayload | null>(null)
  const [error, setError] = useState<ApiError | Error | null>(null)
  const [version, setVersion] = useState(0)

  const load = useCallback(
    () => maestroGet<ClaimPayload>('claimRecord', { recordId: propertyId, claimId }),
    [propertyId, claimId],
  )

  useEffect(() => {
    let live = true
    load()
      .then(d => {
        if (!live) return
        setData(d)
        setError(null)
      })
      .catch(e => {
        if (live) setError(e as Error)
      })
    return () => {
      live = false
    }
  }, [load, version])

  useEffect(() => {
    const container = hostRef.current
    if (!data || !container) return
    // A fresh element per draw: the classic script wires its host once.
    const el = document.createElement('div')
    container.appendChild(el)
    const dispose = mountClaimRecord(el, data, {
      load,
      reload: () => setVersion(v => v + 1),
      navigate: p => navRef.current(p),
      entryPath: (form, id) => entryPath(propertyId, form, id),
      base: BASENAME,
      classicOrigin: CLASSIC_ORIGIN,
      maestroPost: (action, payload) => maestroPost(action, payload),
    })
    if (data.data && data.data.claimNumber) document.title = `Claim ${data.data.claimNumber}`
    return () => {
      dispose()
      el.remove()
    }
  }, [data, load, propertyId])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!claimHasUnsavedChanges()) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const back = <Link to={`/properties/${encodeURIComponent(propertyId)}`}>Back to the property</Link>

  if (error) {
    const missing = error instanceof ApiError && (error.status === 404 || error.status === 403)
    return (
      <Card>
        {missing ? (
          <EmptyState icon="shield" title="Not available" message={error.message} />
        ) : (
          <ErrorState message={error.message} onRetry={() => setVersion(v => v + 1)} />
        )}
        <p>{back}</p>
      </Card>
    )
  }
  return (
    <div className="clRec-route">
      <p className="clRec-back">{back}</p>
      {!data && (
        <Card>
          <EmptyState icon="list" title="Loading" message="Opening the claim." />
        </Card>
      )}
      <div ref={hostRef} />
    </div>
  )
}
