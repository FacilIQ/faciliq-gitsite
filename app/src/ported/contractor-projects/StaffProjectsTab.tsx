/** @jsxImportSource preact */
import { useEffect, useState } from "preact/hooks";
import { ApiError, maestroGet } from "../../api";
import { App } from "./app";
import { classicRecordUrl } from "./lib/links";
import type { ContractorProjectsPayload } from "./types";
import "./styles.css";

/*
 * The Projects tab of the staff contractor view (/contractors/:id): the same table as the
 * contractor-facing Projects page, from GET /b/faciliqMaestro?action=staffContractorProjects
 * (staff gate: the contractor is on the caller's Contractors list). Read-only: every row opens its
 * RFP entry on the classic site, in a new tab.
 */

type LoadState =
  | { status: "loading" }
  | { status: "ready"; payload: ContractorProjectsPayload }
  | { status: "error"; message: string };

export function StaffProjectsTab({ contractorId }: { contractorId: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    maestroGet<ContractorProjectsPayload>("staffContractorProjects", { contractorId })
      .then((payload) => {
        if (!alive) return;
        if (!payload || !Array.isArray(payload.rows)) {
          setState({ status: "error", message: "The page sent no rows." });
          return;
        }
        const rows = payload.rows.map((row) => ({ ...row, viewUrl: classicRecordUrl(row.viewUrl) }));
        setState({ status: "ready", payload: { ...payload, rows } });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const message = error instanceof ApiError || error instanceof Error ? error.message : String(error);
        setState({ status: "error", message });
      });
    return () => {
      alive = false;
    };
  }, [contractorId, attempt]);

  return (
    <div id="ap-root" data-app="contractor-projects">
      {state.status === "loading" ? (
        <div class="ap-route-state" role="status">
          Loading projects…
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
