import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CLASSIC_ORIGIN } from '../../lib/classic'
import { classicRecordUrl, openClassic } from '../../ported/contractor-projects/lib/links'
import { safeHref } from '../../lib/safeHref'
import useMaestro from '../../lib/useMaestro'
import { Button, DataTable, DateInput, ErrorState, type Column } from '../../ui'

/*
 * Classic property list tabs the generic forms do not cover: Site Visits, Ops Budget, Contracts >
 * Agreements, EOM > Deposit and EOM > MIMO Graphs (Maestro `recordList`), and the staff contractor
 * Contracts > Agreements (`contractorAgreements`). The Maestro returns the classic list's columns
 * and rows. With `entry` (Site Visits, Ops Budget) the list adds and edits as classic's does: its
 * add button and the Edit pencil open the GitSite entry page. Other lists stay classic: a row opens
 * its classic page in a new tab, and "Add or edit on classic" opens the list's classic page. Lists with a date window (Ops Budget, Deposit, MIMO
 * Graphs) show the window and re-query on Change dates; the window is not saved.
 */

interface ListCell { text: string; href?: string; thumb?: string }
interface ListRow { id: string; cells: ListCell[]; url: string }
export interface RecordListData {
  list: string
  columns: string[]
  rows: ListRow[]
  window?: { from: string; to: string; saved?: boolean }
  classicUrl?: string
  /** The caller may add and edit rows (lists with an entry form). */
  canEdit?: boolean
}

function Cell({ cell }: { cell: ListCell | undefined }) {
  if (!cell) return null
  const href = safeHref(cell.href)
  const thumb = safeHref(cell.thumb)
  if (href && thumb) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="rlist__file" onClick={e => e.stopPropagation()}>
        <img src={thumb} alt={cell.text} className="rlist__thumb" loading="lazy" />
      </a>
    )
  }
  if (href) {
    return <a href={href} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}>{cell.text || 'Open file'}</a>
  }
  return <>{cell.text}</>
}

/** A list whose rows are a property form the GitSite edits. */
export interface ListEntry {
  recordId: string
  form: string
  addLabel: string
  /** A classic createAndNav endpoint that makes the entry (otherwise a new entry page). */
  create?: { path: string; params: Record<string, string> }
  /** Classic's "Select" first column (EOM lists) instead of the Edit pencil. */
  select?: boolean
}

/** One classic list. `action` + `params` pick the Maestro call; `label` names it for screen readers. */
export default function RecordListTab({ action, params, label, noun, entry }: {
  action: 'recordList' | 'contractorAgreements'
  params: Record<string, string>
  label: string
  /** Lower-case plural for the empty state ("site visits"). */
  noun: string
  /** The list's entry form on this property, and classic's add button label. */
  entry?: ListEntry
}) {
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  // Add Site Visit / + Deposit / + Summary: the classic endpoint's createAndNav makes the entry and
  // answers with its page; the GitSite opens that entry here. Other lists open a new entry page.
  const add = async () => {
    if (!entry) return
    if (!entry.create) { navigate(entryPath('new')); return }
    setAdding(true)
    setAddError('')
    try {
      const r = await fetch(`${entry.create.path}?${new URLSearchParams({ action: 'createAndNav', propertyId: entry.recordId, ...entry.create.params })}`, { credentials: 'include', cache: 'no-store' })
      const url = (await r.text()).trim()
      const id = r.ok ? new URL(url, window.location.origin).searchParams.get('_id2') || '' : ''
      if (!id) throw new Error()
      navigate(entryPath(id))
    } catch {
      setAddError(`The ${noun.replace(/s$/, '')} was not created.`)
      setAdding(false)
    }
  }
  const entryPath = (rowId: string) => (entry ? `/properties/${encodeURIComponent(entry.recordId)}/${entry.form}/${encodeURIComponent(rowId)}` : '')
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const query = useMemo(() => (range ? { ...params, from: range.from, to: range.to } : params), [params, range])
  const { data, error, loading, reload } = useMaestro<RecordListData>(action, query)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const win = data?.window
  const shownFrom = from || win?.from || ''
  const shownTo = to || win?.to || ''

  const columns = useMemo<Column<ListRow>[]>(() => {
    const dataCols: Column<ListRow>[] = (data?.columns ?? []).map((header, i) => ({
    key: `c${i}`,
    header,
    sortable: true,
    value: (row: ListRow) => row.cells[i]?.text ?? '',
    render: (row: ListRow) => <Cell cell={row.cells[i]} />,
  }))
  // EOM lists: classic's first column is a "Select" link to the entry.
  const selectCol: Column<ListRow>[] = entry?.select ? [{
    key: 'select',
    header: 'Select',
    sortable: false,
    value: () => '',
    render: (row: ListRow) => <Link to={entryPath(row.id)} onClick={e => e.stopPropagation()}>Select</Link>,
  }] : []
  return selectCol.concat(dataCols).concat(entry && !entry.select && data?.canEdit ? [{
    key: 'edit',
    header: 'Edit',
    sortable: false,
    value: () => '',
    render: (row: ListRow) => (
      <Link to={entryPath(row.id)} title="Edit" className="linkCol" onClick={e => e.stopPropagation()}>
        <img src={`${CLASSIC_ORIGIN}/images/icons/relate-icons/pencil.svg`} className="svg" alt="Edit" />
      </Link>
    ),
  }] : [])
  }, [data?.columns, data?.canEdit, entry])

  if (error) return <div className="tabpad"><ErrorState title={`${label} did not load`} message={error.message} onRetry={reload} /></div>

  const classic = classicRecordUrl(data?.classicUrl)
  const badRange = !!shownFrom && !!shownTo && shownFrom > shownTo

  return (
    <>
      <div className="tabtools tabpad tabpad--tools rlist__tools">
        {win && (
          <form
            className="rlist__window"
            onSubmit={e => {
              e.preventDefault()
              if (shownFrom && shownTo && !badRange) setRange({ from: shownFrom, to: shownTo })
            }}
          >
            <DateInput label="From" value={shownFrom} onChange={setFrom} max={shownTo || undefined} />
            <DateInput label="To" value={shownTo} onChange={setTo} min={shownFrom || undefined} />
            <Button type="submit" size="sm" variant="secondary" disabled={!shownFrom || !shownTo || badRange}>Change dates</Button>
          </form>
        )}
        {entry && data?.canEdit && (
          <Button size="sm" variant="secondary" disabled={adding} onClick={() => void add()}>{entry.addLabel}</Button>
        )}
        {!entry && classic && (
          <a className="btn btn--secondary btn--sm" href={classic} target="_blank" rel="noopener noreferrer">Add or edit on classic</a>
        )}
      </div>
      {addError && <div className="banner banner--bad" role="alert">{addError}</div>}
      <DataTable
        caption={label}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={r => r.id}
        loading={loading}
        filterable
        filterPlaceholder={`Filter ${noun}…`}
        emptyTitle={`No ${noun}`}
        emptyMessage={win ? `None between ${win.from} and ${win.to}.` : `This record has no ${noun} you can see.`}
        onRowClick={r => (entry ? navigate(entryPath(r.id)) : openClassic(classicRecordUrl(r.url)))}
        maxHeight="60vh"
      />
    </>
  )
}
