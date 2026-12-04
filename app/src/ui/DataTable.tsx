import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import Icon from '../components/Icon'
import EmptyState from './EmptyState'
import Spinner from './Spinner'

export interface Column<T> {
  /** Unique key; also the default field read from the row. */
  key: string
  header: string
  /** Cell content. Defaults to `String(row[key])`. */
  render?: (row: T) => ReactNode
  /** Value used for sorting and filtering. Defaults to `row[key]`. */
  value?: (row: T) => string | number | null | undefined
  sortable?: boolean
  align?: 'left' | 'right' | 'center'
  width?: number | string
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  onRowClick?: (row: T) => void
  /** Show a text filter above the table. */
  filterable?: boolean
  filterPlaceholder?: string
  emptyTitle?: string
  emptyMessage?: ReactNode
  initialSort?: { key: string; dir: 'asc' | 'desc' }
  /** Accessible name for the table. */
  caption?: string
  /** Max height of the scroll area; the header sticks inside it. Default 70vh. */
  maxHeight?: number | string
}

type SortState = { key: string; dir: 'asc' | 'desc' } | null

function cellValue<T>(col: Column<T>, row: T): string | number | null | undefined {
  if (col.value) return col.value(row)
  const v = (row as Record<string, unknown>)[col.key]
  if (v === null || v === undefined) return v as null | undefined
  return typeof v === 'number' ? v : String(v)
}

function compare(a: string | number | null | undefined, b: string | number | null | undefined): number {
  const aEmpty = a === null || a === undefined || a === ''
  const bEmpty = b === null || b === undefined || b === ''
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1 // empties last
  if (bEmpty) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * Client-side table: sortable headers, a text filter across every column, clickable rows
 * (keyboard reachable), loading and empty states, sticky header.
 */
export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  onRowClick,
  filterable = false,
  filterPlaceholder = 'Filter…',
  emptyTitle = 'Nothing here yet',
  emptyMessage,
  initialSort,
  caption,
  maxHeight = '70vh',
}: DataTableProps<T>) {
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<SortState>(initialSort || null)

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase()
    let out = q
      ? rows.filter(row => columns.some(col => {
          const v = cellValue(col, row)
          return v !== null && v !== undefined && String(v).toLowerCase().includes(q)
        }))
      : rows.slice()
    if (sort) {
      const col = columns.find(c => c.key === sort.key)
      if (col) {
        const factor = sort.dir === 'asc' ? 1 : -1
        out = out.sort((a, b) => {
          const r = compare(cellValue(col, a), cellValue(col, b))
          // Keep empties last in both directions.
          const av = cellValue(col, a); const bv = cellValue(col, b)
          const emptyA = av === null || av === undefined || av === ''
          const emptyB = bv === null || bv === undefined || bv === ''
          return emptyA || emptyB ? r : r * factor
        })
      }
    }
    return out
  }, [rows, columns, filter, sort])

  function toggleSort(key: string) {
    setSort(s => (s && s.key === key ? (s.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' }))
  }

  function onRowKey(e: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (!onRowClick) return
    // A button or link inside the row handles its own keys.
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onRowClick(row)
    }
  }

  return (
    <div className="dt">
      {filterable && (
        <div className="dt__toolbar">
          <label className="dt__filter">
            <Icon name="search" size={16} />
            <span className="sr-only">Filter rows</span>
            <input
              type="search"
              value={filter}
              placeholder={filterPlaceholder}
              onChange={e => setFilter(e.target.value)}
            />
          </label>
          {!loading && (
            <span className="dt__count">
              {visible.length === rows.length ? `${rows.length} rows` : `${visible.length} of ${rows.length}`}
            </span>
          )}
        </div>
      )}

      <div className="dt__scroll" style={{ maxHeight }}>
        <table className="dt__table" aria-busy={loading || undefined}>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map(col => {
                const active = sort?.key === col.key
                const ariaSort = active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : col.sortable ? 'none' : undefined
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    style={{ width: col.width, textAlign: col.align }}
                  >
                    {col.sortable ? (
                      <button type="button" className="dt__sort" onClick={() => toggleSort(col.key)}>
                        {col.header}
                        <span className={`dt__sort-icon${active ? ' is-active' : ''}`}>
                          <Icon name={active && sort!.dir === 'desc' ? 'chevronDown' : 'chevronUp'} size={12} />
                        </span>
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {!loading && visible.map(row => (
              <tr
                key={rowKey(row)}
                className={onRowClick ? 'is-clickable' : undefined}
                onClick={onRowClick ? e => {
                  // Let interactive cell content (buttons, links, inputs) act on its own.
                  if ((e.target as HTMLElement).closest('a, button, input, select, textarea, label')) return
                  onRowClick(row)
                } : undefined}
                onKeyDown={onRowClick ? e => onRowKey(e, row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
              >
                {columns.map(col => (
                  <td key={col.key} style={{ textAlign: col.align }}>
                    {col.render ? col.render(row) : (cellValue(col, row) ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {loading && (
          <div className="dt__state"><Spinner /></div>
        )}
        {!loading && visible.length === 0 && (
          <div className="dt__state">
            {rows.length > 0
              ? <EmptyState title="No matching rows" message="Try a different filter." icon="search" />
              : <EmptyState title={emptyTitle} message={emptyMessage} />}
          </div>
        )}
      </div>
    </div>
  )
}
