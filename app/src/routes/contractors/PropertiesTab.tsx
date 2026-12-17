import { useCallback, useEffect, useMemo, useState } from 'react'
import { blankText, useStale } from '../../components/useStale'
import { ApiError } from '../../lib/useMaestro'
import { Button, Card, Checkbox, ErrorState, Spinner } from '../../ui'
import { confirmReview, getDocs, getInfoForm, saveInfo, type ContractorDocs, type InfoForm } from './staffApi'

/*
 * Selected Properties on a contractor, for staff: the classic Vendor/Contractor Info picker (search
 * every property, tick to select; a National vendor keeps its picks but the picker is off) and the
 * staff property review from the vendor packet (tick the reviewed properties, Confirm review).
 * The picker saves through the Maestro (contractorInfoSave, selProperties only); the review posts
 * to /b/reviewPropertyToggle as the classic page does.
 */

const asIds = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])

export default function PropertiesTab({ contractorId }: { contractorId: string }) {
  const [form, setForm] = useState<InfoForm | null>(null)
  const [docs, setDocs] = useState<ContractorDocs | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [q, setQ] = useState('')
  const stale = useStale()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'good' | 'alert'; text: string } | null>(null)
  const [reviewed, setReviewed] = useState<string[]>([])

  const load = useCallback(() => {
    Promise.all([getInfoForm(contractorId), getDocs(contractorId)])
      .then(([f, d]) => {
        setForm(f)
        setDocs(d)
        setPicked(asIds(f.entry.fields.selProperties?.value))
        setReviewed(d.review.reviewed)
        setError('')
      })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [contractorId])
  useEffect(load, [load])

  const byId = useMemo(() => new Map((form?.properties || []).map(p => [p.value, p])), [form])

  if (error && !form) return <div className="tabpad"><ErrorState title="Selected Properties did not load" message={error} onRetry={load} /></div>
  if (!form || !docs) return <div className="tabpad"><div className="dt__state"><Spinner /></div></div>

  const stored = asIds(form.entry.fields.selProperties?.value)
  const national = form.entry.fields.nationalVendor?.value === true
  const canPick = !!form.entry.fields.selProperties?.writable && form.editKeys.includes('selProperties')
  const name = (id: string) => byId.get(id)?.label || id
  const needle = q.trim().toLowerCase()
  const shown = form.properties
    .filter(p => !needle || p.label.toLowerCase().includes(needle) || p.number.toLowerCase().includes(needle))
    .sort((a, b) => Number(picked.includes(b.value)) - Number(picked.includes(a.value)))
  const dirty = JSON.stringify([...picked].sort()) !== JSON.stringify([...stored].sort())

  const savePicks = async () => {
    setBusy(true)
    setNotice(null)
    try {
      const f = await saveInfo(contractorId, { selProperties: picked }, stale.seen({ selProperties: stored }))
      stale.reset()
      setForm(f)
      setPicked(asIds(f.entry.fields.selProperties?.value))
      setEditing(false)
      setNotice({ tone: 'good', text: 'Selected Properties saved.' })
      setDocs(await getDocs(contractorId))
    } catch (e) {
      const names = (ids: string[]) => blankText(ids.map(name).join(', '))
      const changed = stale.caught(e, (_key, now) => ({ label: 'Selected Properties', mine: names(picked), theirs: names(asIds(now)), use: () => setPicked(asIds(now)) }))
      setNotice({ tone: 'alert', text: changed || (e instanceof ApiError ? e.message : String(e)) })
    } finally {
      setBusy(false)
    }
  }

  const saveReview = async () => {
    setBusy(true)
    setNotice(null)
    try {
      await confirmReview(docs.vciEntryId, reviewed)
      const d = await getDocs(contractorId)
      setDocs(d)
      setReviewed(d.review.reviewed)
      setNotice({ tone: 'good', text: 'Review saved.' })
    } catch (e) {
      setNotice({ tone: 'alert', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  const review = docs.review
  const reviewDirty = JSON.stringify([...reviewed].sort()) !== JSON.stringify([...review.reviewed].sort())

  return (
    <div className="tabpad cprops">
      {notice && <div className={`banner banner--${notice.tone}`} role={notice.tone === 'alert' ? 'alert' : 'status'}>{notice.text}</div>}
      {stale.choices(() => setNotice(null))}
      <Card
        title="Selected Properties"
        actions={canPick && !editing ? <Button size="sm" variant="secondary" onClick={() => { stale.reset(); setEditing(true); setPicked(stored) }} disabled={national}>Edit</Button> : undefined}
      >
        {national && (
          <p className="banner banner--info" role="status">National vendor: this contractor covers every property. The picks below are kept, and the picker is off while National vendor is ticked.</p>
        )}
        {!editing ? (
          stored.length === 0
            ? <p className="muted">No properties selected.</p>
            : <ul className="cprops__chips">{stored.map(id => <li key={id}>{name(id)}</li>)}</ul>
        ) : (
          <div className="cprops__picker">
            <input className="input" type="search" placeholder="Search by property name or number" aria-label="Search properties" value={q} onChange={e => setQ(e.target.value)} />
            <p className="muted">{picked.length} selected</p>
            <div className="cprops__list">
              {shown.slice(0, 300).map(p => (
                <Checkbox
                  key={p.value}
                  label={p.number && p.number !== p.label ? `${p.label} (${p.number})` : p.label}
                  checked={picked.includes(p.value)}
                  onChange={on => setPicked(cur => (on ? [...cur, p.value] : cur.filter(x => x !== p.value)))}
                />
              ))}
              {shown.length > 300 && <p className="muted">{shown.length - 300} more: search to find them.</p>}
            </div>
            <div className="formactions">
              <Button loading={busy} disabled={!dirty} onClick={savePicks}>Save</Button>
              <Button variant="secondary" onClick={() => { stale.reset(); setEditing(false); setPicked(stored) }} disabled={busy}>Cancel</Button>
            </div>
          </div>
        )}
      </Card>
      {!review.national && review.pool.length > 0 && (
        <Card title="Property review">
          <p className="muted">Tick the properties this contractor's documentation has been reviewed for, then Confirm review.</p>
          {review.canReview ? (
            <>
              {review.pool.map(p => (
                <Checkbox
                  key={p.id}
                  label={p.name}
                  checked={reviewed.includes(p.id)}
                  onChange={on => setReviewed(cur => (on ? [...cur, p.id] : cur.filter(x => x !== p.id)))}
                />
              ))}
              <div className="formactions">
                <Button loading={busy} disabled={!reviewDirty} onClick={saveReview}>Confirm review</Button>
              </div>
            </>
          ) : (
            <ul className="cprops__review">
              {review.pool.map(p => <li key={p.id}>{p.name}{review.reviewed.includes(p.id) ? ' (reviewed)' : ' (under review)'}</li>)}
            </ul>
          )}
        </Card>
      )}
    </div>
  )
}
