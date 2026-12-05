/** @jsxImportSource preact */
import { useEffect, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { AppPage } from "./app";
import { fetchActionItems, PayloadError } from "./lib/fetchPayload";
import { isPlainClick, setSpaNavigate } from "./lib/spaLinks";
import type { ActionItemsPayload } from "./types";
import "./styles.css";

/*
 * GitSite mount for the Action Items report (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/action-items-report). The app's styles are scoped under
 * #ap-root[data-app="action-items"]. Data comes from the same-origin Maestro endpoint
 * (the same payload the merge report embedded in <script id="air-data">). The report is
 * read-only: it makes no writes.
 */

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string; forbidden: boolean }
  | { kind: "ready"; payload: ActionItemsPayload; now: Date };

export function ActionItemsRoute() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    setSpaNavigate((path) => navigate(path));
    return () => setSpaNavigate(null);
  }, [navigate]);

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: "loading" });
    fetchActionItems(controller.signal)
      .then((payload) => setState({ kind: "ready", payload, now: new Date() }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const forbidden = error instanceof PayloadError && error.status === 403;
        const message = forbidden
          ? "Not available for your account"
          : error instanceof Error
            ? error.message
            : String(error);
        setState({ kind: "error", message, forbidden });
      });
    return () => controller.abort();
  }, []);

  // Plain clicks on in-app record links go through the router instead of a full reload.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !isPlainClick(event)) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank") return;
      const href = target.getAttribute("href") ?? "";
      if (!href.startsWith("/properties/")) return;
      event.preventDefault();
      navigate(href);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [navigate]);

  return (
    <div id="ap-root" data-app="action-items" ref={rootRef}>
      {state.kind === "loading" ? (
        <div class="air-page">
          <p class="air-state" role="status">
            Loading action items…
          </p>
        </div>
      ) : state.kind === "error" ? (
        <div class="air-page">
          <div class={"air-state air-state--error" + (state.forbidden ? " air-state--forbidden" : "")} role="alert">
            {state.forbidden ? (
              <strong>{state.message}</strong>
            ) : (
              <>
                <strong>Action Items report failed to load.</strong>
                <br />
                {state.message}
              </>
            )}
          </div>
        </div>
      ) : (
        <AppPage
          items={state.payload.items}
          people={state.payload.people ?? []}
          properties={state.payload.properties ?? []}
          now={state.now}
        />
      )}
    </div>
  );
}
