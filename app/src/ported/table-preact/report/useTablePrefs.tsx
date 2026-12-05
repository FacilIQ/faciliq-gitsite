/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { toggleColumnKey } from "./ColumnVisibilityMenu";
import {
  EMPTY_TABLE_PREFS,
  fetchTablePrefs,
  mergeSavedColumns,
  postTablePrefs,
  restoreVisibleKeys,
  type TablePrefs,
} from "./tablePrefs";
import "./prefs.css";

const SAVE_DEBOUNCE_MS = 500;
const LOAD_TIMEOUT_MS = 1500;

export interface TablePrefsApi {
  /** True once the saved prefs arrived, or the load gave up and the table uses its defaults. */
  loaded: boolean;
  /** What was stored when the table opened. Seed column and filter state from it once. */
  initial: TablePrefs;
  rememberFilters: boolean;
  saveColumns: (toggleable: readonly string[], visible: ReadonlySet<string>) => void;
  /** Forget the saved columns, so the table opens with its defaults. */
  resetColumns: () => void;
  /** Turning it on stores `filters` now; turning it off forgets the stored filters. */
  setRememberFilters: (on: boolean, filters: unknown) => void;
  /** Store the applied filters. Does nothing while Remember my filters is off. */
  saveFilters: (filters: unknown) => void;
}

/** For tables rendered without prefs (unit tests, the Vite preview, a table out of scope). */
export const NO_TABLE_PREFS: TablePrefsApi = {
  loaded: true,
  initial: EMPTY_TABLE_PREFS,
  rememberFilters: false,
  saveColumns: () => {},
  resetColumns: () => {},
  setRememberFilters: () => {},
  saveFilters: () => {},
};

/**
 * One table's remembered columns and filters for the signed-in user, saved automatically
 * (debounced) to /b/tablePrefs. `tableId` null turns it off. Any failure leaves the table
 * on its defaults; it never blocks the page.
 */
export function useTablePrefs(tableId: string | null, endpoint?: string): TablePrefsApi {
  const [loaded, setLoaded] = useState(tableId === null);
  const [initial, setInitial] = useState<TablePrefs>(EMPTY_TABLE_PREFS);
  const [rememberFilters, setRememberState] = useState(false);
  const current = useRef<TablePrefs>(EMPTY_TABLE_PREFS);
  const timer = useRef<number | null>(null);
  const pending = useRef(false);
  // Only after a successful load: a timed-out or failed load must not overwrite what is stored.
  const canWrite = useRef(false);

  useEffect(() => {
    if (tableId === null) return;
    const controller = new AbortController();
    const giveUp = window.setTimeout(() => {
      controller.abort();
      setLoaded(true);
    }, LOAD_TIMEOUT_MS);
    fetchTablePrefs(tableId, controller.signal, endpoint)
      .then((prefs) => {
        if (controller.signal.aborted) return;
        current.current = prefs;
        canWrite.current = true;
        setInitial(prefs);
        setRememberState(prefs.rememberFilters);
      })
      .catch(() => {
        // Defaults for this visit.
      })
      .finally(() => {
        window.clearTimeout(giveUp);
        setLoaded(true);
      });
    return () => {
      window.clearTimeout(giveUp);
      controller.abort();
    };
  }, [tableId, endpoint]);

  const flush = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (!pending.current || tableId === null) return;
    pending.current = false;
    postTablePrefs(tableId, current.current, endpoint).catch(() => {
      // The next change tries again.
    });
  }, [tableId, endpoint]);

  const update = useCallback(
    (patch: Partial<TablePrefs>) => {
      if (tableId === null || !canWrite.current) return;
      current.current = { ...current.current, ...patch };
      pending.current = true;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, SAVE_DEBOUNCE_MS);
    },
    [tableId, flush],
  );

  // A change made just before leaving still saves.
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  const saveColumns = useCallback(
    (toggleable: readonly string[], visible: ReadonlySet<string>) =>
      update({ columns: mergeSavedColumns(current.current.columns, toggleable, visible) }),
    [update],
  );
  const resetColumns = useCallback(() => update({ columns: null }), [update]);
  const setRememberFilters = useCallback(
    (on: boolean, filters: unknown) => {
      setRememberState(on);
      update({ rememberFilters: on, filters: on ? filters : null });
    },
    [update],
  );
  const saveFilters = useCallback(
    (filters: unknown) => {
      if (current.current.rememberFilters) update({ filters });
    },
    [update],
  );

  return useMemo(
    () => ({ loaded, initial, rememberFilters, saveColumns, resetColumns, setRememberFilters, saveFilters }),
    [loaded, initial, rememberFilters, saveColumns, resetColumns, setRememberFilters, saveFilters],
  );
}

/** Renders `children` once the table's prefs have loaded, so remembered state never flashes. */
export function TablePrefsGate({
  tableId,
  endpoint,
  children,
}: {
  tableId: string | null;
  endpoint?: string;
  children: (prefs: TablePrefsApi) => ComponentChildren;
}) {
  const prefs = useTablePrefs(tableId, endpoint);
  return prefs.loaded ? <>{children(prefs)}</> : null;
}

/**
 * A table's visible-column set, seeded from the saved prefs and saved on every change.
 * `toggleable` is what the Columns menu lists right now; `defaults` the columns a new user sees.
 */
export function useRememberedColumns(
  prefs: TablePrefsApi,
  toggleable: readonly string[],
  defaults: Iterable<string>,
) {
  const [visibleKeys, setVisible] = useState<Set<string>>(() => restoreVisibleKeys(prefs.initial.columns, defaults));
  const latest = useRef({ toggleable, defaults, visibleKeys });
  latest.current = { toggleable, defaults, visibleKeys };
  const setVisibleKeys = useCallback(
    (next: Set<string>) => {
      setVisible(next);
      prefs.saveColumns(latest.current.toggleable, next);
    },
    [prefs],
  );
  const toggle = useCallback(
    (key: string) => setVisibleKeys(toggleColumnKey(latest.current.visibleKeys, key)),
    [setVisibleKeys],
  );
  const reset = useCallback(() => {
    setVisible(new Set(latest.current.defaults));
    prefs.resetColumns();
  }, [prefs]);
  return { visibleKeys, setVisibleKeys, toggle, reset };
}

/** Saves `filters` whenever it changes after the first render (no-op while the toggle is off). */
export function useRememberedFilters(prefs: TablePrefsApi, filters: unknown) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    prefs.saveFilters(filters);
  }, [prefs, filters]);
}
