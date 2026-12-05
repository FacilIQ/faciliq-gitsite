/** @jsxImportSource preact */
import { useEffect, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { ContractorsPage } from "./app";
import { setSpaNavigate } from "./lib/classicLinks";
import { fetchReport, reportUrl, type ReportResult } from "./lib/fetchReport";
import type { ContractorsPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount for the Contractors list (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/contractors-report). Styles and Tailwind utilities are scoped under
 * #ap-root[data-app="contractors"]. The payload comes from the Maestro endpoint instead of #ap-data.
 */

const REQUEST_URL = reportUrl("contractors");

type LoadState = { status: "loading" } | ReportResult<ContractorsPayload>;

export function ContractorsRoute() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();

  // Row and name clicks open the contractor in the SPA (/contractors/<id>).
  useEffect(() => {
    setSpaNavigate((path) => navigate(path));
    return () => setSpaNavigate(null);
  }, [navigate]);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchReport<ContractorsPayload>(REQUEST_URL, controller.signal)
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
  }, [attempt]);

  return (
    <div id="ap-root" data-app="contractors">
      {state.status === "loading" ? (
        <div class="ap-route-state" role="status">
          Loading contractors…
        </div>
      ) : state.status === "forbidden" ? (
        <div class="ap-route-state" role="alert">
          Not available for your account.
        </div>
      ) : state.status === "error" ? (
        <div class="ap-route-state ap-route-state--error" role="alert">
          <strong>Contractors failed to load.</strong> {state.message}{" "}
          <button type="button" class="ap-toolbar-btn" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <ContractorsPage rows={state.payload.rows} inviteHref={state.payload.inviteHref ?? ""} error={state.payload.error} />
      )}
    </div>
  );
}
