import { useEffect, useId, useState } from 'react'
import { readSubStatus, setSubStatus, SubStatusError, type ProjectSubStatus } from '../../lib/subStatus'

/**
 * The Sub status row under a project's Status (classic project-sub-status-field): a dropdown for users
 * with "Edit project sub status", text for other staff who can view the project. It saves on its own,
 * not with the form. No row, label included, until the endpoint says this user may see it.
 */
export default function SubStatusRow({ projectId, onChanged }: { projectId: string; onChanged: () => void }) {
  const id = useId()
  const [view, setView] = useState<ProjectSubStatus | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    setView(null)
    setError('')
    readSubStatus(projectId)
      .then(v => { if (live) setView(v) })
      // 401 / 403: not this viewer's to see. 404: an organization without sub statuses.
      .catch((e: Error) => { if (live && !(e instanceof SubStatusError && [401, 403, 404].includes(e.status))) setError(e.message) })
    return () => { live = false }
  }, [projectId])

  if (!view && !error) return null

  const current = view?.current ?? null
  const label = (o: { name: string; archived?: boolean }) => o.name + (o.archived ? ' (archived)' : '')
  const change = async (next: string) => {
    setSaving(true)
    setError('')
    try {
      await setSubStatus(projectId, next)
      setView(await readSubStatus(projectId))
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The sub status was not saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <tr className="rform__row rform__row--d0" data-key="subStatus">
      <td className="rform__label">{view?.canEdit ? <label htmlFor={id}>Sub status</label> : <span className="rform__lbl">Sub status</span>}</td>
      <td className="rform__help" />
      <td className="rform__req" />
      <td className="rform__val">
        {view?.canEdit ? (
          <select id={id} className="rform__select" value={current?.id ?? ''} disabled={saving} onChange={e => void change(e.target.value)}>
            <option value="">None</option>
            {/* An archived value is not offered again, but the project keeps it until someone changes it. */}
            {current?.archived && <option value={current.id}>{label(current)}</option>}
            {view.options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        ) : view && <div className="rform__static">{current ? label(current) : 'None'}</div>}
        {error && <div className="rform__err" role="alert">{error}</div>}
      </td>
    </tr>
  )
}
