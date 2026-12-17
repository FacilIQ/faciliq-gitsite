/** @jsxImportSource preact */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { ChevronDown, Search } from "lucide-preact";
import { sumColumnMinWidths, columnWidthPx, columnWidthStyle } from "./columnWidths";
import { scrollTopAfterRowsChange } from "./scrollReset";
import { sumColumn } from "./sumDefinedNumbers";
import { cellText, type TableColumn } from "./table";
import { useVirtualDataTable } from "./useVirtualDataTable";
import { usePrintMode } from "./usePrintMode";
import type { ColumnFilter } from "./filters";
import "./table.css";

const ROW_HEIGHT = 84;
const TABLE_HEAD_HEIGHT = 64;
const VIRTUALIZE_THRESHOLD = 100;
const DEFAULT_PAGE_SIZE = 50;
const INITIAL_LOADING_ROW_COUNT = 12;
const LOAD_DELAY_MS = 180;
const PREFETCH_BATCHES = 1;
const OVERSCAN_ROWS = 8;
const NEED_ROWS_IDLE_MS = 150;
const DEFAULT_VIEWPORT_HEIGHT = 512;
const VIEW_STATE_CACHE_SIZE = 48;

type TableViewState = {
  batches: number[];
  scrollTop: number;
};

class TableViewStateCache {
  private readonly maxSize: number;
  private readonly map = new Map<string, TableViewState>();

  constructor(maxSize = VIEW_STATE_CACHE_SIZE) {
    this.maxSize = Math.max(1, maxSize);
  }

  get(key: string): TableViewState | undefined {
    const hit = this.map.get(key);
    if (hit === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, hit);
    return hit;
  }

  set(key: string, value: TableViewState): void {
    if (this.map.has(key)) this.map.delete(key);
    if (this.map.size >= this.maxSize) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, value);
  }
}

interface VirtualDataTableProps<T extends Record<string, unknown>> {
  rows: T[];
  columns: TableColumn<T>[];
  columnFilters?: ColumnFilter<T>[];
  rowId?: keyof T & string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  rowHeight?: number;
  /** When set, the list reserves full scroll height and materializes rows in batches by viewport. */
  pageSize?: number;
  loadDelayMs?: number;
  /** Delay before applying the search box filter (ms). */
  searchDebounceMs?: number;
  showSearchBar?: boolean;
  controlledSearch?: {
    query: string;
    onQueryChange: (value: string) => void;
  };
  controlledSort?: {
    sortKey: (keyof T & string) | null;
    sortDir: number;
    toggleSort: (key: keyof T & string) => void;
  };
  renderMobileCard?: (row: T) => ComponentChildren;
  onRowClick?: (row: T) => void;
  /** Show skeleton rows while the initial dataset is still loading. */
  loading?: boolean;
  /** Skeleton row count used when `loading` is true and there are no rows yet. */
  loadingRowCount?: number;
  /** Minimum body rows visible in the scroll viewport (sets min/max height in px). */
  minVisibleRows?: number;
  /** Known total rows, including ones not in `rows` yet. Used for scroll height. */
  rowCount?: number;
  /** Fetch the visible index window. Called as the user scrolls. */
  onNeedRows?: (startIndex: number, endIndex: number) => void;
  /** Extra text matched by the search box and not shown as a column. */
  searchText?: (row: T) => unknown;
  /** Keep sparse `rows` indexes (skip client search/sort/filter). */
  preserveRowSlots?: boolean;
  /** Caller-owned dataset identity (a tab, say). Changing it starts at the top. */
  viewKey?: string;
  /**
   * When true on the render where `rows` change, the body keeps its vertical scroll instead of
   * returning to the first row (a reload of the same list, say). Filters and search leave it unset.
   */
  keepScrollOnRowsChange?: boolean;
  /**
   * When false, sum columns show a placeholder instead of a partial total.
   * Defaults to true for callers that already have every row.
   */
  totalsReady?: boolean;
  /** Sum-column totals computed by the caller, for remote paging where `rows` is a partial list. */
  columnTotals?: Map<string, number> | null;
  /**
   * Totals need every row, which the caller has not loaded. When set and totals are not ready, the
   * footer shows a "Show totals" button that calls this instead of a bare placeholder.
   */
  onRequestTotals?: () => void;
  /** The caller is loading the rows the totals need. */
  totalsLoading?: boolean;
  /** Row count text, e.g. "12 projects". Defaults to properties. */
  countLabel?: (total: number) => string;
  /** Show a spinner beside the row count while rows are still arriving. */
  busy?: boolean;
  /** When set, this chooses the shaded rows instead of every other row. */
  rowStriped?: (row: T, index: number) => boolean;
  /** Replaces the default column sort, e.g. a workflow order or blanks last. */
  sortRows?: (rows: T[], key: keyof T & string, dir: number) => T[];
}

function defaultCountLabel(total: number): string {
  return `${total.toLocaleString()} ${total === 1 ? "property" : "properties"}`;
}

function columnCellStyle<T extends Record<string, unknown>>(
  col: TableColumn<T>,
  index: number,
  columns: TableColumn<T>[],
) {
  return columnWidthStyle(col, { fillRemaining: index === columns.length - 1 });
}

