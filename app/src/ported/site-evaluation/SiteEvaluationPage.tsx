import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, maestroGet, maestroPost } from '../../api'
import { Button, Card, EmptyState, ErrorState, Modal, PageHeader, Pill, Spinner } from '../../ui'
import { blankText, storedNow, staleText, StaleChoices, type StaleValue } from '../../components/useStale'
import { choosable, flatten, loadedValue, questionById, stillUnsaved, toSend, unflatten, withBudget, withStored, type HeaderEdit } from './unsaved'
import { heicToJpeg } from '../../lib/heic'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import {
  REQ_MESSAGES, answerTone, childVisible, labelOf, missingItems, pendingRequirements, responseClass, unansweredCount, variance,
  type AnswerEdit, type Option, type Question, type ReqItem, type Section, type SiteEvalPayload,
} from './rules'
import './styles.css'

/*
 * The Site Evaluation wizard, ported from the classic Site Evaluation edit page (merge report
 * site-audit-merge, version 3 "section by section" and version 2 "All Sections View").
 *
 * Reads: Maestro action=siteEval (the same entries and rules as v3.ts / versionTwo.ts).
 * Writes, in the classic order:
 *   - Previous / Next / section list: classic /b/siteAudits navigateToSection (creates the section's
 *     entries from the template and moves the caller's position), then the page is saved
 *     (Maestro siteEvalSave; the classic page did Save and Refresh), then re-read.
 *   - All Sections View: classic /b/siteAudits createMissingSections, then siteEvalSave viewAll.
 *   - Save / Submit: siteEvalSave (Submit signs the Submit signature last, as the checkbox + Save).
 *     Submit first checks the questions' required photo, comment and action item (classic
 *     sreqAllowLeave); the Maestro refuses it by the same rules.
 *   - Add Photo: Maestro siteEvalUpload (document-upload's code; files under the question).
 *   - Add Action Item: classic /b/notifications getEmails, then /b/propertyAssets createAndNav
 *     form=actionItem with the classic parameters.
 * Unsaved answers survive those re-reads; they are sent with the next save.
 */

const SITE_AUDITS = '/b/siteAudits'

async function classicGet(path: string, params: Record<string, string>): Promise<string> {
  const res = await fetch(`${path}?${new URLSearchParams(params).toString()}`, { credentials: 'same-origin', cache: 'no-store' })
  const text = await res.text()
  if (!res.ok) throw new Error(text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || `HTTP ${res.status}`)
  return text
}

async function siteAuditsCall(action: string, params: Record<string, string>): Promise<{ status?: string; allQuestionsGenerated?: boolean }> {
  const text = await classicGet(SITE_AUDITS, { action, ...params })
  let json: { status?: string; allQuestionsGenerated?: boolean } | null = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  if (!json || json.status !== 'OK') throw new Error(text.replace(/<[^>]*>/g, ' ').trim().slice(0, 200) || 'The section could not be opened.')
  return json
}

async function uploadPhoto(params: Record<string, string>, file: File): Promise<string> {
  const body = new FormData()
  body.append('file', file, file.name)
  let res: Response
  try {
    res = await fetch('/b/faciliqMaestro?' + new URLSearchParams({ action: 'siteEvalUpload', documentType: 'photo', ...params }).toString(), {
      method: 'POST',
      credentials: 'same-origin',
      body,
    })
  } catch {
    return 'could not reach the server.'
  }
  if (res.ok) return ''
  const text = await res.text().catch(() => '')
  try {
    const j = JSON.parse(text)
    return String(j.detail || j.error || text).slice(0, 300)
  } catch {
    return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300) || `failed (${res.status}).`
  }
}

/** A question's text without markup, for the required items dialog. */
function plainText(html: string): string {
  if (!/[<&]/.test(html)) return html
  return (new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/(div|p)>/gi, ' '), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim()
}

const questionDomId = (q: Question) => `se-question-${q.id}`

/** Question text from the template: plain text, or the template's financial-data lines (div / span / br only). */
function QuestionText({ html }: { html: string }) {
  const clean = useMemo(() => {
    if (!/[<&]/.test(html)) return null
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
    const out = document.createElement('div')
    const copy = (from: Node, to: Node) => {
      from.childNodes.forEach(n => {
        if (n.nodeType === Node.TEXT_NODE) to.appendChild(document.createTextNode(n.textContent || ''))
        else if (n.nodeType === Node.ELEMENT_NODE) {
          const tag = (n as Element).tagName.toLowerCase()
          if (tag === 'br') to.appendChild(document.createElement('br'))
          else if (['div', 'span', 'p', 'b', 'strong', 'i', 'em'].includes(tag)) {
            const el = document.createElement(tag === 'p' ? 'div' : tag)
            copy(n, el)
            to.appendChild(el)
          } else copy(n, to)
        }
      })
    }
    copy(doc.body.firstChild as Node, out)
    return out.innerHTML
  }, [html])
  if (clean === null) return <>{html}</>
  return <span className="se-qtext" dangerouslySetInnerHTML={{ __html: clean }} />
}

function classicEntryUrl(d: SiteEvalPayload): string {
  return `${CLASSIC_ORIGIN}/shared/relate/editdatarecord.jsp?_event=edit&_id=${encodeURIComponent(d.propertyId)}&_id2=${encodeURIComponent(d.id)}`
}

