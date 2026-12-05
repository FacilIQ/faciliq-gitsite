/** @jsxImportSource preact */
import { useEffect, useState } from "preact/hooks";
import { ApiError, maestroGet } from "../../api";
import { rememberCompany } from "../../lib/contractorCompany";
import { App } from "./app";
import { useNavigate } from "react-router-dom";
import { projectHref, setNavigator } from "./lib/links";
import type { ContractorProjectsPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount for a contractor record's Projects tab (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/all-contractor-projects). The payload comes from
 * GET /b/faciliqMaestro?action=contractorProjects&contractorId=<id> instead of #ap-data.
 * Each row opens the contractor project page (/contractor/<id>/projects/<entryId>), where the
 * contractor answers, bids, uploads and raises change orders.
 * Styles and Tailwind utilities are scoped under #ap-root[data-app="contractor-projects"].
 */

type LoadState =
  | { status: "loading" }
  | { status: "ready"; payload: ContractorProjectsPayload }
  | { status: "notActivated" }
  | { status: "notFound" }
  | { status: "error"; message: string };

export function ContractorProjectsRoute({ contractorId }: { contractorId: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();
  useEffect(() => {
    setNavigator((path) => navigate(path));
    return () => setNavigator(null);
  }, [navigate]);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    maestroGet<ContractorProjectsPayload>("contractorProjects", { contractorId })
      .then((payload) => {
        if (!alive) return;
        if (!payload || !Array.isArray(payload.rows)) {
          setState({ status: "error", message: "The page sent no rows." });
          return;
        }
        rememberCompany(contractorId);
        // Each row opens the contractor project page in the app (the classic edit page is linked from there).
        const rows = payload.rows.map((row) => ({ ...row, viewUrl: projectHref(contractorId, row.id) }));
        setState({ status: "ready", payload: { ...payload, rows } });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const err = error instanceof ApiError ? error : null;
        if (err?.code === "NOT_ACTIVATED") setState({ status: "notActivated" });
        else if (err?.status === 404 || err?.code === "NOT_FOUND" || err?.code === "FORBIDDEN") setState({ status: "notFound" });
        else setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      alive = false;
    };
  }, [contractorId, attempt]);

  return (
    <div id="ap-root" data-app="contractor-projects">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">Projects</h1>
            </div>
          </div>
        </div>
      </header>
      {state.status === "loading" ? (
        <div class="ap-route-state" role="status">
          Loading projects…
        </div>
      ) : state.status === "notActivated" ? (
        <div class="ap-route-state" role="alert">
          <strong>Your account is not activated yet.</strong> Your projects show here once FacilIQ activates your account.
        </div>
      ) : state.status === "notFound" ? (
        <div class="ap-route-state" role="alert">
          This company is not available for your account.
        </div>
      ) : state.status === "error" ? (
        <div class="ap-route-state ap-route-state--error" role="alert">
          <strong>Projects failed to load.</strong> {state.message}{" "}
          <button type="button" class="ap-toolbar-btn" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <App rows={state.payload.rows} error={state.payload.error} />
      )}
    </div>
  );
}
