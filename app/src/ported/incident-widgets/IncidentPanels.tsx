import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, maestroGet } from '../../lib/useMaestro'
import { Button, Card, Modal, Spinner } from '../../ui'
import { EntryEditor } from '../../routes/properties/EntryEditor'
import { mountIncidentClaims } from './claims'
import { mountIncidentWidgets, type IncidentHtml, type PersonForm } from './mount'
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
}

const PERSON_LABEL: Record<PersonForm, string> = { individualsInvolved: 'individual', witnesses: 'witness' }

/**
 * Individuals involved, Witnesses, Projects created and Claims on an incident report: the classic
 * widgets (individuals-involved, witnesses, incident-r-m-add; the claims section of
 * incident-report-master-merge), rendered by their own server code in the Maestro (claims by the
 * classic /b/claims) and driven by their ported page scripts. See ./mount.ts and ./claims.ts.
 */
export default function IncidentPanels({ recordId, entryId, isDirty }: IncidentPanelsProps) {
  const navigate = useNavigate()
  const [data, setData] = useState<WidgetsData | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [person, setPerson] = useState<{ form: PersonForm; entryId: string } | null>(null)
  const [claimsOn, setClaimsOn] = useState(false)
  const indRef = useRef<HTMLDivElement>(null)
  const witRef = useRef<HTMLDivElement>(null)
  const projRef = useRef<HTMLDivElement>(null)
  const claimsRef = useRef<HTMLDivElement>(null)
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
    if (!data || !indRef.current || !witRef.current || !projRef.current) return
    return mountIncidentWidgets(
      { individuals: indRef.current, witnesses: witRef.current, projects: projRef.current },
      data,
      {
        canEdit: data.canEdit,
        navigate: p => navRef.current(p),
        openPerson: (form, id) => setPerson({ form, entryId: id }),
        isDirty: () => dirtyRef.current(),
      },
    )
  }, [data])

  useEffect(() => {
    if (!claimsRef.current) return
    return mountIncidentClaims(claimsRef.current, recordId, entryId, setClaimsOn, p => navRef.current(p))
  }, [recordId, entryId])

  const state = error ? (
    <div className="pc-state" role="alert">
      {error.message} <Button variant="ghost" size="sm" onClick={() => setAttempt(n => n + 1)}>Try again</Button>
    </div>
  ) : !data ? <div className="pc-state"><Spinner /></div> : null

  const closePerson = () => setPerson(null)

  return (
    <>
      <Card>
        <section className="fsection" aria-label="Individuals involved">
          <div className="iw-root">{state}<div ref={indRef} /></div>
        </section>
      </Card>
      <Card>
        <section className="fsection" aria-label="Witnesses">
          <div className="iw-root">{state}<div ref={witRef} /></div>
        </section>
      </Card>
      <Card>
        <section className="fsection" aria-label="Projects created">
          <div className="iw-root">{state}<div ref={projRef} /></div>
        </section>
      </Card>
      <div hidden={!claimsOn}>
        <Card>
          <section className="fsection" aria-label="Claims">
            <div className="iw-root" ref={claimsRef} />
          </section>
        </Card>
      </div>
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