interface Ctx {
  data: SiteEvalPayload
  editable: boolean
  edits: Record<string, AnswerEdit>
  setEdit: (q: Question, patch: AnswerEdit) => void
  onPhoto: (q: Question) => void
  /** Classic's red cross on a photo (editable evaluations). */
  onPhotoDelete: (photoId: string) => void
  onActionItem: (q: Question) => void
  busy: boolean
}

function valueOf(ctx: Ctx, q: Question): string {
  const e = ctx.edits[q.id]
  return e && e.answer !== undefined ? e.answer : q.answer
}

function QuestionBlock({ q, level, ctx }: { q: Question; level: number; ctx: Ctx }) {
  const value = valueOf(ctx, q)
  const label = labelOf(q, value)
  const cls = q.input === 'none' ? null : responseClass(label)
  const edit = ctx.edits[q.id] || {}
  const flag = edit.flag !== undefined ? edit.flag : q.flag
  const comments = edit.comments !== undefined ? edit.comments : q.comments
  const missing = missingItems(q, ctx.edits[q.id])
  const name = `se-q-${q.id}`
  const tone = answerTone(label)

  const budget = q.budget
  const actual = edit.actual !== undefined ? edit.actual : budget?.actual ?? null
  const budgetGoal = edit.budgetGoal !== undefined ? edit.budgetGoal : budget?.budgetGoal ?? null
  const pct = edit.percentageVariance !== undefined ? edit.percentageVariance : budget?.variance ?? null
  const setBudget = (patch: { actual?: number | null; budgetGoal?: number | null }) => {
    const a = patch.actual !== undefined ? patch.actual : actual
    const b = patch.budgetGoal !== undefined ? patch.budgetGoal : budgetGoal
    ctx.setEdit(q, { ...patch, percentageVariance: variance(a, b) })
  }
  const num = (s: string) => (s.trim() === '' || !isFinite(Number(s)) ? null : Number(s))

  return (
    <div className={`se-q se-q--l${level}${flag ? ' se-q--flagged' : ''}`}>
      <div className="se-q__head">
        <div className="se-q__title" id={questionDomId(q)} tabIndex={-1}>
          <QuestionText html={q.text} />
          {q.type !== 'commentOnly' && <span className="se-q__pts"> - ({q.weight ?? ''} Pts)</span>}
          {flag && <span className="se-q__flagged"> *FLAGGED*</span>}
        </div>
        {q.tags.length > 0 && <div className="se-q__tags">{q.tags.map(t => <Pill key={t} tone="info">{t}</Pill>)}</div>}
        {q.hint && <div className="se-q__hint">{q.hint}</div>}
      </div>
      <div className="se-q__row">
        {budget && (
          <div className="se-budget">
            <label>Actual
              <input type="number" step="any" disabled={!ctx.editable} value={actual ?? ''} onChange={e => setBudget({ actual: num(e.target.value) })} />
            </label>
            <label>Budget/Goal
              <input type="number" step="any" disabled={!ctx.editable} value={budgetGoal ?? ''} onChange={e => setBudget({ budgetGoal: num(e.target.value) })} />
            </label>
            <div className="se-budget__pct">Percentage Variance: <strong>{pct === null ? 'N/A' : `${pct}%`}</strong></div>
          </div>
        )}
        {q.input === 'radio' && (
          <div className="se-answers" role="radiogroup" aria-label="Answer">
            {q.options.map((o: Option) => {
              const t = answerTone(o.label)
              return (
                <label key={o.value} className={`se-answer${value === o.value ? ' se-answer--on' : ''}${value === o.value && t ? ' se-answer--' + t : ''}`}>
                  <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={!ctx.editable} onChange={() => ctx.setEdit(q, { answer: o.value })} />
                  {o.label}
                </label>
              )
            })}
            {ctx.editable && value && (
              <button type="button" className="se-link" onClick={() => ctx.setEdit(q, { answer: '' })}>Clear</button>
            )}
          </div>
        )}
        {q.input === 'select' && (
          <select className={`se-select${tone ? ' se-answer--' + tone : ''}`} aria-label="Answer" value={value} disabled={!ctx.editable} onChange={e => ctx.setEdit(q, { answer: e.target.value })}>
            <option value="">Select</option>
            {q.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
        {ctx.editable && (
          <label className="se-flag">
            <input type="checkbox" checked={flag} onChange={e => ctx.setEdit(q, { flag: e.target.checked })} /> Flag
          </label>
        )}
        <textarea
          className="se-comments"
          placeholder="Comments"
          rows={3}
          disabled={!ctx.editable}
          value={comments}
          onChange={e => ctx.setEdit(q, { comments: e.target.value })}
          aria-label="Comments"
        />
        <div className="se-q__side">
          {ctx.editable && (
            <div className="se-q__buttons">
              <Button variant="secondary" size="sm" disabled={ctx.busy} onClick={() => ctx.onActionItem(q)}>Add Action Item</Button>
              <Button variant="secondary" size="sm" disabled={ctx.busy} onClick={() => ctx.onPhoto(q)}>Add Photo</Button>
            </div>
          )}
          {q.photos.length === 0 ? (
            <div className="se-hint">No Photos Found</div>
          ) : (
            <div className="se-photos">
              {q.photos.map(p => (
                <div key={p.id} className="se-photo">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" title={p.name}>
                    {p.thumb ? <img src={p.thumb} alt={p.name} loading="lazy" width={144} height={108} /> : p.name}
                  </a>
                  {ctx.editable && (
                    <button type="button" className="se-photo__del" title="Delete photo" aria-label={`Delete photo ${p.name}`} disabled={ctx.busy} onClick={() => ctx.onPhotoDelete(p.id)}>
                      &#x2715;
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {missing.length > 0 && <div className="se-required">{missing.map(m => REQ_MESSAGES[m]).join(' ')}</div>}
      {q.children.map(c => (childVisible(cls, c) ? <QuestionBlock key={c.id} q={c} level={level + 1} ctx={ctx} /> : null))}
    </div>
  )
}

function SectionBlock({ s, level, ctx }: { s: Section; level: number; ctx: Ctx }) {
  return (
    <div className={`se-section se-section--l${level}`}>
      <div className="se-section__head">
        <h3>{s.freeform ? s.header : `${s.header} (${s.correct}/${s.possible})`}</h3>
        {s.subHeader && <div className="se-q__hint">{s.subHeader}</div>}
      </div>
      {s.freeform ? (
        <div className="se-hint">
          This is a freeform section. Its entries open on the classic site:{' '}
          <a href={classicEntryUrl(ctx.data)} target="_blank" rel="noopener noreferrer">open this evaluation in classic</a>.
        </div>
      ) : (
        s.questions.map(q => <QuestionBlock key={q.id} q={q} level={1} ctx={ctx} />)
      )}
      {s.subSections.map(c => <SectionBlock key={c.id} s={c} level={level + 1} ctx={ctx} />)}
    </div>
  )
}

function NavBar({ data, onGo, onAll, busy }: { data: SiteEvalPayload; onGo: (i: number) => void; onAll: () => void; busy: boolean }) {
  const nav = data.nav
  if (!nav) return null
  return (
    <div className="se-nav">
      <Button variant="secondary" disabled={busy || nav.index <= 0} onClick={() => onGo(nav.index - 1)}>Previous</Button>
      <select className="se-select se-nav__list" aria-label="Section" value={nav.index} disabled={busy} onChange={e => onGo(parseInt(e.target.value, 10))}>
        {nav.sections.map(s => <option key={s.index} value={s.index}>{s.index + 1}. {s.header}</option>)}
      </select>
      <span className="se-nav__count">{nav.index + 1} of {nav.total}</span>
      <Button variant="secondary" disabled={busy || nav.index >= nav.total - 1} onClick={() => onGo(nav.index + 1)}>Next</Button>
      <Button variant="secondary" disabled={busy} onClick={onAll}>All Sections View</Button>
    </div>
  )
}

/** /b/siteAudits adds a missing section only while the evaluation is neither submitted nor completed. */
function canOpenSection(data: SiteEvalPayload): boolean {
  return data.canEdit && !data.submitted.signed && !data.complete.signed
}

interface ActionItemDraft {
  q: Question
  desc: string
  users: Array<{ userId: string; fullName: string; email: string }>
  picked: string[]
  groups: string[]
  loading: boolean
  error: string
}

export default function SiteEvaluationPage({ propertyId, entryId }: { propertyId: string; entryId: string }) {
  const [data, setData] = useState<SiteEvalPayload | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [version, setVersion] = useState(0)
  const [edits, setEdits] = useState<Record<string, AnswerEdit>>({})
  const [header, setHeader] = useState<HeaderEdit>({})
  // What the page showed for each value when the user first changed it, by flat key (unsaved.ts).
  const base = useRef<Record<string, unknown>>({})
  const flatRef = useRef<Record<string, unknown>>({})
  flatRef.current = flatten(header, edits)
  const dataRef = useRef<SiteEvalPayload | null>(null)
  dataRef.current = data
  const [stale, setStale] = useState<StaleValue[]>([])
  const staleNow = useRef<Record<string, unknown>>({})
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: ReactNode } | null>(null)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  // Submit held back: a required item in another section, or the questions still missing one.
  const [offPage, setOffPage] = useState(false)
  const [pending, setPending] = useState<Array<{ q: Question; missing: ReqItem[] }>>([])
  const [instructions, setInstructions] = useState(false)
  const [photoFor, setPhotoFor] = useState<Question | null>(null)
  const [photoFiles, setPhotoFiles] = useState<File[]>([])
  const [ai, setAi] = useState<ActionItemDraft | null>(null)
  const autoOpened = useRef(false)
  const creating = useRef(false)
  const asked = useRef('')
  // The section that was asked for and still is not there.
  const [stuck, setStuck] = useState('')

  const reload = useCallback(() => setVersion(v => v + 1), [])
  // Audit Complete: classic signs it from the approvals list (homepage-events decide, "Mark complete").
  // The page offers it only when that list has this evaluation's card for the caller.
  const [completeTarget, setCompleteTarget] = useState<{ url: string; json: boolean; params: Record<string, string> } | null>(null)
  const [confirmComplete, setConfirmComplete] = useState(false)
  const awaiting = !!data && data.submitted.signed && !data.complete.signed
  useEffect(() => {
    setCompleteTarget(null)
    if (!awaiting || !data) return
    let live = true
    const key = 'siteAudit|' + data.propertyId + '|' + data.id + '|'
    maestroGet<{ cards?: Array<{ decide?: { url: string; json: boolean; params: Record<string, string> } }> }>('approval', { type: 'siteAudit' })
      .then(p => {
        const c = (p.cards || []).find(x => x.decide?.params?.key === key)
        if (live && c?.decide) setCompleteTarget(c.decide)
      })
      .catch(() => { /* not an approver: no button */ })
    return () => { live = false }
  }, [awaiting, data])
  const markComplete = async () => {
    if (!completeTarget) return
    setConfirmComplete(false)
    setBusy('Marking complete…')
    setMessage(null)
    try {
      const params: Record<string, string> = { ...completeTarget.params, approve: 'true', notes: '', signed: 'true' }
      const res = await fetch(completeTarget.url, completeTarget.json
        ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(params) }
        : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(params).toString() })
      const j = await res.json().catch(() => ({} as Record<string, unknown>))
      if (!res.ok || j.ok === false || (typeof j.error === 'string' && j.error)) throw new Error(String(j.error || j.message || 'failed (' + res.status + ')'))
      setMessage({ tone: 'ok', text: 'The evaluation is complete.' })
      reload()
    } catch (e) {
      setMessage({ tone: 'err', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    let live = true
    maestroGet<SiteEvalPayload>('siteEval', { recordId: propertyId, entryId })
      .then(d => {
        if (!live) return
        setData(d)
        setError(null)
        document.title = d.title
        if (d.showInstructions && d.instructionUrl && !autoOpened.current) {
          autoOpened.current = true
          setInstructions(true)
        }
      })
      .catch(e => {
        if (live) setError(e as Error)
      })
    return () => {
      live = false
    }
  }, [propertyId, entryId, version])

  // A section the caller has not opened yet: the classic page asks /b/siteAudits to create it. Once per
  // section, and never on a submitted evaluation, which gets no new sections: asking again would loop.
  useEffect(() => {
    if (!data || !data.needsSection || !data.nav || creating.current || !canOpenSection(data)) return
    const key = `${data.id}|${data.nav.index}`
    if (asked.current === key) return setStuck(key)
    asked.current = key
    creating.current = true
    setBusy('Opening the section…')
    siteAuditsCall('navigateToSection', { propertyId, siteAuditId: data.id, targetSectionIndex: String(data.nav.index) })
      .then(() => reload())
      .catch(e => {
        setStuck(key)
        setMessage({ tone: 'err', text: `The section could not be opened: ${(e as Error).message}` })
      })
      .finally(() => {
        creating.current = false
        setBusy('')
      })
  }, [data, propertyId, reload])

  const dirtyCount = Object.keys(edits).length + Object.keys(header).length
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!dirtyCount) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirtyCount])

  /** Keep what the page showed for a value the first time it is edited. */
  const remember = (key: string) => {
    if (key in base.current || !dataRef.current) return
    const v = loadedValue(dataRef.current, key)
    if (v !== undefined) base.current[key] = v
  }
  const putEdits = (flat: Record<string, unknown>) => {
    const u = unflatten(flat)
    setHeader(u.header)
    setEdits(u.edits)
    for (const k of Object.keys(base.current)) if (!(k in flat)) delete base.current[k]
  }
  const editHeader = (patch: HeaderEdit) => {
    Object.keys(patch).forEach(remember)
    setHeader(h => ({ ...h, ...patch }))
  }

  const setEdit = useCallback((q: Question, patch: AnswerEdit) => {
    Object.keys(patch).forEach(k => remember(q.id + '.' + k))
    setEdits(prev => ({ ...prev, [q.id]: { ...(prev[q.id] || {}), ...patch } }))
  }, [])

  const save = useCallback(
    async (extra: { submit?: boolean; viewAll?: boolean } = {}) => {
      const all = flatRef.current
      const { values, seen } = withBudget(toSend(all, base.current), all, base.current, k => (dataRef.current ? loadedValue(dataRef.current, k) : undefined))
      const u = unflatten(values)
      await maestroPost('siteEvalSave', { recordId: propertyId, entryId, values: u.header, answers: u.edits, seen, ...extra })
      // The page holds the saved values at once: an edit made before it is read again starts from them.
      const typed = stillUnsaved(flatRef.current, all)
      setData(d => (d ? withStored(d, values) : d))
      for (const k of Object.keys(typed)) if (k in values) base.current[k] = values[k]
      putEdits(typed)
      setStale([])
    },
    [propertyId, entryId],
  )

  const partName = (key: string): string => {
    const at = key.lastIndexOf('.')
    if (at < 0) return ({ visitDate: 'Date', evaluationMonth: 'Month', siteStaffNames: 'Site staff names', notes: 'Notes' } as Record<string, string>)[key] || key
    const q = data && questionById(data, key.slice(0, at))
    const part = ({ answer: 'Answer', comments: 'Comments', flag: 'Flag', actual: 'Actual', budgetGoal: 'Budget/Goal', percentageVariance: 'Percentage variance' } as Record<string, string>)[key.slice(at + 1)]
    const name = (q && plainText(q.text)) || 'Question'
    return `${name.length > 70 ? name.slice(0, 69).trimEnd() + '…' : name}: ${part}`
  }
  const partText = (key: string, v: unknown): ReactNode => {
    const at = key.lastIndexOf('.')
    const q = at >= 0 && data ? questionById(data, key.slice(0, at)) : null
    if (typeof v === 'boolean') return v ? 'Flagged' : 'Not flagged'
    if (q && key.endsWith('.answer')) return blankText(labelOf(q, String(v ?? '')) || v)
    if (key === 'visitDate') return blankText(String(v ?? '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2/$3/$1'))
    if (key === 'evaluationMonth') return blankText(data?.month?.choices.find(c => c.value === v)?.label ?? v)
    return blankText(v)
  }
  const mineOf = (key: string) => (key in flatRef.current ? flatRef.current[key] : data ? loadedValue(data, key) : undefined)
  const pickStale = (key: string, keepMine: boolean) => {
    const now = staleNow.current[key]
    const at = key.lastIndexOf('.')
    const budget = /\.(actual|budgetGoal)$/.test(key)
    const next = { ...flatRef.current }
    const stored = { ...(keepMine ? {} : { [key]: now }) }
    if (keepMine) {
      next[key] = mineOf(key)
      base.current[key] = now
    } else delete next[key]
    if (budget) {
      // The percentage follows the two numbers as they now stand.
      const id = key.slice(0, at)
      const value = (k: string) => (id + '.' + k === key ? (keepMine ? next[key] : now) : mineOf(id + '.' + k)) as number | null
      next[id + '.percentageVariance'] = variance(value('actual'), value('budgetGoal'))
      base.current[id + '.percentageVariance'] = id + '.percentageVariance' in staleNow.current ? staleNow.current[id + '.percentageVariance'] : base.current[id + '.percentageVariance']
    }
    setData(d => (d ? withStored(d, stored) : d))
    putEdits(next)
    const left = stale.filter(s => s.key !== key)
    setStale(left)
    if (!left.length) setMessage(null)
  }
  /** A refused save: both values of what changed meanwhile, or what a completed evaluation did not take. */
  const refused = (e: unknown): boolean => {
    const now = storedNow(e)
    if (now) {
      staleNow.current = now
      const keys = choosable(now)
      setStale(keys.map(key => ({ key, label: partName(key), mine: partText(key, mineOf(key)), theirs: partText(key, now[key]) })))
      setMessage({ tone: 'err', text: staleText(keys.map(partName)) })
      setTimeout(() => document.querySelector('.se-page .clashes')?.scrollIntoView({ block: 'center' }), 0)
      return true
    }
    if (e instanceof ApiError && e.code === 'COMPLETE') {
      const { values } = toSend(flatRef.current, base.current)
      setMessage({ tone: 'err', text: <>
        <div>{e.message} Your unsaved changes were not saved:</div>
        {Object.keys(values).map(k => <div key={k}>{partName(k)}: {partText(k, values[k])}</div>)}
      </> })
      setStale([])
      putEdits({})
      reload()
      return true
    }
    return false
  }

  const run = async (label: string, fn: () => Promise<void>, done?: string) => {
    setBusy(label)
    setMessage(null)
    try {
      await fn()
      if (done) setMessage({ tone: 'ok', text: done })
      reload()
    } catch (e) {
      if (!refused(e)) setMessage({ tone: 'err', text: (e as Error).message || 'That did not work.' })
    } finally {
      setBusy('')
    }
  }

  const goTo = (index: number) =>
    run('Opening the section…', async () => {
      if (!data) return
      await siteAuditsCall('navigateToSection', { propertyId, siteAuditId: data.id, targetSectionIndex: String(index) })
      await save()
    })

  const viewAll = () =>
    run('Opening every section…', async () => {
      if (!data) return
      await siteAuditsCall('createMissingSections', { propertyId, siteAuditId: data.id })
      await save({ viewAll: true })
    })

  const openActionItem = async (q: Question) => {
    if (!data) return
    const draft: ActionItemDraft = { q, desc: '', users: [], picked: [], groups: [], loading: true, error: '' }
    setAi(draft)
    try {
      const text = await classicGet('/b/notifications', { action: 'getEmails', linkedItemEntryId: data.id, propertyId })
      const users = JSON.parse(text)
      setAi(d => (d && d.q.id === q.id ? { ...d, users: Array.isArray(users) ? users : [], loading: false } : d))
    } catch (e) {
      setAi(d => (d && d.q.id === q.id ? { ...d, loading: false, error: `People could not load: ${(e as Error).message}` } : d))
    }
  }

  const addActionItem = async () => {
    if (!data || !ai) return
    const d = ai
    const assignedUsers = d.users.filter(u => d.picked.includes(String(u.userId)))
    // The classic page's request (addActionItemSwal): version 3 passes the question's parent entry as
    // auditTypeId, version 2 the template; values are encoded once more, as classic does.
    const usp = new URLSearchParams()
    usp.append('action', 'createAndNav')
    usp.append('propertyId', propertyId)
    usp.append('form', 'actionItem')
    usp.append('entryId', data.id)
    usp.append('auditTypeId', data.mode === 'v2' ? data.templateAuditId : d.q.parentEntryId)
    // Which question it answers (a required action item counts by this).
    usp.append('questionId', d.q.id)
    usp.append('dest', encodeURIComponent(window.location.href))
    usp.append('actionItemDesc', encodeURIComponent(d.desc))
    usp.append('assignedUsers', encodeURIComponent(JSON.stringify(assignedUsers)))
    usp.append('actionItemGroups', encodeURIComponent(JSON.stringify(d.groups)))
    setAi(null)
    await run('Adding the action item…', async () => {
      const res = await fetch('/b/propertyAssets?' + usp.toString(), { credentials: 'same-origin', cache: 'no-store' })
      const text = await res.text()
      if (!res.ok || !text.trim()) throw new Error(text.replace(/<[^>]*>/g, ' ').trim().slice(0, 200) || 'The action item was not added.')
    }, 'Action item added.')
  }

  const uploadPhotos = async () => {
    if (!data || !photoFor) return
    const q = photoFor
    const files = photoFiles
    setPhotoFor(null)
    setPhotoFiles([])
    await run('Uploading…', async () => {
      const failed: string[] = []
      for (const f of files) {
        let err: string | null | undefined
        try {
          err = await uploadPhoto({ curPropertyId: propertyId, siteAuditId: data.id, entryId: q.id }, await heicToJpeg(f))
        } catch (e) {
          err = (e as Error).message
        }
        if (err) failed.push(`${f.name}: ${err}`)
      }
      if (failed.length) throw new Error(failed.join(' '))
    }, files.length === 1 ? 'Photo added.' : 'Photos added.')
  }

  const deletePhoto = (photoId: string) => {
    if (!data || !window.confirm('Are you sure you want to delete this photo?')) return
    void run('Deleting…', async () => {
      await maestroPost('siteEvalPhotoDelete', { recordId: propertyId, entryId: data.id, photoId })
    }, 'Photo deleted.')
  }

  const back = <Link to={`/properties/${encodeURIComponent(propertyId)}`}>Back to the property</Link>

  if (error) {
    const missing = error instanceof ApiError && (error.status === 404 || error.status === 403)
    return (
      <>
        <PageHeader title="Site Evaluation" subtitle={back} />
        <Card>
          {missing ? <EmptyState icon="shield" title="Not available" message={error.message} /> : <ErrorState message={error.message} onRetry={reload} />}
        </Card>
      </>
    )
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Site Evaluation" subtitle={back} />
        <Card><EmptyState icon="list" title="Loading" message="Opening the evaluation." /></Card>
      </>
    )
  }

  const editable = data.canEdit && !busy
  const ctx: Ctx = { data, editable, edits, setEdit, onPhoto: q => setPhotoFor(q), onPhotoDelete: id => deletePhoto(id), onActionItem: q => void openActionItem(q), busy: !!busy }
  // Classic's order on Submit: the required items first, then "Are you sure".
  const askSubmit = () => {
    if (data.requiredOffPage) return setOffPage(true)
    const missing = pendingRequirements(data.sections, edits)
    if (missing.length) return setPending(missing)
    setConfirmSubmit(true)
  }
  const goToQuestion = () => {
    const first = pending[0]
    setPending([])
    if (!first) return
    // After the dialog has closed and given focus back to its opener.
    setTimeout(() => {
      const el = document.getElementById(questionDomId(first.q))
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus({ preventScroll: true })
    }, 50)
  }
  const month = data.month || null
  const monthValue = header.evaluationMonth !== undefined ? header.evaluationMonth : month?.value || ''
  const visitDate = header.visitDate !== undefined ? header.visitDate : data.visitDate
  const staff = header.siteStaffNames !== undefined ? header.siteStaffNames : data.siteStaffNames
  const notes = header.notes !== undefined ? header.notes : data.notes
  const unanswered = unansweredCount(data.sections, q => valueOf(ctx, q))
  let body: ReactNode
  if (data.mode === 'v1' && data.sections.length === 0) {
    // Version 1 (the original question list) with no questions: classic shows the header only.
    body = null
  } else if (data.needsSection) {
    // Classic's missingSection.ts.
    const index = data.nav?.index ?? 0
    if (data.submitted.signed || data.complete.signed) body = <div className="se-hint">This section is not on this evaluation.</div>
    else if (!data.canEdit) body = <div className="se-hint">This section has not been added to this evaluation yet.</div>
    else if (stuck !== `${data.id}|${index}`) body = <div className="se-hint"><Spinner size={16} /> Opening the section…</div>
    else body = (
      <div className="se-hint">
        This section has not been added to this evaluation yet.{' '}
        <Button variant="secondary" disabled={!!busy} onClick={() => void goTo(index)}>Add Section</Button>
      </div>
    )
  } else {
    body = data.sections.map(s => <SectionBlock key={s.id} s={s} level={1} ctx={ctx} />)
  }

  return (
    <div className="se-page">
      <PageHeader
        title={data.title}
        subtitle={<>{data.propertyName && <>{data.propertyName} · </>}{back}</>}
        actions={data.instructionUrl ? <Button variant="secondary" onClick={() => setInstructions(true)}>View Instructions</Button> : undefined}
      />
      <Card>
        <dl className="se-meta">
          <div><dt>Report created by</dt><dd>{data.reportCreatedBy || '—'}</dd></div>
          <div><dt>Location</dt><dd>{data.location || '—'}</dd></div>
          <div>
            <dt><label htmlFor="se-visit">Date</label></dt>
            <dd><input id="se-visit" type="date" className="se-input" disabled={!editable} value={visitDate} onChange={e => editHeader({ visitDate: e.target.value })} /></dd>
          </div>
          {month && (
            <div>
              <dt>{data.complete.signed ? 'Month' : <label htmlFor="se-month">Month</label>}</dt>
              <dd>
                {data.complete.signed ? month.text || '—' : (
                  <select id="se-month" className="se-select" disabled={!editable} value={monthValue} onChange={e => editHeader({ evaluationMonth: e.target.value })}>
                    <option value="">No month selected</option>
                    {month.choices.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                )}
              </dd>
            </div>
          )}
          <div className="se-meta__wide">
            <dt><label htmlFor="se-staff">Site staff names</label></dt>
            <dd><textarea id="se-staff" className="se-input" rows={3} disabled={!editable} value={staff} onChange={e => editHeader({ siteStaffNames: e.target.value })} /></dd>
          </div>
          {data.complete.signed && <div className="se-meta__wide"><dt>Notes</dt><dd className="se-pre">{data.notes || 'None'}</dd></div>}
        </dl>
        <div className="se-status">
          {data.complete.signed ? (
            <Pill tone="good">Completed{data.complete.by ? ` by ${data.complete.by}` : ''}{data.complete.at ? `, ${data.complete.at}` : ''}</Pill>
          ) : data.submitted.signed ? (
            <Pill tone="pending">Submitted{data.submitted.by ? ` by ${data.submitted.by}` : ''}{data.submitted.at ? `, ${data.submitted.at}` : ''}; waiting for approval</Pill>
          ) : (
            <Pill tone="neutral">In progress</Pill>
          )}
          {!data.canEdit && !data.complete.signed && <span className="se-hint">View only</span>}
          {completeTarget && <Button size="sm" disabled={!!busy} onClick={() => setConfirmComplete(true)}>Mark complete</Button>}
        </div>
      </Card>

      <Modal open={confirmComplete} title="Mark complete" onClose={() => setConfirmComplete(false)} footer={<><Button variant="secondary" onClick={() => setConfirmComplete(false)}>Cancel</Button><Button onClick={() => void markComplete()}>Mark complete</Button></>}>
        <p>Sign Audit Complete on this evaluation? It can no longer be changed after that.</p>
      </Modal>
      {message && <div className={`se-msg se-msg--${message.tone}`} role={message.tone === 'err' ? 'alert' : 'status'}>{message.text}</div>}
      <StaleChoices values={stale} onPick={pickStale} />
      {busy && <div className="se-msg" role="status"><Spinner size={14} /> {busy}</div>}

      <Card>
        {data.mode === 'v3' && <NavBar data={data} onGo={i => void goTo(i)} onAll={() => void viewAll()} busy={!!busy || !data.canEdit} />}
        <details className="se-ai" open>
          <summary>Incomplete Action Items</summary>
          {data.actionItems.rows.length === 0 ? (
            <div className="se-hint">No Items Found</div>
          ) : (
            <table className="se-table">
              <thead><tr>{data.actionItems.columns.map(c => <th key={c}>{c}</th>)}<th>Edit</th></tr></thead>
              <tbody>
                {data.actionItems.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => <td key={j}>{c}</td>)}
                    <td>{data.actionItems.ids?.[i] ? <Link to={`/properties/${propertyId}/actionItemsForm/${data.actionItems.ids[i]}`}>Edit</Link> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </details>
        {body}
        {data.mode === 'v3' && <NavBar data={data} onGo={i => void goTo(i)} onAll={() => void viewAll()} busy={!!busy || !data.canEdit} />}
      </Card>

      {data.allQuestionsGenerated && !data.complete.signed && (
        <Card title="Complete site evaluation">
          <label className="se-label" htmlFor="se-notes">Notes</label>
          <textarea id="se-notes" className="se-input" rows={4} disabled={!editable} value={notes} onChange={e => editHeader({ notes: e.target.value })} />
          {data.submitted.signed && <p className="se-hint">Submitted{data.submitted.by ? ` by ${data.submitted.by}` : ''}{data.submitted.at ? `, ${data.submitted.at}` : ''}.</p>}
        </Card>
      )}

      {data.canEdit && (
        <div className="se-actions">
          <Button disabled={!!busy} onClick={() => void run('Saving…', () => save(), 'Saved.')}>Save</Button>
          {data.canSubmit && <Button variant="approve" disabled={!!busy} onClick={askSubmit}>Submit</Button>}
          {dirtyCount > 0 && <span className="se-hint">{dirtyCount} unsaved change{dirtyCount === 1 ? '' : 's'}</span>}
        </div>
      )}

      <Modal
        open={offPage}
        title="Submit from All Sections View"
        onClose={() => setOffPage(false)}
        footer={<>
          <Button variant="secondary" onClick={() => setOffPage(false)}>Cancel</Button>
          <Button onClick={() => { setOffPage(false); void viewAll() }}>Open All Sections View</Button>
        </>}
      >
        <p>Some questions in other sections require a photo, comment or action item. All Sections View checks every section before you submit.</p>
      </Modal>

      <Modal
        open={pending.length > 0}
        title="Complete the required items before submitting"
        width={600}
        onClose={() => setPending([])}
        footer={<Button onClick={goToQuestion}>{pending.length === 1 ? 'Go to question' : 'Go to first question'}</Button>}
      >
        <p className="se-reqlead">{pending.length === 1 ? 'This question still needs:' : `These ${pending.length} questions still need:`}</p>
        {pending.map(p => (
          <div key={p.q.id} className="se-reqq">
            <div className="se-reqq__name">{plainText(p.q.text) || 'Question'}</div>
            <ul>{p.missing.map(m => <li key={m}>{REQ_MESSAGES[m]}</li>)}</ul>
          </div>
        ))}
      </Modal>

      <Modal
        open={confirmSubmit}
        title="Are you sure you would like to submit?"
        onClose={() => setConfirmSubmit(false)}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmSubmit(false)}>Cancel</Button>
          <Button onClick={() => { setConfirmSubmit(false); void run('Submitting…', () => save({ submit: true }), 'Submitted.') }}>Submit</Button>
        </>}
      >
        {unanswered > 0 && <p>{unanswered} question{unanswered === 1 ? ' is' : 's are'} on this page without an answer.</p>}
        <p>{data.approvalMode === 'noApproval' ? 'The evaluation is marked complete when it is submitted.' : 'The evaluation goes to its approvers when it is submitted.'}</p>
      </Modal>

      <Modal open={instructions} title="Instructions" width={960} onClose={() => setInstructions(false)}>
        {instructions && data.instructionUrl && (
          <iframe className="se-pdf" title="Instructions" src={`/b/inlinepdf${data.instructionUrl}`} />
        )}
      </Modal>

      <Modal
        open={!!photoFor}
        title="Upload Photos"
        onClose={() => { setPhotoFor(null); setPhotoFiles([]) }}
        footer={<>
          <Button variant="secondary" onClick={() => { setPhotoFor(null); setPhotoFiles([]) }}>Cancel</Button>
          <Button disabled={!photoFiles.length} onClick={() => void uploadPhotos()}>Upload</Button>
        </>}
      >
        <input type="file" multiple accept="image/*,.heic,.HEIC,application/pdf,.pdf" aria-label="Photos" onChange={e => setPhotoFiles(Array.from(e.target.files || []))} />
        {photoFiles.length > 1 && <p className="se-hint">{photoFiles.length} files</p>}
      </Modal>

      <Modal
        open={!!ai}
        title="Add Action Item"
        width={600}
        onClose={() => setAi(null)}
        footer={<>
          <Button variant="secondary" onClick={() => setAi(null)}>Cancel</Button>
          <Button disabled={!ai || ai.loading} onClick={() => void addActionItem()}>Add Action Item</Button>
        </>}
      >
        {ai && (
          <div className="se-aiform">
            <textarea className="se-input" rows={3} placeholder="Description (Optional)" aria-label="Description" value={ai.desc} onChange={e => setAi({ ...ai, desc: e.target.value })} />
            <label className="se-label">Assign to (Optional)</label>
            {ai.loading ? <Spinner size={14} /> : (
              <>
                <div className="se-chips">
                  {ai.picked.map(id => {
                    const u = ai.users.find(x => String(x.userId) === id)
                    return <span key={id} className="se-chip">{u?.fullName || id} <button type="button" aria-label="Remove" onClick={() => setAi({ ...ai, picked: ai.picked.filter(p => p !== id) })}>×</button></span>
                  })}
                </div>
                <select className="se-select" aria-label="Assign to" value="" onChange={e => e.target.value && !ai.picked.includes(e.target.value) && setAi({ ...ai, picked: [...ai.picked, e.target.value] })}>
                  <option value="">-- Select a user --</option>
                  {ai.users.map(u => <option key={u.userId} value={String(u.userId)}>{u.fullName}</option>)}
                </select>
              </>
            )}
            {ai.error && <p className="se-msg se-msg--err">{ai.error}</p>}
            {data.actionItemGroups.length > 0 && (
              <>
                <label className="se-label">Action Item Group (Optional)</label>
                <div className="se-chips">
                  {ai.groups.map(g => <span key={g} className="se-chip">{data.actionItemGroups.find(x => x.value === g)?.label || g} <button type="button" aria-label="Remove" onClick={() => setAi({ ...ai, groups: ai.groups.filter(x => x !== g) })}>×</button></span>)}
                </div>
                <select className="se-select" aria-label="Action Item Group" value="" onChange={e => e.target.value && !ai.groups.includes(e.target.value) && setAi({ ...ai, groups: [...ai.groups, e.target.value] })}>
                  <option value="">-- Select a group --</option>
                  {data.actionItemGroups.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
                </select>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
