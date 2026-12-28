import { useEffect, useRef, useState } from 'react'
import { deleteSubStatus, readSubStatusList, saveSubStatusList, SubStatusError, type SubStatusItem } from '../../lib/subStatus'
import { Button, Card } from '../../ui'
import './settingsLists.css'

/**
 * Property Settings > Project sub statuses (classic project-sub-status-settings): the organization's one
 * list, for every Capex and R&M project. The endpoint allows top level admins only.
 */
export default function SubStatusSettings() {
  const [rows, setRows] = useState<Array<SubStatusItem & { key: string }> | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const added = useRef(0)
  const adopt = (items: SubStatusItem[]) => setRows(items.map(i => ({ ...i, key: i.id })))
  const fail = (e: unknown) => setMsg({ ok: false, text: e instanceof Error ? e.message : 'Request failed.' })

  useEffect(() => {
    readSubStatusList().then(adopt).catch(e => {
      // An organization without sub statuses has nothing to manage.
      if (e instanceof SubStatusError && e.status === 404) setMissing(true)
      else fail(e)
    })
  }, [])

  if (missing) return null

  const edit = (key: string, patch: Partial<SubStatusItem>) => setRows(rs => rs && rs.map(r => (r.key === key ? { ...r, ...patch } : r)))
  const run = async (work: Promise<SubStatusItem[]>, done: string) => {
    setBusy(true)
    setMsg(null)
    try {
      adopt(await work)
      setMsg({ ok: true, text: done })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }
  const remove = (r: SubStatusItem & { key: string }) => {
    if (!r.id) { setRows(rs => rs && rs.filter(x => x.key !== r.key)); return }
    if (window.confirm(`Delete "${r.name}" from the list? Other changes you have not saved are lost.`)) void run(deleteSubStatus(r.id), 'Deleted.')
  }

  return (
    <Card title="Project sub statuses">
      <p className="muted">Shown on every Capex and R&amp;M project, lowest sort order first. An archived sub status can no longer be picked, but stays on the projects that have it.</p>
      {rows && (
        <>
          <table className="dt__table stl-table">
            <thead><tr><th>Name</th><th>Sort order</th><th>Archived</th><th><span className="sr-only">Delete</span></th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.key}>
                  <td><input className="input" aria-label="Name" maxLength={60} value={r.name} onChange={e => edit(r.key, { name: e.target.value })} /></td>
                  <td><input className="input stl-code" aria-label="Sort order" type="number" step={1} value={r.sortOrder ?? ''} onChange={e => edit(r.key, { sortOrder: e.target.value === '' ? null : Number(e.target.value) })} /></td>
                  <td><input aria-label="Archived" type="checkbox" checked={r.archived} onChange={e => edit(r.key, { archived: e.target.checked })} /></td>
                  <td><Button size="sm" variant="danger" disabled={busy || r.inUse} title={r.inUse ? 'In use on a project. Archive it instead.' : undefined} onClick={() => remove(r)}>Delete</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="stl-bar">
            <Button variant="secondary" disabled={busy} onClick={() => setRows([...rows, { key: `new${++added.current}`, id: '', name: '', sortOrder: null, archived: false }])}>Add sub status</Button>
            <Button loading={busy} onClick={() => void run(saveSubStatusList(rows.map(({ id, name, sortOrder, archived }) => ({ id, name, sortOrder, archived }))), 'Saved.')}>Save sub statuses</Button>
          </div>
        </>
      )}
      {msg && <p className={msg.ok ? 'stl-ok' : 'stl-error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
    </Card>
  )
}
