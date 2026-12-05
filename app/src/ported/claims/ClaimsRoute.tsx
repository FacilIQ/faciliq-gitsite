/** @jsxImportSource preact */
import { useCallback, useEffect, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { App } from "./app";
import { ClaimsError, fetchClaims } from "./lib/api";
import type { ClaimsListPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount for the Claims list (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/claims-report). Styles are scoped under #ap-root[data-app="claims"].
 * The classic client already loaded everything from the same-origin /b/claims endpoint; this page
 * makes one read-only call (GET ?action=list) and no writes.
 */

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string; forbidden: boolean }
  | { kind: "ready"; data: ClaimsListPayload };

export function ClaimsRoute() {
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchClaims(controller.signal)
      .then((data) => setState({ kind: "ready", data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // The endpoint answers 403 (JSON) when the viewer has no claims permission.
        const forbidden = error instanceof ClaimsError && error.status === 403;
        const message = forbidden ? "Not available for your account" : error instanceof Error ? error.message : String(error);
        setState({ kind: "error", message, forbidden });
      });
    return () => controller.abort();
  }, []);

  const go = useCallback((path: string) => navigate(path), [navigate]);

  return (
    <div id="ap-root" data-app="claims">
      {state.kind === "loading" ? (
        <div class="ap-wrap">
          <p class="ap-route-state" role="status">
            Loading claims…
          </p>
        </div>
      ) : state.kind === "error" ? (
        <div class="ap-wrap">
          <div class={`cl-notice${state.forbidden ? "" : " cl-notice--error"}`} role="alert">
            {state.forbidden ? <strong>{state.message}</strong> : <>Claims did not load: {state.message}</>}
          </div>
        </div>
      ) : (
        <App data={state.data} navigate={go} />
      )}
    </div>
  );
}
