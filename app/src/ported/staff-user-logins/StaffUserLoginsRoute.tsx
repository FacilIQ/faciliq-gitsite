/** @jsxImportSource preact */
import { useEffect, useState } from "preact/hooks";
import { App } from "./app";
import type { LoginsPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount for Reports > Other > Staff User Logins (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/staff-user-logins). As on the classic page, the rows come from
 * /b/reportsEndpoint?action=staffUserLogins (a read), which decides whose logins the viewer may
 * see and refuses single-property and untitled users (`denied`). The classic page is open to staff
 * only; here the route is a staff route (contractors never reach it).
 */

const DATA_URL = "/b/reportsEndpoint?action=staffUserLogins";

type State = { status: "loading" } | { status: "ready"; payload: LoginsPayload } | { status: "error"; message: string };

export function StaffUserLoginsRoute() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    document.title = "Staff User Logins · FacilIQ";
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetch(DATA_URL, { credentials: "same-origin", headers: { Accept: "application/json" }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`The report data request failed (${response.status}).`);
        const payload = (await response.json()) as LoginsPayload;
        if (!payload || !Array.isArray(payload.rows)) throw new Error("The report sent no rows.");
        if (!controller.signal.aborted) setState({ status: "ready", payload });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div id="ap-root" data-app="staff-user-logins">
      {state.status === "loading" ? (
        <div class="ap-route-state" role="status">
          Loading staff logins…
        </div>
      ) : state.status === "error" ? (
        <div class="ap-route-state ap-route-state--error" role="alert">
          <strong>Staff User Logins failed to load.</strong> {state.message}{" "}
          <button type="button" class="ap-toolbar-btn" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <App {...state.payload} />
      )}
    </div>
  );
}
