/** @jsxImportSource preact */
import { useEffect, useState } from "preact/hooks";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SiteEvaluationsPage } from "./app";
import { fetchReport, reportUrl, type ReportResult } from "./lib/fetchReport";
import { setSpaNavigate } from "./lib/spaLinks";
import type { SiteEvalsPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount for Reports > Site Evaluations (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/site-evaluations-report). Styles and Tailwind utilities are scoped
 * under #ap-root[data-app="site-evaluations"]. The payload comes from the Maestro endpoint
 * instead of #ap-data. Location and date range stay server-side: they ride in this page's URL
 * (setlocation, from, to) and are passed through to the endpoint.
 */

const REPORT_NAME = "siteEvaluations";
const SERVER_PARAMS = ["from", "to", "setlocation"] as const;

type LoadState = { status: "loading" } | ReportResult<SiteEvalsPayload>;

export function SiteEvaluationsRoute() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    setSpaNavigate((path) => navigate(path));
    return () => setSpaNavigate(null);
  }, [navigate]);
  const server: Record<string, string> = {};
  for (const key of SERVER_PARAMS) server[key] = searchParams.get(key)?.trim() ?? "";
  const requestUrl = reportUrl(REPORT_NAME, server);

  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchReport<SiteEvalsPayload>(requestUrl, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.status === "ready" && !Array.isArray(result.payload.rows)) {
          setState({ status: "error", message: "The report sent no rows." });
          return;
        }
        setState(result);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });
    return () => controller.abort();
  }, [requestUrl, attempt]);

  function onServerParams(params: Record<string, string>) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(params)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  }

  const hasServerParams = SERVER_PARAMS.some((key) => searchParams.has(key));

  return (
    <div id="ap-root" data-app="site-evaluations">
      {state.status === "loading" ? (
        <div class="ap-route-state" role="status">
          Loading site evaluations…
        </div>
      ) : state.status === "forbidden" ? (
        <div class="ap-route-state" role="alert">
          Not available for your account.
        </div>
      ) : state.status === "error" ? (
        <div class="ap-route-state ap-route-state--error" role="alert">
          <strong>Site evaluations failed to load.</strong> {state.message}{" "}
          <button type="button" class="ap-toolbar-btn" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <SiteEvaluationsPage
          // A new payload (new range or location) starts the app fresh, as the classic reload did.
          key={requestUrl}
          payload={state.payload}
          onServerParams={onServerParams}
          hasServerParams={hasServerParams}
          navigate={(path) => navigate(path)}
        />
      )}
    </div>
  );
}
