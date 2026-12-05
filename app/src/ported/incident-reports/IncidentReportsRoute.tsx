/** @jsxImportSource preact */
import { useCallback, useEffect, useState } from "preact/hooks";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IncidentReportsPage } from "./app";
import { fetchIncidentReports, PayloadError, type ScopeParams } from "./lib/fetchReport";
import { isPlainClick, spaLink } from "./lib/spaLinks";
import type { IncidentReportsPayload } from "./types";
import { INCIDENT_VIEWS, viewParam, viewBySlug, type IncidentViewDef } from "./views";
import "./styles.css";

/*
 * GitSite mount for the Incident Reports pages (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/incident-reports-report). Styles are scoped under
 * #ap-root[data-app="incident-reports"]. Data comes from the same-origin Maestro endpoint (the
 * payload the merge report embedded in #ap-data). The report is read-only: it makes no writes.
 */

const SCOPE_KEYS = ["from", "to", "setlocation"] as const;

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string; forbidden: boolean }
  | { kind: "ready"; payload: IncidentReportsPayload };

function ViewTabs({ active, query, navigate }: { active: IncidentViewDef | undefined; query: string; navigate: (path: string) => void }) {
  return (
    <nav class="ir-views" aria-label="Incident report views">
      {INCIDENT_VIEWS.map((v) => {
        const link = spaLink(v.path + query);
        const current = v === active;
        return (
          <a
            key={v.slug}
            class={`ir-view${current ? " ir-view--active" : ""}`}
            href={link.href}
            aria-current={current ? "page" : undefined}
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              navigate(link.path);
            }}
          >
            {v.label}
          </a>
        );
      })}
    </nav>
  );
}

export function IncidentReportsRoute({ view }: { view: string }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const def = viewBySlug(view);
  const scope: ScopeParams = {
    from: searchParams.get("from") ?? "",
    to: searchParams.get("to") ?? "",
    setlocation: searchParams.get("setlocation") ?? "",
  };
  const hasScopeParams = SCOPE_KEYS.some((key) => searchParams.has(key));
  // The date range and location carry over between the view tabs.
  const scopeQuery = (() => {
    const params = new URLSearchParams();
    for (const key of SCOPE_KEYS) if (scope[key]) params.set(key, scope[key]);
    const text = params.toString();
    return text ? `?${text}` : "";
  })();

  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    if (!def) return;
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchIncidentReports(viewParam(def), scope, controller.signal)
      .then((payload) => setState({ kind: "ready", payload }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const forbidden = error instanceof PayloadError && error.status === 403;
        const message = forbidden ? "Not available for your account" : error instanceof Error ? error.message : String(error);
        setState({ kind: "error", message, forbidden });
      });
    return () => controller.abort();
    // scope is rebuilt each render; its three strings are the real dependencies.
  }, [def, scope.from, scope.to, scope.setlocation]);

  const onScope = useCallback(
    (params: Partial<ScopeParams>) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(params)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      });
    },
    [setSearchParams],
  );

  const go = useCallback((path: string) => navigate(path), [navigate]);

  return (
    <div id="ap-root" data-app="incident-reports">
      <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
        <ViewTabs active={def} query={scopeQuery} navigate={go} />
        {!def ? (
          <div class="ap-route-state ap-route-state--error" role="alert">
            <strong>Unknown incident report view.</strong> Pick one of the views above.
          </div>
        ) : state.kind === "loading" ? (
          <p class="ap-route-state" role="status">
            Loading incident reports…
          </p>
        ) : state.kind === "error" ? (
          <div class="ap-route-state ap-route-state--error" role="alert">
            {state.forbidden ? (
              <strong>{state.message}</strong>
            ) : (
              <>
                <strong>Incident reports failed to load.</strong>
                <br />
                {state.message}
              </>
            )}
          </div>
        ) : (
          <>
            {state.payload.view !== def.irView ? (
              // The server falls back to the default view when it does not know the view.
              <div class="ap-route-state ap-route-state--warn" role="status">
                Showing “{state.payload.title}” instead of “{def.label}”: the server did not recognise this view.
              </div>
            ) : null}
            <IncidentReportsPage payload={state.payload} navigate={go} onScope={onScope} hasScopeParams={hasScopeParams} />
          </>
        )}
      </div>
    </div>
  );
}