function SpacerRow<T extends Record<string, unknown>>({
  columns,
  height,
}: {
  columns: TableColumn<T>[];
  height: number;
}) {
  return (
    <tr aria-hidden="true" class="ap-table-spacer-row" style={{ height: `${height}px` }}>
      {columns.map((col, index) => (
        <td
          key={col.key}
          data-col={col.key}
          style={{
            ...columnCellStyle(col, index, columns),
            height: `${height}px`,
            padding: 0,
            border: 0,
            lineHeight: 0,
          }}
        />
      ))}
    </tr>
  );
}

function TableColGroup<T extends Record<string, unknown>>({ columns }: { columns: TableColumn<T>[] }) {
  return (
    <colgroup>
      {columns.map((col, index) => (
        <col
          key={col.key}
          data-col={col.key}
          width={index === columns.length - 1 ? undefined : columnWidthPx(col)}
          style={columnCellStyle(col, index, columns)}
        />
      ))}
    </colgroup>
  );
}

function TableHeader<T extends Record<string, unknown>>({
  columns,
  sortKey,
  sortDir,
  onSort,
}: {
  columns: TableColumn<T>[];
  sortKey: (keyof T & string) | null;
  sortDir: number;
  onSort: (key: keyof T & string) => void;
}) {
  return (
    <thead class="ap-table-head bg-[#f8fafc]/95 text-[#64748b]">
      <tr class="border-b border-[#e2e8f0]/70">
        {columns.map((col, index) => (
          <th
            key={col.key}
            data-col={col.key}
            scope="col"
            style={columnCellStyle(col, index, columns)}
            class="whitespace-nowrap bg-[#f8fafc]/95 font-medium ap-table-head-cell"
          >
            {col.sortable === false ? (
              <span class="ap-table-head-sort__label" title={col.label}>
                {col.label}
              </span>
            ) : (
              <button
                type="button"
                title={col.label}
                onClick={() => onSort(col.key)}
                class={
                  "ap-table-head-sort transition-colors hover:text-[#0f172a] " +
                  (sortKey === col.key ? "text-[#0f172a]" : "")
                }
              >
                <span class="ap-table-head-sort__label">{col.label}</span>
                {sortKey === col.key ? (
                  <span class="ap-table-head-sort__icon text-[#2563eb]">{sortDir > 0 ? "↑" : "↓"}</span>
                ) : (
                  <span class="ap-table-head-sort__icon opacity-40">↕</span>
                )}
              </button>
            )}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function DataRow<T extends Record<string, unknown>>({
  row,
  columns,
  rowIndex,
  height,
  onRowClick,
  striped,
}: {
  row: T;
  columns: TableColumn<T>[];
  rowIndex: number;
  height: number;
  onRowClick?: (row: T) => void;
  striped: boolean;
}) {
  const clickable = !!onRowClick;
  return (
    <tr
      class={
        "ap-table-body-row transition-colors" +
        (striped ? " ap-table-body-row--striped" : "") +
        (clickable ? " ap-table-body-row--clickable" : "")
      }
      style={{ height: `${height}px` }}
      onClick={clickable ? () => onRowClick(row) : undefined}
    >
      {columns.map((col, index) => (
        <td
          key={col.key}
          data-col={col.key}
          style={columnCellStyle(col, index, columns)}
          class={
            "ap-table-body-cell whitespace-nowrap " +
            (col.key === "lineNumber" ? "ap-table-line-num-cell " : "") +
            (col.key === "name" ? "font-medium text-[#0f172a]" : "text-[#334155]")
          }
        >
          {col.render ? col.render(row, rowIndex) : cellText(row[col.key])}
        </td>
      ))}
    </tr>
  );
}

function SkeletonRow({
  columns,
  height,
  rowIndex,
}: {
  columns: TableColumn<Record<string, unknown>>[];
  height: number;
  rowIndex: number;
}) {
  return (
    <tr
      class={
        "ap-table-body-row ap-table-skeleton-row" +
        (rowIndex % 2 === 0 ? " ap-table-body-row--striped" : "")
      }
      style={{ height: `${height}px` }}
      aria-hidden="true"
    >
      {columns.map((col, index) => (
        <td
          key={col.key}
          data-col={col.key}
          style={columnCellStyle(col, index, columns)}
          class={
            "ap-table-body-cell whitespace-nowrap " +
            (col.key === "lineNumber" ? "ap-table-line-num-cell" : "")
          }
        >
          {col.key === "lineNumber" ? (
            <span class="ap-table-skeleton-line-num">{rowIndex + 1}</span>
          ) : col.key === "photoThumbnailUrl" ? (
            <div class="ap-table-skeleton ap-table-skeleton--photo" />
          ) : (
            <div class={"ap-table-skeleton" + (col.key === "name" ? " ap-table-skeleton--wide" : "")} />
          )}
        </td>
      ))}
    </tr>
  );
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setMatches(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [query]);

  return matches;
}

const MIN_THUMB_PX = 32;

type ScrollbarMetrics = {
  vNeeded: boolean;
  hNeeded: boolean;
  vThumbSize: number;
  hThumbSize: number;
  vThumbOffset: number;
  hThumbOffset: number;
};

const EMPTY_SCROLLBAR_METRICS: ScrollbarMetrics = {
  vNeeded: false,
  hNeeded: false,
  vThumbSize: MIN_THUMB_PX,
  hThumbSize: MIN_THUMB_PX,
  vThumbOffset: 0,
  hThumbOffset: 0,
};

function readScrollbarMetrics(el: HTMLDivElement): ScrollbarMetrics {
  const vOverflow = Math.max(0, el.scrollHeight - el.clientHeight);
  const hOverflow = Math.max(0, el.scrollWidth - el.clientWidth);
  const vNeeded = vOverflow > 1;
  const hNeeded = hOverflow > 1;
  const vTrack = Math.max(0, el.clientHeight);
  const hTrack = Math.max(0, el.clientWidth);
  const vThumbSize = vNeeded ? Math.max(MIN_THUMB_PX, (el.clientHeight / el.scrollHeight) * vTrack) : MIN_THUMB_PX;
  const hThumbSize = hNeeded ? Math.max(MIN_THUMB_PX, (el.clientWidth / el.scrollWidth) * hTrack) : MIN_THUMB_PX;
  const vThumbOffset = vOverflow > 0 ? (el.scrollTop / vOverflow) * (vTrack - vThumbSize) : 0;
  const hThumbOffset = hOverflow > 0 ? (el.scrollLeft / hOverflow) * (hTrack - hThumbSize) : 0;
  return { vNeeded, hNeeded, vThumbSize, hThumbSize, vThumbOffset, hThumbOffset };
}

function TableScrollbars({
  viewportRef,
  revision,
}: {
  viewportRef: { current: HTMLDivElement | null };
  revision: string;
}) {
  const [metrics, setMetrics] = useState<ScrollbarMetrics>(EMPTY_SCROLLBAR_METRICS);
  const [activeAxis, setActiveAxis] = useState<"v" | "h" | null>(null);
  const dragRef = useRef<{
    axis: "v" | "h";
    pointerId: number;
    start: number;
    startScroll: number;
    trackSize: number;
    thumbSize: number;
    overflow: number;
  } | null>(null);

  const sync = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    setMetrics(readScrollbarMetrics(el));
  }, [viewportRef]);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    sync();
    el.addEventListener("scroll", sync, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => sync());
      ro.observe(el);
      const sizer = el.querySelector(".ap-table-scroll-sizer");
      if (sizer) ro.observe(sizer);
    }

    return () => {
      el.removeEventListener("scroll", sync);
      ro?.disconnect();
    };
  }, [sync, viewportRef, revision]);

  useEffect(() => {
    function onMove(event: PointerEvent) {
      const drag = dragRef.current;
      const el = viewportRef.current;
      if (!drag || !el || event.pointerId !== drag.pointerId) return;
      const pos = drag.axis === "v" ? event.clientY : event.clientX;
      const delta = pos - drag.start;
      const maxThumb = Math.max(1, drag.trackSize - drag.thumbSize);
      const next = drag.startScroll + (delta / maxThumb) * drag.overflow;
      if (drag.axis === "v") el.scrollTop = next;
      else el.scrollLeft = next;
    }

    function onUp(event: PointerEvent) {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      setActiveAxis(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [viewportRef]);

  function startDrag(axis: "v" | "h", event: PointerEvent) {
    const el = viewportRef.current;
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      axis,
      pointerId: event.pointerId,
      start: axis === "v" ? event.clientY : event.clientX,
      startScroll: axis === "v" ? el.scrollTop : el.scrollLeft,
      trackSize: axis === "v" ? el.clientHeight : el.clientWidth,
      thumbSize: axis === "v" ? metrics.vThumbSize : metrics.hThumbSize,
      overflow: axis === "v" ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth,
    };
    setActiveAxis(axis);
  }

  function jumpOnTrack(axis: "v" | "h", event: PointerEvent) {
    const el = viewportRef.current;
    const track = event.currentTarget as HTMLDivElement;
    if (!el || event.target !== track) return;
    const rect = track.getBoundingClientRect();
    const thumbSize = axis === "v" ? metrics.vThumbSize : metrics.hThumbSize;
    if (axis === "v") {
      const overflow = el.scrollHeight - el.clientHeight;
      const maxThumb = Math.max(1, rect.height - thumbSize);
      el.scrollTop = ((event.clientY - rect.top - thumbSize / 2) / maxThumb) * overflow;
    } else {
      const overflow = el.scrollWidth - el.clientWidth;
      const maxThumb = Math.max(1, rect.width - thumbSize);
      el.scrollLeft = ((event.clientX - rect.left - thumbSize / 2) / maxThumb) * overflow;
    }
  }

  return (
    <>
      {metrics.vNeeded ? (
        <div
          class="ap-table-vbar"
          role="scrollbar"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={100}
          onPointerDown={(event) => jumpOnTrack("v", event as unknown as PointerEvent)}
        >
          <div
            class={"ap-table-vbar__thumb" + (activeAxis === "v" ? " ap-table-scrollbar-thumb--active" : "")}
            style={{ height: `${metrics.vThumbSize}px`, transform: `translateY(${metrics.vThumbOffset}px)` }}
            onPointerDown={(event) => startDrag("v", event as unknown as PointerEvent)}
          />
        </div>
      ) : null}
      {metrics.hNeeded ? (
        <div
          class="ap-table-hbar"
          role="scrollbar"
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          onPointerDown={(event) => jumpOnTrack("h", event as unknown as PointerEvent)}
        >
          <div
            class={"ap-table-hbar__thumb" + (activeAxis === "h" ? " ap-table-scrollbar-thumb--active" : "")}
            style={{ width: `${metrics.hThumbSize}px`, transform: `translateX(${metrics.hThumbOffset}px)` }}
            onPointerDown={(event) => startDrag("h", event as unknown as PointerEvent)}
          />
        </div>
      ) : null}
      {metrics.vNeeded && metrics.hNeeded ? <div class="ap-table-scroll-corner" /> : null}
    </>
  );
}

export function VirtualDataTable<T extends Record<string, unknown>>({
  rows,
  columns,
  columnFilters = [],
  rowId = "id" as keyof T & string,
  searchPlaceholder = "Search...",
  emptyMessage = "No rows match your filters.",
  rowHeight = ROW_HEIGHT,
  pageSize,
  loadDelayMs = LOAD_DELAY_MS,
  searchDebounceMs,
  showSearchBar = true,
  controlledSearch,
  controlledSort,
  renderMobileCard,
  onRowClick,
  loading = false,
  loadingRowCount = INITIAL_LOADING_ROW_COUNT,
  minVisibleRows,
  rowCount,
  onNeedRows,
  preserveRowSlots = false,
  viewKey = "",
  keepScrollOnRowsChange = false,
  totalsReady = true,
  columnTotals: providedTotals,
  onRequestTotals,
  totalsLoading = false,
  countLabel = defaultCountLabel,
  searchText,
  busy = false,
  rowStriped,
  sortRows,
}: VirtualDataTableProps<T>) {
  const printing = usePrintMode();
  // A portrait page is narrower than a phone; print always gets the full table.
  const isPhoneLayout = useMediaQuery("screen and (max-width: 767px)") && !printing;
  const table = useVirtualDataTable(
    rows,
    columns,
    columnFilters,
    rowId,
    searchDebounceMs,
    controlledSearch,
    controlledSort,
    preserveRowSlots,
    searchText,
    sortRows,
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const footerShiftRef = useRef<HTMLDivElement>(null);
  const scrollTopRef = useRef(0);
  const viewportHeightRef = useRef(DEFAULT_VIEWPORT_HEIGHT);
  const scrollRafRef = useRef(0);
  const scrollIdleTimerRef = useRef(0);
  const scrollIdleRef = useRef(true);
  const pendingMaterializeRef = useRef(false);
  const loadedBatchesRef = useRef<Set<number>>(new Set());
  const loadingBatchesRef = useRef<Set<number>>(new Set());
  const viewStateCacheRef = useRef(new TableViewStateCache());
  const prevFilterKeyRef = useRef<string | null>(null);
  const prevViewKeyRef = useRef(viewKey);
  const stickTopRef = useRef(false);
  const virtualWindowRef = useRef({ start: 0, end: 0 });
  const [materializedVersion, setMaterializedVersion] = useState(0);
  const [scrollFrame, setScrollFrame] = useState(0);

  const progressiveLoad = pageSize != null && pageSize > 0 && !onNeedRows;
  const pageSizeValue = pageSize ?? DEFAULT_PAGE_SIZE;
  const totalCount = rowCount != null ? Math.max(rowCount, table.rows.length) : table.rows.length;
  const isInitialLoading = loading && totalCount === 0;
  const displayCount = isInitialLoading ? loadingRowCount : totalCount;
  const batchCount = totalCount > 0 ? Math.ceil(totalCount / pageSizeValue) : 0;
  const useVirtualization =
    !printing &&
    !isPhoneLayout &&
    (progressiveLoad || displayCount > VIRTUALIZE_THRESHOLD || isInitialLoading);
  const useMobileCards = isPhoneLayout && !!renderMobileCard;
  // Cards are not virtualized, so remote rows are asked for a page at a time as the list end scrolls in.
  const [mobileLimit, setMobileLimit] = useState(pageSizeValue);
  const mobileMoreRef = useRef<HTMLDivElement>(null);
  const mobilePaged = useMobileCards && !!onNeedRows;
  const mobileShown = mobilePaged ? Math.min(totalCount, mobileLimit) : totalCount;
  const totalHeight = displayCount * rowHeight;
  const scrollContentHeight = displayCount > 0 ? TABLE_HEAD_HEIGHT + totalHeight : 0;
  const tableMinWidth = useMemo(() => sumColumnMinWidths(columns), [columns]);
  const sumColumns = useMemo(() => columns.filter((column) => column.sum), [columns]);
  const hasColumnTotals = sumColumns.length > 0;
  const columnTotals = useMemo(() => {
    if (!hasColumnTotals || !totalsReady) return null;
    if (providedTotals !== undefined) return providedTotals;
    const totals = new Map<string, number>();
    for (const column of sumColumns) {
      if (!column.sum) continue;
      totals.set(column.key, sumColumn(table.rows, column.sum));
    }
    return totals;
  }, [hasColumnTotals, providedTotals, sumColumns, table.rows, totalsReady]);
  const showColumnTotals = hasColumnTotals && (isInitialLoading || displayCount > 0);
  const totalsLabelIndex = columns.findIndex((column) => !column.sum);

  const computeVirtualWindow = useCallback(
    (scrollTop: number, viewportHeight: number) => {
      const maxScrollTop = Math.max(0, totalHeight - viewportHeight);
      const clampedScrollTop = Math.min(Math.max(0, scrollTop), maxScrollTop);
      const start = useVirtualization
        ? Math.max(0, Math.floor(clampedScrollTop / rowHeight) - OVERSCAN_ROWS)
        : 0;
      let end = useVirtualization
        ? Math.min(
            displayCount - 1,
            Math.ceil((clampedScrollTop + viewportHeight) / rowHeight) + OVERSCAN_ROWS,
          )
        : Math.max(0, displayCount - 1);
      if (
        useVirtualization &&
        !onNeedRows &&
        displayCount > 0 &&
        clampedScrollTop >= maxScrollTop - 1
      ) {
        end = displayCount - 1;
      }
      return { start, end };
    },
    [displayCount, onNeedRows, rowHeight, totalHeight, useVirtualization],
  );

  // Remote paging grows rowCount as pages and counts arrive. Keying on it would
  // scroll the user back to the top mid-scroll, so only the dataset identity counts.
  const rowsFingerprint = preserveRowSlots
    ? String(rows.find((row) => row != null)?.[rowId] ?? "")
    : rows.length > 0
      ? `${rows.length}\0${String(rows[0]?.[rowId] ?? "")}\0${String(rows[rows.length - 1]?.[rowId] ?? "")}\0${totalCount}`
      : `0\0\0\0${totalCount}`;
  const filterKey = `${viewKey}\0${rowsFingerprint}\0${table.debouncedQ}\0${String(table.sortKey)}\0${table.sortDir}`;

  const batchIndexFor = useCallback(
    (rowIndex: number) => Math.floor(rowIndex / pageSizeValue),
    [pageSizeValue],
  );

  const isRowMaterialized = useCallback(
    (rowIndex: number) => {
      if (!progressiveLoad || printing) return true;
      return loadedBatchesRef.current.has(batchIndexFor(rowIndex));
    },
    [batchIndexFor, progressiveLoad, printing, materializedVersion],
  );

  const loadBatch = useCallback(
    (batch: number) => {
      if (!progressiveLoad || batch < 0 || batch >= batchCount) return;
      if (loadedBatchesRef.current.has(batch) || loadingBatchesRef.current.has(batch)) return;

      loadingBatchesRef.current.add(batch);

      const delay = batch === 0 ? 0 : loadDelayMs;
      window.setTimeout(() => {
        loadedBatchesRef.current.add(batch);
        loadingBatchesRef.current.delete(batch);
        pendingMaterializeRef.current = true;
        if (scrollIdleRef.current) {
          pendingMaterializeRef.current = false;
          setMaterializedVersion((value) => value + 1);
        }
      }, delay);
    },
    [batchCount, loadDelayMs, progressiveLoad],
  );

  void materializedVersion;

  const viewportHeight = viewportHeightRef.current;
  const { start: startIndex, end: endIndex } = computeVirtualWindow(
    scrollTopRef.current,
    viewportHeight,
  );
  virtualWindowRef.current = { start: startIndex, end: endIndex };

  useLayoutEffect(() => {
    const prevKey = prevFilterKeyRef.current;
    if (prevKey != null && prevKey !== filterKey) {
      viewStateCacheRef.current.set(prevKey, {
        batches: [...loadedBatchesRef.current],
        scrollTop: stickTopRef.current ? 0 : scrollTopRef.current,
      });
    }
    prevFilterKeyRef.current = filterKey;

    // Landing where you left off suits a filter change, but a new view is a new
    // list: show it from the first row.
    const switchedView = prevViewKeyRef.current !== viewKey;
    prevViewKeyRef.current = viewKey;
    if (switchedView) stickTopRef.current = true;

    const cached = switchedView ? undefined : viewStateCacheRef.current.get(filterKey);
    if (cached) {
      loadedBatchesRef.current = new Set(cached.batches);
      loadingBatchesRef.current.clear();
      scrollTopRef.current = cached.scrollTop;
      if (scrollRef.current) {
        scrollRef.current.scrollTop = cached.scrollTop;
      }
      setMaterializedVersion((value) => value + 1);
    } else {
      loadedBatchesRef.current = new Set();
      loadingBatchesRef.current.clear();
      // Kept: the live position (the browser already clamped it to the new rows); scrollLeft is never reset here.
      scrollTopRef.current = scrollTopAfterRowsChange(keepScrollOnRowsChange, switchedView, scrollRef.current?.scrollTop ?? null);
      if (scrollRef.current && scrollRef.current.scrollTop !== scrollTopRef.current) {
        scrollRef.current.scrollTop = scrollTopRef.current;
      }
      setMaterializedVersion(0);
    }

    setScrollFrame((value) => value + 1);
  }, [filterKey]);

  useEffect(() => {
    if (!progressiveLoad || totalCount === 0) return;
    loadBatch(0);
  }, [filterKey, loadBatch, progressiveLoad, totalCount]);

  useEffect(() => {
    if (!progressiveLoad || totalCount === 0) return;

    const firstBatch = batchIndexFor(startIndex);
    const lastBatch = batchIndexFor(endIndex);
    for (let batch = firstBatch - PREFETCH_BATCHES; batch <= lastBatch + PREFETCH_BATCHES; batch++) {
      loadBatch(batch);
    }
  }, [batchIndexFor, endIndex, loadBatch, progressiveLoad, startIndex, totalCount]);

  useEffect(() => {
    if (!onNeedRows || isInitialLoading || displayCount === 0) return;
    const timer = window.setTimeout(() => {
      if (mobilePaged) onNeedRows(0, Math.max(0, mobileShown - 1));
      else onNeedRows(startIndex, endIndex);
    }, NEED_ROWS_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [displayCount, endIndex, isInitialLoading, mobilePaged, mobileShown, onNeedRows, startIndex]);

  useEffect(() => {
    setMobileLimit(pageSizeValue);
  }, [filterKey, pageSizeValue]);

  const mobileShownLoaded = mobileShown === 0 || table.rows[mobileShown - 1] != null;
  useEffect(() => {
    const sentinel = mobileMoreRef.current;
    if (!mobilePaged || !mobileShownLoaded || !sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setMobileLimit((limit) => limit + pageSizeValue);
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [mobilePaged, mobileShown, mobileShownLoaded, pageSizeValue]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !useVirtualization) return;

    const sync = (event?: Event) => {
      if (stickTopRef.current) {
        if (event?.isTrusted) stickTopRef.current = false;
        else if (el.scrollTop !== 0) el.scrollTop = 0;
      }
      viewportHeightRef.current = el.clientHeight || DEFAULT_VIEWPORT_HEIGHT;
      scrollTopRef.current = el.scrollTop;
      scrollIdleRef.current = false;
      window.clearTimeout(scrollIdleTimerRef.current);
      scrollIdleTimerRef.current = window.setTimeout(() => {
        scrollIdleRef.current = true;
        if (pendingMaterializeRef.current) {
          pendingMaterializeRef.current = false;
          setMaterializedVersion((value) => value + 1);
        }
      }, 120);

      if (scrollRafRef.current) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = 0;
        const nextWindow = computeVirtualWindow(el.scrollTop, el.clientHeight || DEFAULT_VIEWPORT_HEIGHT);
        const prevWindow = virtualWindowRef.current;
        if (nextWindow.start !== prevWindow.start || nextWindow.end !== prevWindow.end) {
          virtualWindowRef.current = nextWindow;
          setScrollFrame((value) => value + 1);
        }
      });
    };

    sync();
    el.addEventListener("scroll", sync, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => sync());
      ro.observe(el);
    }

    return () => {
      el.removeEventListener("scroll", sync);
      ro?.disconnect();
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = 0;
      }
      window.clearTimeout(scrollIdleTimerRef.current);
    };
  }, [computeVirtualWindow, filterKey, totalCount, useVirtualization]);

  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    const shift = footerShiftRef.current;
    if (!viewport || !shift || useMobileCards || !showColumnTotals) return;
    const sync = () => {
      shift.style.transform = `translate3d(${-viewport.scrollLeft}px, 0, 0)`;
    };
    sync();
    viewport.addEventListener("scroll", sync, { passive: true });
    return () => viewport.removeEventListener("scroll", sync);
  }, [columns, printing, showColumnTotals, tableMinWidth, useMobileCards]);

  function renderTotalCell(column: TableColumn<T>, index: number) {
    const pending = column.sum != null && columnTotals == null;
    const totalsPending = columnTotals == null;
    const total = column.sum ? columnTotals?.get(column.key) : undefined;
    const content = column.sum
      ? pending || total == null
        ? "—"
        : (column.formatTotal?.(total) ?? total.toLocaleString("en-US"))
      : index === totalsLabelIndex
        ? "Total"
        : null;
    const label =
      index === totalsLabelIndex && column.sum == null && totalsPending && onRequestTotals ? (
        <button
          type="button"
          class="ap-table-footer__action"
          disabled={totalsLoading}
          onClick={onRequestTotals}
        >
          {totalsLoading ? "Loading totals…" : "Show totals"}
        </button>
      ) : (
        content
      );
    return (
      <td
        key={column.key}
        data-col={column.key}
        style={columnCellStyle(column, index, columns)}
        class={
          "ap-table-footer__cell" +
          (column.sum ? "" : " ap-table-footer__label") +
          (pending ? " ap-table-footer__pending" : "")
        }
      >
        {label}
      </td>
    );
  }

  function renderMobileTotals() {
    if (!showColumnTotals) return null;
    return (
      <div class="ap-table-mobile-totals" aria-label="Column totals">
        {sumColumns.map((column) => {
          const total = columnTotals?.get(column.key);
          const text =
            total == null ? "—" : (column.formatTotal?.(total) ?? total.toLocaleString("en-US"));
          return (
            <span key={column.key} class="ap-table-mobile-totals__item">
              <span class="ap-table-mobile-totals__label">{column.label}</span>
              <span class={total == null ? "ap-table-footer__pending" : ""}>{text}</span>
            </span>
          );
        })}
        {columnTotals == null && onRequestTotals ? (
          <button type="button" class="ap-table-footer__action" disabled={totalsLoading} onClick={onRequestTotals}>
            {totalsLoading ? "Loading totals…" : "Show totals"}
          </button>
        ) : null}
      </div>
    );
  }

  function renderIndexedRow(index: number) {
    const rowKey = `row-${index}`;
    if (isInitialLoading) {
      return (
        <SkeletonRow
          key={rowKey}
          columns={columns as TableColumn<Record<string, unknown>>[]}
          height={rowHeight}
          rowIndex={index}
        />
      );
    }

    const row = table.rows[index];
    if (row && isRowMaterialized(index)) {
      return (
        <DataRow
          key={rowKey}
          row={row}
          columns={columns}
          rowIndex={index}
          height={rowHeight}
          onRowClick={onRowClick}
          striped={rowStriped ? rowStriped(row, index) : index % 2 === 0}
        />
      );
    }

    return (
      <SkeletonRow
        key={rowKey}
        columns={columns as TableColumn<Record<string, unknown>>[]}
        height={rowHeight}
        rowIndex={index}
      />
    );
  }

  function renderEmptyBody() {
    return (
      <div class="ap-table-empty flex items-center justify-center px-4 py-12 text-center text-sm text-[#64748b]" role="status">
        {emptyMessage}
      </div>
    );
  }

  function renderWindowBody() {
    if (displayCount === 0) return null;

    const rowsToRender = [];
    for (let index = startIndex; index <= endIndex; index++) {
      rowsToRender.push(renderIndexedRow(index));
    }
    return rowsToRender;
  }

  function renderFullBody() {
    if (displayCount === 0) return null;

    return Array.from({ length: displayCount }, (_, index) => renderIndexedRow(index));
  }

  function renderVirtualBody() {
    if (displayCount === 0) return null;

    const topSpacerHeight = startIndex * rowHeight;
    const bottomSpacerHeight = Math.max(0, (displayCount - endIndex - 1) * rowHeight);

    return (
      <>
        {topSpacerHeight > 0 ? (
          <SpacerRow columns={columns} height={topSpacerHeight} />
        ) : null}
        {renderWindowBody()}
        {bottomSpacerHeight > 0 ? (
          <SpacerRow columns={columns} height={bottomSpacerHeight} />
        ) : null}
      </>
    );
  }

  function renderBodyRows() {
    if (displayCount === 0) return null;
    if (useVirtualization) return renderVirtualBody();
    return renderFullBody();
  }

  const viewportHeightPx =
    minVisibleRows != null && minVisibleRows > 0
      ? TABLE_HEAD_HEIGHT + minVisibleRows * rowHeight
      : null;

  const scrollAreaClass =
    "ap-table-viewport overscroll-contain " +
    (viewportHeightPx == null
      ? "max-h-[min(56rem,calc(100vh-12rem))] min-h-[min(32rem,calc(100vh-24rem))] "
      : "") +
    (useVirtualization && displayCount > 0 ? "ap-virtual-scroll" : "");

  void scrollFrame;

  const viewportStyle = useMemo(() => {
    const style: Record<string, string> = {
      "--ap-row-height": `${rowHeight}px`,
      "--ap-head-height": `${TABLE_HEAD_HEIGHT}px`,
    };
    if (tableMinWidth) style["--ap-table-min-width"] = tableMinWidth;
    if (viewportHeightPx != null) {
      style.minHeight = `${viewportHeightPx}px`;
      style.maxHeight = `${viewportHeightPx}px`;
    }
    return style;
  }, [rowHeight, tableMinWidth, viewportHeightPx]);

  const sortableColumns = columns.filter(
    (col) => col.sortable !== false && col.key !== "lineNumber" && col.key !== "photoThumbnailUrl",
  );
  const defaultSortKey = (sortableColumns[0]?.key ?? "name") as keyof T & string;

  return (
    <div
      class={
        "ap-table rounded-lg border border-[#e2e8f0]/80 bg-white " +
        (useMobileCards ? "ap-table--mobile-cards overflow-hidden" : "") +
        (useMobileCards ? "" : " ap-table--desktop") +
        (printing ? " ap-table--print" : "")
      }
    >
      {showSearchBar ? (
        <div class="ap-table-search-bar flex flex-col gap-3 border-b border-[#e2e8f0]/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="relative min-w-0 flex-1 sm:max-w-xl">
            <Search
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]"
              size={16}
              strokeWidth={2}
              aria-hidden={true}
            />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={table.q}
              onInput={(e) => table.setSearch((e.currentTarget as HTMLInputElement).value)}
              class="h-9 w-full rounded-md border border-[#e2e8f0] bg-white py-2 pl-9 pr-3 text-sm text-[#0f172a] outline-none placeholder:text-[#64748b] focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20 md:h-10"
            />
          </div>
          {!useMobileCards ? (
            <p class="text-sm text-[#64748b]">{countLabel(table.total)}</p>
          ) : null}
        </div>
      ) : null}

      {printing && !isInitialLoading ? (
        <p class="ap-table-print-count">{countLabel(table.total)}</p>
      ) : null}

      {useMobileCards ? (
        <div class="ap-mobile-list-meta">
          <p class={"ap-mobile-list-count" + (isInitialLoading ? " ap-count-skeleton" : "")}>
            {isInitialLoading
              ? "Loading..."
              : countLabel(table.total)}
          </p>
          <label class="ap-mobile-sort">
            <span class="ap-mobile-sort__label">Sort:</span>
            <span class="ap-mobile-sort__control">
              <select
                class="ap-mobile-sort__select"
                value={table.sortKey ?? defaultSortKey}
                onChange={(e) => table.toggleSort((e.currentTarget as HTMLSelectElement).value as keyof T & string)}
              >
                {sortableColumns.map((col) => (
                  <option key={col.key} value={col.key}>
                    {col.label}
                  </option>
                ))}
              </select>
              <ChevronDown class="ap-mobile-sort__chevron" size={16} strokeWidth={2} aria-hidden={true} />
            </span>
          </label>
        </div>
      ) : null}

      {useMobileCards ? (
        <>
        <div ref={scrollRef} class="ap-mobile-list" aria-busy={isInitialLoading ? "true" : undefined}>
          {isInitialLoading ? (
            Array.from({ length: loadingRowCount }, (_, index) => (
              <div key={`mobile-skeleton-${index}`} class="ap-mobile-list-item ap-mobile-list-item--skeleton">
                <div class="ap-table-skeleton ap-table-skeleton--wide" />
                <div class="ap-table-skeleton" />
                <div class="ap-table-skeleton" />
              </div>
            ))
          ) : totalCount === 0 ? (
            <div class="ap-table-empty flex items-center justify-center px-4 py-12 text-center text-sm text-[#64748b]" role="status">
              {emptyMessage}
            </div>
          ) : (
            table.rows.slice(0, mobileShown).map((row) =>
              row == null ? null : (
                <div
                  class={"ap-mobile-list-item" + (onRowClick ? " ap-mobile-list-item--clickable" : "")}
                  key={String(row[rowId])}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {renderMobileCard!(row)}
                </div>
              ),
            )
          )}
          {mobilePaged && !isInitialLoading && mobileShown < totalCount ? (
            <div ref={mobileMoreRef} class="ap-mobile-list-item ap-mobile-list-item--skeleton" aria-hidden="true">
              <div class="ap-table-skeleton ap-table-skeleton--wide" />
              <div class="ap-table-skeleton" />
            </div>
          ) : null}
        </div>
        {renderMobileTotals()}
        </>
      ) : (
        <div class={"ap-table-scroll-shell" + (showColumnTotals ? " ap-table-scroll-shell--footer" : "")}>
          <div
            ref={scrollRef}
            class={scrollAreaClass}
            style={viewportStyle}
            aria-busy={isInitialLoading ? "true" : undefined}
          >
            {!isInitialLoading && totalCount === 0 ? (
              renderEmptyBody()
            ) : (
              <div
                class="ap-table-scroll-sizer"
                style={useVirtualization ? { height: `${scrollContentHeight}px` } : undefined}
              >
                <table class="ap-table-grid border-collapse text-left text-sm">
                  <TableColGroup columns={columns} />
                  <TableHeader
                    columns={columns}
                    sortKey={table.sortKey}
                    sortDir={table.sortDir}
                    onSort={table.toggleSort}
                  />
                  <tbody>{renderBodyRows()}</tbody>
                  {printing && showColumnTotals ? (
                    <tfoot class="ap-table-print-totals">
                      <tr>{columns.map((column, index) => renderTotalCell(column, index))}</tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            )}
          </div>
          {showColumnTotals ? (
            <div
              class="ap-table-footer"
              style={tableMinWidth ? { ["--ap-table-min-width" as string]: tableMinWidth } : undefined}
              aria-label="Column totals"
            >
              <div ref={footerShiftRef} class="ap-table-footer__shift">
                <table class="ap-table-grid border-collapse text-left text-sm">
                  <TableColGroup columns={columns} />
                  <tbody>
                    <tr>{columns.map((column, index) => renderTotalCell(column, index))}</tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          <TableScrollbars
            viewportRef={scrollRef}
            revision={`${scrollContentHeight}:${tableMinWidth ?? ""}:${displayCount}:${columns.length}`}
          />
        </div>
      )}
      {!useMobileCards && !showSearchBar ? (
        <p class="ap-table-row-count">
          <span>{isInitialLoading ? "Loading..." : countLabel(totalCount)}</span>
          {busy ? <span class="ap-table-row-count__spinner" role="status" aria-label="Loading rows" /> : null}
        </p>
      ) : null}
    </div>
  );
}
