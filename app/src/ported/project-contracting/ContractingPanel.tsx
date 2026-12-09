import { useEffect, useRef, useState } from 'react'
import { ApiError, maestroGet } from '../../lib/useMaestro'
import { Button, Spinner } from '../../ui'
import { mountContracting } from './mount'
import './styles.css'

interface ContractingData {
  html: string
  canEdit: boolean
}

export interface ContractingPanelProps {
  recordId: string
  form: 'projects' | 'maintenanceReq'
  entryId: string
  /** Bumped by the page after any panel's write: read again (the classic page reloaded whole). */
  revision?: number
  /** After a write (the classic page reloaded): the entry's status and amounts may have changed. */
  onChanged?: () => void
  /** Drawn inside the form's row (the widget's own headers only). */
  bare?: boolean
}

/**
 * RFPs / Contracts and Assignments on a CapEx project or an R&M item: the classic contracting
 * widget (contract-project-capex-merge / -rm-merge), rendered by its own server code in the Maestro
 * and driven by its own page script. See ./mount.ts.
 */
export default function ContractingPanel({ recordId, form, entryId, revision, onChanged, bare }: ContractingPanelProps) {
  const [data, setData] = useState<ContractingData | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  // A callback ref in state: the host moves between the form's row and the stand-alone card.
  const [host, hostRef] = useState<HTMLDivElement | null>(null)
  const changedRef = useRef(onChanged)
  changedRef.current = onChanged

  useEffect(() => {
    let live = true
    setError(null)
    maestroGet<ContractingData>('projectContracting', { recordId, form, entryId })
      .then(d => { if (live) setData(d) })
      .catch((e: unknown) => {
        if (live) setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
      })
    return () => { live = false }
  }, [recordId, form, entryId, attempt, revision])

  useEffect(() => {
    if (!host || !data) return
    return mountContracting(host, data.html, {
      form,
      // The page bumps `revision` for every panel and the entry; with no page, read this panel again.
      reload: () => {
        if (changedRef.current) changedRef.current()
        else setAttempt(n => n + 1)
      },
    })
  }, [data, form, host])

  return (
    <section className="fsection" aria-label="Contracting">
      {!bare && <h3 className="fsection__title">Contracting</h3>}
      <div id="ap-root" data-app="contracting">
        {error && (
          <div className="pc-state" role="alert">
            {error.message} <Button variant="ghost" size="sm" onClick={() => setAttempt(n => n + 1)}>Try again</Button>
          </div>
        )}
        {!data && !error && <div className="pc-state"><Spinner /></div>}
        <div ref={hostRef} />
      </div>
    </section>
  )
}
