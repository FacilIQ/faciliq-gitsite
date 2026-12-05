import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { Project, ProjectTabId } from "../types";
import { fetchProjectPage } from "./fetchPayload";
import { pageOffsetsForRange, PROJECT_PAGE_SIZE } from "./projectPageParams";
import { deriveTabFromAll, emptyTabRows, loadedProjects, mergeProjectPage, type TabRows } from "./projectPages";
import { EMPTY_PROJECT_VIEW, serializeProjectView, type ProjectView } from "./projectView";

const SOURCE_TABS: ProjectTabId[] = ["capex", "rm"];

/**
 * Rows for one report view, fetched a page at a time in the server's final order.
 * The server filters, searches, and sorts, so a page never changes once it lands.
 */
export function useProjectPages(options: { view: ProjectView; enabled: boolean }) {
  const { view, enabled } = options;
  const viewKey = serializeProjectView(view);
  const [rows, setRows] = useState<TabRows>(emptyTabRows);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  // Keyed by the whole view, so going back to a filter or sort costs nothing.
  const cache = useRef(new Map<string, TabRows>());
  const inflight = useRef(new Set<string>());
  const [, setInflightVersion] = useState(0);
  const viewRef = useRef({ key: viewKey, view });
  viewRef.current = { key: viewKey, view };

  const publish = useCallback((key: string, next: TabRows) => {
    cache.current.set(key, next);
    if (viewRef.current.key === key) setRows(next);
  }, []);

  const fetchOffset = useCallback(
    async (offset: number) => {
      if (!enabled) return;
      const { key, view: target } = viewRef.current;
      const before = cache.current.get(key) ?? emptyTabRows();
      if (before.loadedOffsets.has(offset)) return;
      if (before.total != null && offset >= before.total) return;
      const flight = `${key}\0${offset}`;
      if (inflight.current.has(flight)) return;
      inflight.current.add(flight);
      setInflightVersion((version) => version + 1);

      // A failed page stays unloaded, so scrolling back to it or reopening the view asks again.
      try {
        const payload = await fetchProjectPage({ offset, limit: PROJECT_PAGE_SIZE, view: target });
        if (payload.error) throw new Error(payload.error);
        const current = cache.current.get(key) ?? emptyTabRows();
        publish(key, {
          slots: mergeProjectPage(current.slots, payload.offset ?? offset, payload.projects),
          hasMore: payload.hasMore ?? false,
          complete: false,
          loadedOffsets: new Set(current.loadedOffsets).add(offset),
          total: payload.total ?? current.total,
        });
        if (viewRef.current.key === key) setError(null);
      } catch (caught) {
        if (viewRef.current.key === key) {
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      } finally {
        inflight.current.delete(flight);
        setInflightVersion((version) => version + 1);
        if (offset === 0 && viewRef.current.key === key) setLoading(false);
      }
    },
    [enabled, publish],
  );

  useEffect(() => {
    if (!enabled) return;
    setError(null);
    const cached = cache.current.get(viewKey);
    if (cached && cached.loadedOffsets.has(0)) {
      setRows(cached);
      setLoading(false);
      return;
    }
    setRows(emptyTabRows());
    setLoading(true);
    void fetchOffset(0);
  }, [enabled, fetchOffset, viewKey]);

  const needRows = useCallback(
    (startIndex: number, endIndex: number) => {
      if (!enabled) return;
      for (const offset of pageOffsetsForRange(startIndex, endIndex)) {
        void fetchOffset(offset);
      }
    },
    [enabled, fetchOffset],
  );

  const flightPrefix = `${viewKey}\0`;
  const fetching = enabled && [...inflight.current].some((flight) => flight.startsWith(flightPrefix));

  return { slots: rows.slots, total: rows.total, hasMore: rows.hasMore, loading, fetching, error, needRows, viewKey };
}

/**
 * Every project in a tab, unfiltered, for column totals, filter choices, export, and the
 * phone list. It loads behind the paged table and never replaces its rows.
 *
 * Rows carry paid/pending invoice flags only when `withInvoices` is set, which the Invoice state
 * filter needs. Reading invoices adds a blank invoice entry to every record that has none, so a
 * plain load must not do it; turning the filter on loads a second copy that does.
 */
export function useTabDataset(options: { tab: ProjectTabId; enabled: boolean; withInvoices?: boolean }) {
  const { tab, enabled } = options;
  const withInvoices = options.withInvoices === true;
  const [rows, setRows] = useState<Project[]>([]);
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, TabRows>());
  const inflight = useRef(new Set<string>());
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const invoicesRef = useRef(withInvoices);
  invoicesRef.current = withInvoices;
  const slot = (target: ProjectTabId, invoices: boolean) => `${target}${invoices ? "+invoices" : ""}`;

  const show = useCallback((target: ProjectTabId) => {
    if (tabRef.current !== target) return false;
    const invoices = invoicesRef.current;
    const cached =
      cache.current.get(slot(target, invoices)) ?? deriveTabFromAll(cache.current.get(slot("all", invoices)), target);
    if (!cached?.complete) return false;
    setRows(loadedProjects(cached.slots));
    setComplete(true);
    setLoading(false);
    return true;
  }, []);

  const load = useCallback(
    (target: ProjectTabId, invoices: boolean) => {
      const key = slot(target, invoices);
      if (inflight.current.has(key)) return;
      inflight.current.add(key);
      setLoading(true);
      setError(null);
      fetchProjectPage({ offset: 0, limit: null, invoices, view: { ...EMPTY_PROJECT_VIEW, source: target } })
        .then((payload) => {
          if (payload.error) throw new Error(payload.error);
          cache.current.set(key, {
            ...emptyTabRows(),
            slots: payload.projects,
            hasMore: false,
            complete: true,
            total: payload.projects.length,
          });
          if (target === "all") {
            for (const source of SOURCE_TABS) {
              const derived = deriveTabFromAll(cache.current.get(key), source);
              if (derived) cache.current.set(slot(source, invoices), derived);
            }
          }
        })
        .catch((caught) => {
          if (tabRef.current === target && invoicesRef.current === invoices) {
            setError(caught instanceof Error ? caught.message : String(caught));
          }
        })
        .finally(() => {
          inflight.current.delete(key);
          const current = tabRef.current;
          if (show(current)) return;
          if (current === target && invoicesRef.current === invoices) setLoading(false);
          // The source tab was waiting on this All load, which came back without it.
          else if (target === "all" && invoicesRef.current === invoices) load(current, invoices);
        });
    },
    [show],
  );

  useEffect(() => {
    if (!enabled) return;
    if (show(tab)) return;
    setRows([]);
    setComplete(false);
    // An All load already in flight answers the source tabs too.
    if (tab !== "all" && inflight.current.has(slot("all", withInvoices))) {
      setLoading(true);
      return;
    }
    load(tab, withInvoices);
  }, [attempt, enabled, load, show, tab, withInvoices]);

  // Clearing the error in the same update keeps a queued Export or Print from being dropped as failed.
  const retry = useCallback(() => {
    setError(null);
    setAttempt((count) => count + 1);
  }, []);

  return { rows, complete, loading, error, retry };
}
