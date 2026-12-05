/** @jsxImportSource preact */
import { ArrowDown, ArrowUp, MessageSquare } from "lucide-preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import type { ActionItem, ColumnKey, Sort, SortKey } from "../types";
import { COLUMNS, STATUS_OPTIONS } from "../lib/filterOptions";
import {
  agingShort,
  formatDateTime,
  formatDuration,
  itemTime,
  summarize,
  type RowGroup,
} from "../lib/actionItemsView";
import { itemLink, openItemLink } from "../lib/spaLinks";

interface ItemsTableProps {
  groups: RowGroup[];
  hidden: ColumnKey[];
  sort: Sort;
  onSort: (key: SortKey) => void;
  agingHours: number;
  now: Date;
  onViewNotes: (item: ActionItem) => void;
}

function cell(item: ActionItem, key: ColumnKey, agingHours: number, now: Date, onViewNotes: (item: ActionItem) => void) {
  switch (key) {
    case "ticket":
      if (!item.ticket) return EMPTY();
    {
      // GitSite port: SPA entry route (plain clicks go through the router), else the classic page in a new tab.
      const link = itemLink(item.url);
      if (!link) return <span class="air-ticket">{item.ticket}</span>;
      return link.spa ? (
        <a class="air-ticket" href={link.href}>
          {item.ticket}
        </a>
      ) : (
        <a class="air-ticket" href={link.href} target="_blank" rel="noopener noreferrer">
          {item.ticket}
        </a>
      );
    }
    case "title":
      return item.title ? <strong class="air-truncate air-truncate--strong" title={item.title}>{item.title}</strong> : EMPTY();
    case "notes":
      // No notes: plain text, nothing to open.
      if (!item.notesCount) return <span class="air-notes-none">No notes</span>;
      return (
        <button type="button" class="air-notes-btn" aria-haspopup="dialog" onClick={() => onViewNotes(item)}>
          <MessageSquare size={14} strokeWidth={2} aria-hidden={true} />
          View Notes ( {item.notesCount} )
        </button>
      );
    case "created":
      return formatDateTime(item.createdAt);
    case "completed":
      return item.completedAt ? formatDateTime(item.completedAt) : EMPTY();
    case "completedBy":
      return text(item.completedBy);
    case "status":
      return (
        <span class={`air-status air-status--${item.status}`}>
          {STATUS_OPTIONS.find((o) => o.value === item.status)?.label ?? item.status}
        </span>
      );
    case "time": {
      const time = itemTime(item, agingHours, now);
      return (
        <span class={"air-time" + (time.flag ? " air-time--over" : "")}>
          {time.label}
          {time.flag ? <span class="air-time__flag">{time.flag}</span> : null}
        </span>
      );
    }
    default:
      return text(item[key]);
  }
}

const EMPTY = () => <span class="air-empty-cell">—</span>;

/** One line, cut with an ellipsis; blank shows a dash. Same as Project Reports cells. */
function text(value: string) {
  const trimmed = value?.trim();
  if (!trimmed) return EMPTY();
  return (
    <span class="air-truncate" title={trimmed}>
      {trimmed}
    </span>
  );
}

function GroupHeader({
  group,
  colSpan,
  agingHours,
  now,
}: {
  group: RowGroup;
  colSpan: number;
  agingHours: number;
  now: Date;
}) {
  const s = summarize(group.items, agingHours, now);
  return (
    <tr class="air-group-row">
      <th colSpan={colSpan} scope="rowgroup">
        {/* Sticky so the group summary stays in view while the table scrolls sideways. */}
        <div class="air-group-row__inner">
          <span class="air-group-row__name">{group.label}</span>
          <span>
            {s.total} {s.total === 1 ? "item" : "items"}
          </span>
          <span class="air-tone-warn">{s.open} open</span>
          <span class="air-tone-ok">{s.completed} completed</span>
          {s.openOverAging ? (
            <span class="air-tone-danger">
              {s.openOverAging} open &gt; {agingShort(agingHours)}
            </span>
          ) : null}
          <span class="air-muted">Avg time to resolve: {formatDuration(s.avgResolveMs)}
            {s.maxResolveMs !== null ? ` · Longest: ${formatDuration(s.maxResolveMs)}` : ""}</span>
        </div>
      </th>
    </tr>
  );
}

