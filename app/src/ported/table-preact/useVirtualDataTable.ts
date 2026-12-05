import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { applyColumnFilters, type ColumnFilter } from "./filters";
import { RowCache } from "./rowCache";
import { sortRows, filterRows, type TableColumn } from "./table";

const DEFAULT_SEARCH_DEBOUNCE_MS = 300;

function buildResultCacheKey<T extends Record<string, unknown>>(
  rows: T[],
  q: string,
  sortKey: (keyof T & string) | null,
  sortDir: number,
  columnFilters: ColumnFilter<T>[],
  rowId: (keyof T & string) | undefined,
): string {
  const idKey = rowId ?? ("id" as keyof T & string);
  const firstId = rows.length > 0 ? String(rows[0][idKey] ?? "") : "";
  const lastId = rows.length > 0 ? String(rows[rows.length - 1][idKey] ?? "") : "";
  return JSON.stringify({
    q,
    sortKey,
    sortDir,
    rowsLen: rows.length,
    firstId,
    lastId,
    filters: columnFilters.map((filter) => [filter.columnKey, filter.operator, filter.value]),
  });
}

export function useVirtualDataTable<T extends Record<string, unknown>>(
  rows: T[],
  columns: TableColumn<T>[],
  columnFilters: ColumnFilter<T>[] = [],
  rowId?: keyof T & string,
  searchDebounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
  controlledSearch?: {
    query: string;
    onQueryChange: (value: string) => void;
  },
  controlledSort?: {
    sortKey: (keyof T & string) | null;
    sortDir: number;
    toggleSort: (key: keyof T & string) => void;
  },
  preserveSlots = false,
  searchText?: (row: T) => unknown,
  customSort?: (rows: T[], key: keyof T & string, dir: number) => T[],
) {
  const [internalQ, setInternalQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [internalSortKey, setInternalSortKey] = useState<(keyof T & string) | null>(null);
  const [internalSortDir, setInternalSortDir] = useState(1);
  const resultCache = useRef(new RowCache<T[]>(64));
  const prevRows = useRef<T[] | null>(null);
  const contentGen = useRef(0);

  const q = controlledSearch?.query ?? internalQ;
  const setSearchValue = controlledSearch?.onQueryChange ?? setInternalQ;
  const sortKey = controlledSort?.sortKey ?? internalSortKey;
  const sortDir = controlledSort?.sortDir ?? internalSortDir;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q), searchDebounceMs);
    return () => window.clearTimeout(timer);
  }, [q, searchDebounceMs]);

  const filtered = useMemo(() => {
    if (preserveSlots) return rows;
    if (rows !== prevRows.current) {
      const prev = prevRows.current;
      if (!prev || prev.length !== rows.length || rows.some((row, index) => row !== prev[index])) {
        contentGen.current += 1;
      }
      prevRows.current = rows;
    }
    const cacheKey = `${contentGen.current}\0${buildResultCacheKey(rows, debouncedQ, sortKey, sortDir, columnFilters, rowId)}`;
    return resultCache.current.get(cacheKey, () => {
      const byColumns = applyColumnFilters(rows, columnFilters);
      const bySearch = filterRows(byColumns, debouncedQ, columns, searchText);
      if (customSort && sortKey) return customSort(bySearch, sortKey, sortDir);
      return sortRows(bySearch, sortKey, sortDir);
    });
  }, [rows, columnFilters, debouncedQ, columns, sortKey, sortDir, rowId, preserveSlots, searchText, customSort]);

  function toggleSort(key: keyof T & string) {
    if (controlledSort) {
      controlledSort.toggleSort(key);
      return;
    }
    if (internalSortKey === key) {
      setInternalSortDir((dir) => -dir);
    } else {
      setInternalSortKey(key);
      setInternalSortDir(1);
    }
  }

  function setSearch(value: string) {
    setSearchValue(value);
  }

  return {
    q,
    debouncedQ,
    sortKey,
    sortDir,
    rows: filtered,
    total: filtered.length,
    toggleSort,
    setSearch,
  };
}
