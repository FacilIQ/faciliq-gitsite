import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../lib/useMaestro'
import { Button, Card, Modal, Spinner } from '../../ui'
import { EntryEditor } from '../../routes/properties/EntryEditor'
import { mountIncidentClaims } from './claims'
import { mountIncidentWidgets, type IncidentHtml, type PersonForm } from './mount'
import { InSlot } from '../../routes/properties/slots'
import { manifestFor } from '../../lib/manifest'
import '../project-contracting/styles.css'
import './styles.css'

interface WidgetsData extends IncidentHtml {
  errors: string[]
  canEdit: boolean
}

export interface IncidentPanelsProps {
  recordId: string
  entryId: string
  /** Whether the incident editor has unsaved edits. */
  isDirty: () => boolean
  /** A cancelled incident report: + R&M / + CapEx Project and + Add claim are hidden, as classic. */
  cancelled?: boolean
}

const PERSON_LABEL: Record<PersonForm, string> = { individualsInvolved: 'individual', witnesses: 'witness' }

/**
 * Individuals involved, Witnesses, Projects created and Claims on an incident report: the classic
 * widgets (individuals-involved, witnesses, incident-r-m-add; the claims section of
 * incident-report-master-merge), rendered by their own server code in the Maestro (claims by the
 * classic /b/claims) and driven by their ported page scripts. See ./mount.ts and ./claims.ts.
 */
export default function IncidentPanels({ recordId, entryId, isDirty, cancelled = false }: IncidentPanelsProps) {
  const navigate = useNavigate()
  const [data, setData] = useState<WidgetsData | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [person, setPerson] = useState<{ form: PersonForm; entryId: string } | null>(null)
  const [claimsOn, setClaimsOn] = useState(false)
  // Callback refs in state: each host moves between its form row (slot) and the stand-alone card.
  const [indEl, indRef] = useState<HTMLDivElement | null>(null)
  const [witEl, witRef] = useState<HTMLDivElement | null>(null)
  const [projEl, projRef] = useState<HTMLDivElement | null>(null)
  const [claimsEl, claimsRef] = useState<HTMLDivElement | null>(null)
  // With the form's layout known, a widget without a row is one classic hides (no Affected individuals
  // until its box is ticked): its host stays, hidden, because the scripts mount together.
  const laidOut = !!manifestFor('incidentReport')
  const navRef = useRef(navigate)
  navRef.current = navigate
  const dirtyRef = useRef(isDirty)
  dirtyRef.current = isDirty

  useEffect(() => {
    let live = true
    setError(null)
    maestroGet<WidgetsData>('incidentWidgets', { recordId, entryId })
      .then(d => { if (live) setData(d) })
      .catch((e: unknown) => {
        if (live) setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
      })
    return () => { live = false }
  }, [recordId, entryId, attempt])

  useEffect(() => {
    if (!data || !indEl || !witEl || !projEl) return
    return mountIncidentWidgets(
      { individuals: indEl, witnesses: witEl, projects: projEl },
      data,
      {
        canEdit: data.canEdit,
        navigate: p => navRef.current(p),
        openPerson: (form, id) => setPerson({ form, entryId: id }),
        isDirty: () => dirtyRef.current(),
        deletePerson: async (form, id) => {
          await maestroPost('incidentPersonDelete', { recordId, incidentId: entryId, form, entryId: id })
          setAttempt(n => n + 1)
        },
      },
    )
  }, [data, indEl, witEl, projEl, recordId, entryId])

  useEffect(() => {
    if (!claimsEl) return
    return mountIncidentClaims(claimsEl, recordId, entryId, setClaimsOn, p => navRef.current(p))
  }, [recordId, entryId, claimsEl])

  const state = error ? (
    <div className="pc-state" role="alert">
      {error.message} <Button variant="ghost" size="sm" onClick={() => setAttempt(n => n + 1)}>Try again</Button>
    </div>
  ) : !data ? <div className="pc-state"><Spinner /></div> : null

  const closePerson = () => setPerson(null)

  return (
    <>
      <InSlot name="individuals" fallback={laidOut ? <div hidden ref={indRef} /> :
        <Card><section className="fsection" aria-label="Individuals involved"><div className={`iw-root${cancelled ? ' iw-locked' : ''}`}>{state}<div ref={indRef} /></div></section></Card>
      }>
        <div className={`iw-root${cancelled ? ' iw-locked' : ''}`}>{state}<div ref={indRef} /></div>
      </InSlot>
      <InSlot name="witnesses" fallback={laidOut ? <div hidden ref={witRef} /> :
        <Card><section className="fsection" aria-label="Witnesses"><div className={`iw-root${cancelled ? ' iw-locked' : ''}`}>{state}<div ref={witRef} /></div></section></Card>
      }>
        <div className={`iw-root${cancelled ? ' iw-locked' : ''}`}>{state}<div ref={witRef} /></div>
      </InSlot>
      <InSlot name="irProjects" fallback={laidOut ? <div hidden ref={projRef} /> :
        <Card><section className="fsection" aria-label="Projects created"><div className={`iw-root${cancelled ? ' iw-locked' : ''}`}>{state}<div ref={projRef} /></div></section></Card>
      }>
        <div className={`iw-root${cancelled ? ' iw-locked' : ''}`}>{state}<div ref={projRef} /></div>
      </InSlot>
      <InSlot name="claims" fallback={laidOut ? <div hidden ref={claimsRef} /> :
        <div hidden={!claimsOn}><Card><section className="fsection" aria-label="Claims"><div className={`iw-root${cancelled ? ' iw-locked' : ''}`} ref={claimsRef} /></section></Card></div>
      }>
        <div className={`iw-root${cancelled ? ' iw-locked' : ''}`} hidden={!claimsOn} ref={claimsRef} />
      </InSlot>
      <Modal
        open={!!person}
        title={person ? `${person.entryId === 'new' ? 'Add' : data?.canEdit ? 'Edit' : 'View'} ${PERSON_LABEL[person.form]}` : ''}
        onClose={closePerson}
        width={720}
      >
        {person && (
          <EntryEditor
            key={`${person.form}|${person.entryId}`}
            recordId={recordId}
            form={person.form}
            entryId={person.entryId}
            linkEntryId={entryId}
            onCancel={closePerson}
            onSaved={() => {
              closePerson()
              setAttempt(n => n + 1)
            }}
          />
        )}
      </Modal>
    </>
  )
}
