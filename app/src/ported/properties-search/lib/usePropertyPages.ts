import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { Property } from "../types";
import { fetchPropertyPage } from "./fetchPayload";
import { PROPERTY_PAGE_SIZE, propertyPageSearch, type PropertyPageQuery } from "./propertyPageParams";

function useDebounced(value: string, ms: number): string {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setCurrent(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return current;
}

function mergeRows(current: Property[], incoming: Property[]): Property[] {
  const seen = new Set(current.map((row) => row.id));
  const next = current.slice();
  for (const row of incoming) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    next.push(row);
  }
  return next;
}

/**
 * The table's rows, one server page at a time. Text filters wait 300ms.
 * Category, sort, and dropdowns apply on the next request immediately.
 */
export function usePropertyPages(options: { query: PropertyPageQuery; enabled: boolean }) {
  const { enabled, query } = options;
  const debouncedText = useDebounced(
    JSON.stringify({
      q: query.q,
      address: query.filters.address,
      propertyNumber: query.filters.propertyNumber,
      propertyContact: query.filters.propertyContact,
    }),
    300,
  );
  const text = JSON.parse(debouncedText) as {
    q: string;
    address: string;
    propertyNumber: string;
    propertyContact: string;
  };
  const request: PropertyPageQuery = {
    tab: query.tab,
    sortKey: query.sortKey,
    sortDir: query.sortDir,
    q: text.q,
    filters: {
      ...query.filters,
      address: text.address,
      propertyNumber: text.propertyNumber,
      propertyContact: text.propertyContact,
    },
  };
  const viewKey = propertyPageSearch(request);

  const [rows, setRows] = useState<Property[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(enabled);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestRef = useRef(request);
  requestRef.current = request;
  const viewRef = useRef(viewKey);
  viewRef.current = viewKey;
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const rowsRef = useRef<Property[]>([]);
  const inflight = useRef<string | null>(null);

  const load = useCallback(
    async (append: boolean) => {
      if (!enabled) return;
      const key = viewRef.current;
      const cursor = append ? cursorRef.current : null;
      if (append && !cursor) return;
      const flight = `${key}\0${cursor ?? ""}`;
      if (inflight.current === flight) return;
      inflight.current = flight;
      setFetching(true);
      try {
        const payload = await fetchPropertyPage({ ...requestRef.current, cursor });
        if (viewRef.current !== key) return;
        if (payload.error) throw new Error(payload.error);
        const incoming = payload.properties ?? [];
        const nextRows = append ? mergeRows(rowsRef.current, incoming) : incoming;
        if (append && nextRows.length === rowsRef.current.length) {
          hasMoreRef.current = false;
          setHasMore(false);
          return;
        }
        rowsRef.current = nextRows;
        cursorRef.current = payload.cursor ?? null;
        hasMoreRef.current = Boolean(payload.hasMore && payload.cursor);
        setRows(nextRows);
        setHasMore(hasMoreRef.current);
        setError(null);
      } catch (caught) {
        if (viewRef.current === key) {
          setError(caught instanceof Error ? caught.message : String(caught));
          if (!append) {
            rowsRef.current = [];
            setRows([]);
            hasMoreRef.current = false;
            setHasMore(false);
          }
        }
      } finally {
        if (inflight.current === flight) inflight.current = null;
        setFetching(false);
        if (!append && viewRef.current === key) setLoading(false);
      }
    },
    [enabled],
  );

  useEffect(() => {
    if (!enabled) return;
    rowsRef.current = [];
    cursorRef.current = null;
    hasMoreRef.current = false;
    setRows([]);
    setHasMore(false);
    setLoading(true);
    setError(null);
    void load(false);
  }, [enabled, load, viewKey]);

  const needRows = useCallback(
    (_start: number, end: number) => {
      if (!enabled || !hasMoreRef.current) return;
      if (end < rowsRef.current.length) return;
      void load(true);
    },
    [enabled, load],
  );

  return {
    rows,
    hasMore,
    loading,
    fetching,
    error,
    needRows,
    viewKey,
    rowCount: rows.length + (hasMore ? PROPERTY_PAGE_SIZE : 0),
  };
}
