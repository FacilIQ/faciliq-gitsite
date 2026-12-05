import { useMemo, useState } from "preact/hooks";
import { buildPageButtons, filterRows, sortRows, type TableColumn } from "./table";

export function useDataTable<T extends Record<string, unknown>>(
  rows: T[],
  columns: TableColumn<T>[],
) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSizeValue] = useState(10);
  const [sortKey, setSortKey] = useState<(keyof T & string) | null>(null);
  const [sortDir, setSortDir] = useState(1);

  const filtered = useMemo(
    () => sortRows(filterRows(rows, q, columns), sortKey, sortDir),
    [rows, q, columns, sortKey, sortDir],
  );

  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);
  const start = (current - 1) * size;
  const pageRows = filtered.slice(start, start + size);
  const from = total ? start + 1 : 0;
  const to = Math.min(start + size, total);
  const pageButtons = buildPageButtons(pages, current);

  function toggleSort(key: keyof T & string) {
    if (sortKey === key) {
      setSortDir((d) => -d);
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  function go(target: number) {
    setPage(Math.min(Math.max(1, target), pages));
  }

  function setSearch(value: string) {
    setQ(value);
    setPage(1);
  }

  function setPageSize(value: number) {
    setSizeValue(value);
    setPage(1);
  }

  return {
    q,
    size,
    sortKey,
    sortDir,
    pageRows,
    total,
    pages,
    current,
    from,
    to,
    pageButtons,
    toggleSort,
    go,
    setSearch,
    setPageSize,
  };
}
