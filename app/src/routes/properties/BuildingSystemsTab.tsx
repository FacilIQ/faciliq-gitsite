import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useMaestro, { ApiError } from '../../lib/useMaestro'
import { Button, EmptyState, ErrorState, Modal, Spinner, TextInput } from '../../ui'
import { addToBuildingSystems, type AvailableAsset, type BuildingSystemGroup, type BuildingSystemsData } from './buildingSystemsApi'

/*
 * Building systems: the classic property Building Systems page. The property's assets marked
 * "Add to building systems" (and not hidden), grouped by their default asset, with the filled
 * building-system columns and each asset's QR code; + Building system marks more assets. The
 * Maestro builds the list as the classic page does and decides who may add.
 */

/** Rows the picker draws at once; the search narrows the rest (a property can have thousands). */
const PICKER_LIMIT = 300

export default function BuildingSystemsTab({ recordId }: { recordId: string }) {
  const { data, error, loading, reload } = useMaestro<BuildingSystemsData>('buildingSystems', { recordId })
  const [closed, setClosed] = useState<Set<string>>(() => new Set())
  const [picking, setPicking] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeWarn, setNoticeWarn] = useState(false)

  if (loading && !data) return <div className="tabpad"><div className="dt__state"><Spinner /></div></div>
  if (error) return <div className="tabpad"><ErrorState title="Building systems did not load" message={error.message} onRetry={reload} /></div>
  if (!data) return null

  const toggle = (name: string) => {
    const next = new Set(closed)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    setClosed(next)
  }

  return (
    <div className="tabpad assets bsys">
      <div className="assets__bar">
        <div className="assets__facts">
          <span><span className="assets__label">Systems</span> {data.groups.length}</span>
        </div>
        <div className="assets__tools">
          {data.groups.length > 0 && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setClosed(new Set())}>Expand all</Button>
              <Button size="sm" variant="ghost" onClick={() => setClosed(new Set(data.groups.map(g => g.name)))}>Collapse all</Button>
            </>
          )}
          {data.canManage && (
            <Button size="sm" variant="secondary" disabled={data.available.length === 0} onClick={() => { setNotice(''); setPicking(true) }}>
              + Building system
            </Button>
          )}
        </div>
      </div>

      {notice && <div className={`banner ${noticeWarn ? 'banner--warn' : 'banner--good'}`} role="status">{notice}</div>}

      {data.groups.length === 0 ? (
        <EmptyState icon="building" title="No building systems selected" message={data.canManage ? 'Use + Building system to add assets to this property\'s building systems.' : 'This property has no building systems yet.'} />
      ) : data.groups.map(g => (
        <section key={g.name} className="assets__group">
          <div className="assets__grouphead">
            <button type="button" className="assets__toggle" aria-expanded={!closed.has(g.name)} onClick={() => toggle(g.name)}>
              <span className="assets__caret" aria-hidden="true" />{g.name}
              <span className="assets__count">{g.rows.length}</span>
            </button>
          </div>
          {!closed.has(g.name) && <GroupTable group={g} recordId={recordId} />}
        </section>
      ))}

      {picking && (
        <PickerDialog
          recordId={recordId}
          available={data.available}
          onClose={() => setPicking(false)}
          onDone={(count, partial) => {
            setPicking(false)
            setNotice(partial || (count === 1 ? '1 asset added to building systems.' : `${count} assets added to building systems.`))
            setNoticeWarn(!!partial)
            reload()
          }}
        />
      )}
    </div>
  )
}

function GroupTable({ group, recordId }: { group: BuildingSystemGroup; recordId: string }) {
  return (
    <div className="bsys__scroll">
      <table className="bsys__table">
        <thead>
          <tr>{group.columns.map(c => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        <tbody>
          {group.rows.map(r => (
            <tr key={r.assetId}>
              {group.columns.map(c => (
                <td key={c} className={c === 'QR Code' ? 'bsys__qr' : undefined}>
                  {c === 'Name' ? (
                    <Link to={`/properties/${encodeURIComponent(recordId)}/assets/${encodeURIComponent(r.assetId)}`}>{r.cells.Name}</Link>
                  ) : c === 'QR Code' ? (
                    /^https:\/\//.test(r.qr.image)
                      ? <a href={r.qr.target} target="_blank" rel="noopener noreferrer"><img src={r.qr.image} alt={`QR code for ${r.cells.Name}`} loading="lazy" width={96} height={96} /></a>
                      : null
                  ) : (r.cells[c] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PickerDialog({ recordId, available, onClose, onDone }: {
  recordId: string
  available: AvailableAsset[]
  onClose: () => void
  /** `partial`: some assets were added and some not (the picker does not resend). */
  onDone: (count: number, partial?: string) => void
}) {
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  // Classic search: name, section or location contains the text (any case).
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return available
    return available.filter(a => a.name.toLowerCase().includes(q) || a.section.toLowerCase().includes(q) || a.location.toLowerCase().includes(q))
  }, [available, query])
  const shown = matches.slice(0, PICKER_LIMIT)

  const flip = (id: string) => {
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }

  async function add() {
    if (picked.size === 0) {
      setErr('Please select at least one asset.')
      return
    }
    setBusy(true)
    setErr('')
    try {
      const res = await addToBuildingSystems(recordId, [...picked])
      onDone(res.added.length)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'PARTIAL') return onDone(Array.isArray(e.data.added) ? e.data.added.length : 0, e.message)
      setErr(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Add asset to building system"
      width={720}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={picked.size === 0} onClick={add}>{picked.size > 0 ? `Add selected (${picked.size})` : 'Add selected'}</Button>
        </>
      }
    >
      {err && <p className="banner banner--alert" role="alert">{err}</p>}
      <TextInput label="Search" type="search" value={query} onChange={setQuery} placeholder="Search by name, section, or location…" />
      <p className="assets__sub" aria-live="polite">
        {matches.length > PICKER_LIMIT
          ? `Showing ${PICKER_LIMIT} of ${matches.length} assets. Search to narrow the list.`
          : `${matches.length} ${matches.length === 1 ? 'asset' : 'assets'}`}
        {picked.size > 0 && ` · ${picked.size} selected`}
      </p>
      <div className="assets__pick">
        <table className="assets__picktable">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Select</span></th>
              <th scope="col">Name</th>
              <th scope="col">Section</th>
              <th scope="col">Location</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(a => (
              <tr key={a.id} className={picked.has(a.id) ? 'is-picked' : undefined} onClick={() => flip(a.id)}>
                <td>
                  <input type="checkbox" checked={picked.has(a.id)} onChange={() => flip(a.id)} onClick={e => e.stopPropagation()} aria-label={`${a.name}, ${a.section}, ${a.location}`} />
                </td>
                <td><strong>{a.name}</strong></td>
                <td>{a.section}</td>
                <td>{a.location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  )
}
