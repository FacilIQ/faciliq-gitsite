import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { Button, Card, Spinner } from '../../ui'
import { mountPanels, type PanelHtml } from './mount'
import { manifestFor } from '../../lib/manifest'
import { InSlot } from '../../routes/properties/slots'
import './styles.css'

interface PanelsData extends PanelHtml {
  errors: string[]
}

export interface ProjectPanelsProps {
  recordId: string
  form: 'projects' | 'maintenanceReq'
  entryId: string
  /** Whether the entry editor has unsaved edits (the classic "discard?" gates ask). */
  isDirty: () => boolean
  /** Bumped by the page after any panel's write: read again (the classic page reloaded whole). */
  revision?: number
  /** After a write: the entry's status and amounts may have changed. */
  onChanged?: () => void
  /** Shown between the invoices and the Complete / Cancel buttons (the entry's notes and documents). */
  children?: ReactNode
}

const hasButtons = (html: string) => /id="(completeProjectButton|cancelProjectButton)"/.test(html)

/**
 * Change Orders, Invoices and Complete / Cancel on a CapEx project or an R&M item: the classic
 * widgets (contractor-change-orders, global-invoices, project-complete-cancel-button), rendered by
 * their own server code in the Maestro and driven by their own page scripts. See ./mount.ts.
 * Complete / Cancel stays at the bottom, as on the classic page.
 */
export default function ProjectPanels({ recordId, form, entryId, revision, isDirty, onChanged, children }: ProjectPanelsProps) {
  const navigate = useNavigate()
  const navRef = useRef(navigate)
  navRef.current = navigate
  const [data, setData] = useState<PanelsData | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  // With the form's layout known, a panel without a row is one classic hides for this status (no
  // Invoices before approval): its host stays, hidden, because the scripts mount together.
  const laidOut = !!manifestFor(form)
  // Callback refs held in state: the hosts move between the form's rows and the fallback cards
  // (the editor re-renders after a write), and the widgets mount again into the new ones.
  const [coEl, coRef] = useState<HTMLDivElement | null>(null)
  const [invEl, invRef] = useState<HTMLDivElement | null>(null)
  const [ccEl, ccRef] = useState<HTMLDivElement | null>(null)
  const changedRef = useRef(onChanged)
  changedRef.current = onChanged
  const dirtyRef = useRef(isDirty)
  dirtyRef.current = isDirty

  useEffect(() => {
    let live = true
    setError(null)
    maestroGet<PanelsData>('projectPanels', { recordId, form, entryId })
      .then(d => { if (live) setData(d) })
      .catch((e: unknown) => {
        if (live) setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
      })
    return () => { live = false }
  }, [recordId, form, entryId, attempt, revision])

  useEffect(() => {
    if (!data || !coEl || !invEl || !ccEl) return
    return mountPanels(
      { changeOrders: coEl, invoices: invEl, completeCancel: ccEl },
      data,
      {
        isDirty: () => dirtyRef.current(),
        recordId,
        entryId,
        openEntry: (pid, eid) => navRef.current(`/properties/${encodeURIComponent(pid)}/${form}/${encodeURIComponent(eid)}`),
        // The page bumps `revision` for every panel and the entry; with no page, read this panel again.
        reload: () => {
          if (changedRef.current) changedRef.current()
          else setAttempt(n => n + 1)
        },
        // Classic saved the project when the invoice form closed (Force Edit + Save and Refresh),
        // so the project post-save recomputed Final cost.
        resave: () => {
          const reread = () => {
            if (changedRef.current) changedRef.current()
            else setAttempt(n => n + 1)
          }
          maestroPost('projectResave', { recordId, form, entryId }).then(reread, (e: unknown) => {
            console.warn('project save after invoice failed', e)
            reread()
          })
        },
      },
    )
  }, [data, coEl, invEl, ccEl])

  const state = error ? (
    <div className="pc-state" role="alert">
      {error.message} <Button variant="ghost" size="sm" onClick={() => setAttempt(n => n + 1)}>Try again</Button>
    </div>
  ) : !data ? <div className="pc-state"><Spinner /></div> : null

  return (
    <>
      <InSlot name="changeOrders" fallback={laidOut ? <div hidden ref={coRef} /> :
        <Card>
          <section className="fsection" aria-label="Change orders">
            <h3 className="fsection__title">Change orders</h3>
            <div className="pp-root">{state}<div ref={coRef} /></div>
          </section>
        </Card>
      }>
        <div className="pp-root pp-root--form">{state}<div ref={coRef} /></div>
      </InSlot>
      <InSlot name="invoices" fallback={laidOut ? <div hidden ref={invRef} /> :
        <Card>
          <section className="fsection" aria-label="Invoices">
            <h3 className="fsection__title">Invoices</h3>
            <div className="pp-root">{state}<div ref={invRef} /></div>
          </section>
        </Card>
      }>
        <div className="pp-root pp-root--form">{state}<div ref={invRef} /></div>
      </InSlot>
      {children}
      <InSlot name="completeCancel" fallback={laidOut ? <div hidden ref={ccRef} /> :
        <div className="pp-root" hidden={!data || !hasButtons(data.completeCancel)}>
          <Card>
            <div className="ppCompleteCancel" ref={ccRef} />
          </Card>
        </div>
      }>
        <div className="pp-root pp-root--form" hidden={!data || !hasButtons(data.completeCancel)}>
          <div className="ppCompleteCancel" ref={ccRef} />
        </div>
      </InSlot>
    </>
  )
}
