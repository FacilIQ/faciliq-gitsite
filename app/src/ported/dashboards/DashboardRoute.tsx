/** @jsxImportSource preact */
import { useEffect, useRef, useState } from "preact/hooks";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, maestroGet } from "../../api";
import { useSession } from "../../session";
import { getLastSearch, persistDateRange, searchFromConfig, serverParams } from "./lib/filters";
import { prepareFragment } from "./lib/fragment";
import { mountDashboard } from "./lib/mountDashboard";
import type { DashboardSpec } from "./spec";

/*
 * GitSite mount for a classic dashboard page (CapEx, R&M, Incidents, Evaluations; see spec.ts). The server
 * renders it:
 *   GET /b/faciliqMaestro?action=dashboard&name=<spec.name>&dashFrag=1&<filters> -> { html }
 * runs the page's own server code (same numbers and scope as the classic page). This route keeps
 * the filters in its URL, prepares the HTML (fragment.ts: scripts and inline handlers removed,
 * chart calls read as data) and runs the ported client (mountDashboard.ts, plus spec.client for a
 * page with its own drill-downs). Each dashboard's
 * styles are scoped under #ap-root[data-app="<spec.appId>"], the shared shell under [data-dash].
 *
 * As on the classic page, the last dashboard this user saw for these filters is kept in
 * localStorage and painted while the fresh one loads.
 *
 * Writes (only on user action, to the classic /b/reportsEndpoint like the classic page): Apply
 * saves the date range and the last search; Save / Delete change saved searches; opening the
 * page with no `applied` param restores the last search (and its date range).
 */

const CACHE_MAX = 8;

function cacheRead(key: string): string | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.html === "string" ? parsed.html : null;
  } catch {
    return null;
  }
}

function cacheWrite(prefix: string, key: string, html: string): void {
  try {
    if (html.length > 1_500_000) return;
    const store = window.localStorage;
    const indexKey = prefix + "index";
    let index: string[] = [];
    try {
      index = JSON.parse(store.getItem(indexKey) || "[]");
    } catch {
      index = [];
    }
    index = index.filter((k) => k !== key);
    index.push(key);
    while (index.length > CACHE_MAX) {
      const old = index.shift();
      if (old) store.removeItem(old);
    }
    store.setItem(key, JSON.stringify({ t: Date.now(), html }));
    store.setItem(indexKey, JSON.stringify(index));
  } catch {
    // Storage full or off: the dashboard still shows, it is just not kept.
  }
}

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string; forbidden: boolean }
  | { kind: "ready" };

export function DashboardRoute({ spec }: { spec: DashboardSpec }) {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [searchParams] = useSearchParams();
  const { session } = useSession();
  const userId = session?.userId || "";
  const params = serverParams(spec, searchParams);
  const paramsKey = JSON.stringify(params);
  const search = searchParams.toString();
  const cacheKey = `${spec.cachePrefix}${userId}:${paramsKey}`;

  const [html, setHtml] = useState<string | null>(() => cacheRead(cacheKey));
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const mountRef = useRef<HTMLDivElement>(null);
  const restoreChecked = useRef(false);

  // Classic restoreLastSearchIfFresh: a visit without `applied` reopens the last search.
  useEffect(() => {
    if (restoreChecked.current) return;
    restoreChecked.current = true;
    if (searchParams.has("applied")) return;
    let alive = true;
    void getLastSearch(spec).then((config) => {
      if (!alive || !config) return;
      const next = searchFromConfig(spec, config, new URLSearchParams(window.location.search), true);
      const go = () => alive && navigateRef.current(`${spec.path}?${next.toString()}`, { replace: true });
      // Classic restoreLastSearchIfFresh saves the stored range as it is, blank included.
      persistDateRange(spec, config.minDate || "", config.maxDate || "").then(go, go);
    });
    return () => {
      alive = false;
    };
    // Once per mount, like the classic page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    const cached = cacheRead(cacheKey);
    setHtml(cached);
    setState({ kind: "loading" });
    maestroGet<{ html: string; redirect?: string }>("dashboard", { name: spec.name, dashFrag: "1", ...JSON.parse(paramsKey) })
      .then((data) => {
        if (!alive) return;
        // No access to this dashboard: the classic page sends the user to the first one they can open.
        // `applied` keeps that page from restoring (and re-saving) a last search on arrival.
        if (typeof data?.redirect === "string" && /^\/dashboards\/[a-z]+$/.test(data.redirect)) {
          navigateRef.current(`${data.redirect}?applied=1`, { replace: true });
          return;
        }
        const fresh = typeof data?.html === "string" ? data.html : "";
        if (!fresh.trim()) throw new ApiError("The dashboard did not render.");
        cacheWrite(spec.cachePrefix, cacheKey, fresh);
        setHtml((prev) => (prev === fresh ? prev : fresh));
        setState({ kind: "ready" });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const forbidden = error instanceof ApiError && (error.status === 403 || error.code === "FORBIDDEN");
        const message = forbidden ? "Not available for your account" : error instanceof Error ? error.message : String(error);
        setState({ kind: "error", message, forbidden });
      });
    return () => {
      alive = false;
    };
  }, [spec, cacheKey, paramsKey]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    if (html == null) {
      // New filters with nothing saved for them: no stale dashboard while the fresh one loads.
      el.replaceChildren();
      return;
    }
    // The filter panel may be open when fresh numbers arrive. Keep it open (classic dashShell).
    const wasOpen = (el.querySelector("#filterPanel") as HTMLElement | null)?.style.display === "block";
    const prepared = prepareFragment(html);
    el.replaceChildren(prepared.root);
    if (wasOpen) {
      const panel = el.querySelector<HTMLElement>("#filterPanel");
      if (panel) panel.style.display = "block";
    }
    const dispose = mountDashboard(el, {
      spec,
      charts: prepared.charts,
      supervisorName: prepared.supervisorName,
      search: new URLSearchParams(search),
      basePath: spec.path,
      navigate: (path) => navigateRef.current(path),
    });
    const disposeClient = spec.client
      ? spec.client(el, { html, search: new URLSearchParams(search), basePath: spec.path, navigate: (path) => navigateRef.current(path) })
      : () => undefined;
    return () => {
      disposeClient();
      dispose();
    };
  }, [spec, html, search]);

  const refreshing = state.kind === "loading" && html != null;
  return (
    <div id="ap-root" data-app={spec.appId} data-dash="">
      <div class="cdash-page">
        <div class="cdash-head">
          <h1 class="cdash-title">{spec.title}</h1>
          {refreshing ? <span class="cdash-status">Updating…</span> : null}
        </div>
        {state.kind === "error" ? (
          <div class={`cdash-notice${state.forbidden ? "" : " cdash-notice--error"}`} role="alert">
            {state.message}
          </div>
        ) : null}
        {html == null && state.kind === "loading" ? <div class="cdash-notice">Loading the dashboard…</div> : null}
        <div ref={mountRef} class={refreshing ? "cdash-body is-refreshing" : "cdash-body"} />
      </div>
    </div>
  );
}