export function ItemsTable({
  groups,
  hidden,
  sort,
  onSort,
  agingHours,
  now,
  onViewNotes,
}: ItemsTableProps) {
  const columns = COLUMNS.filter((column) => !hidden.includes(column.key));
  const empty = groups.every((group) => group.items.length === 0);
  const wrapRef = useRef<HTMLDivElement>(null);

  // The box is as tall as the header plus the first 10 item rows (group rows above them included); the rest scroll.
  const fitTenRows = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const tenth = wrap.querySelectorAll("tbody tr:not(.air-group-row)")[9];
    if (!tenth) {
      wrap.style.maxHeight = "";
      return;
    }
    const table = wrap.firstElementChild as HTMLElement;
    const frame = wrap.offsetHeight - wrap.clientHeight; // borders plus a horizontal scrollbar
    wrap.style.maxHeight = `${Math.ceil(tenth.getBoundingClientRect().bottom - table.getBoundingClientRect().top + frame)}px`;
  };
  useLayoutEffect(fitTenRows);
  useEffect(() => {
    // Re-fit when rows rewrap without a render (window resize, the shell's side menu collapsing).
    const table = wrapRef.current?.firstElementChild;
    if (!table || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => fitTenRows());
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  // Called twice, not reused as one vnode: the same row is the header and, below the rows, the footer.
  const headerRow = () => (
    <tr>
      {columns.map((column) => {
        const sortKey: SortKey = column.key;
        const active = sort.key === sortKey;
        return (
          <th
            key={column.key}
            scope="col"
            class={`air-col-${column.key}`}
            aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
          >
            <button
              type="button"
              class={"air-sort" + (active ? " air-sort--active" : "")}
              onClick={() => onSort(sortKey)}
            >
              {column.label}
              {active ? (
                sort.dir === "asc" ? (
                  <ArrowUp size={14} aria-hidden={true} />
                ) : (
                  <ArrowDown size={14} aria-hidden={true} />
                )
              ) : null}
            </button>
          </th>
        );
      })}
    </tr>
  );

  return (
    <div class="air-table-wrap" ref={wrapRef}>
      <table class="air-table">
        <thead>{headerRow()}</thead>
        {empty ? (
          <tbody>
            <tr>
              <td colSpan={columns.length} class="air-empty">
                No action items match these filters.
              </td>
            </tr>
          </tbody>
        ) : (
          groups.map((group) => (
            <tbody key={group.key}>
              {group.label ? (
                <GroupHeader
                  group={group}
                  colSpan={columns.length}
                  agingHours={agingHours}
                  now={now}
                />
              ) : null}
              {group.items.map((item, index) => (
                <tr
                  key={item.url || item.ticket}
                  class={(item.url ? "air-row--link" : "") + (index % 2 === 1 ? " air-row--striped" : "")}
                  onClick={(event) => {
                    // Like Project Reports: a click anywhere on the row opens the ticket. The link and Notes button keep their own click.
                    if (!item.url || (event.target as Element).closest("a, button")) return;
                    // A drag that selects cell text also ends in a click; let the user copy it instead.
                    if (window.getSelection()?.toString()) return;
                    const link = itemLink(item.url);
                    if (link) openItemLink(link);
                  }}
                >
                  {columns.map((column) => (
                    <td key={column.key} class={`air-col-${column.key}`}>
                      {cell(item, column.key, agingHours, now, onViewNotes)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))
        )}
        {empty ? null : <tfoot>{headerRow()}</tfoot>}
      </table>
    </div>
  );
}
