import { useMemo, useState } from 'react'
import { classicRecordUrl, openClassic } from '../../ported/contractor-projects/lib/links'
import { safeHref } from '../../lib/safeHref'
import useMaestro from '../../lib/useMaestro'
import { Button, DataTable, DateInput, ErrorState, type Column } from '../../ui'

/*
 * Classic property list tabs the generic forms do not cover: Site Visits, Ops Budget, Contracts >
 * Agreements, EOM > Deposit and EOM > MIMO Graphs (Maestro `recordList`), and the staff contractor
 * Contracts > Agreements (`contractorAgreements`). The Maestro returns the classic list's columns
 * and rows. Adds and edits stay classic: a row opens its classic page in a new tab, and "Add on
 * classic" opens the list's classic page. Lists with a date window (Ops Budget, Deposit, MIMO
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

/** One classic list. `action` + `params` pick the Maestro call; `label` names it for screen readers. */
export default function RecordListTab({ action, params, label, noun }: {
  action: 'recordList' | 'contractorAgreements'
  params: Record<string, string>
  label: string
  /** Lower-case plural for the empty state ("site visits"). */
  noun: string
}) {
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const query = useMemo(() => (range ? { ...params, from: range.from, to: range.to } : params), [params, range])
  const { data, error, loading, reload } = useMaestro<RecordListData>(action, query)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const win = data?.window
  const shownFrom = from || win?.from || ''
  const shownTo = to || win?.to || ''

  const columns = useMemo<Column<ListRow>[]>(() => (data?.columns ?? []).map((header, i) => ({
    key: `c${i}`,
    header,
    sortable: true,
    value: (row: ListRow) => row.cells[i]?.text ?? '',
    render: (row: ListRow) => <Cell cell={row.cells[i]} />,
  })), [data?.columns])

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
        {classic && (
          <a className="btn btn--secondary btn--sm" href={classic} target="_blank" rel="noopener noreferrer">Add or edit on classic</a>
        )}
      </div>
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
        onRowClick={r => openClassic(classicRecordUrl(r.url))}
        maxHeight="60vh"
      />
    </>
  )
}
