/** @jsxImportSource preact */
import { useEffect, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { stripBase } from "../../lib/base";
import { App } from "./app";
import { TablePrefsGate } from "../table-preact/report";
import { PROPERTIES_TABLE_ID } from "./lib/propertyTablePrefs";
import { fetchPropertyPage, fetchTabCounts, isAccessDenied } from "./lib/fetchPayload";
import { EMPTY_PROPERTY_FILTERS } from "./lib/propertyFilters";
import { isPlainClick, setSpaNavigate } from "./lib/spaLinks";
import type { PropertyTabCounts } from "./types";
import "./styles.css";

/*
 * GitSite mount for the Properties Search app (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/properties-search-preact). The merge report's server only ever
 * embedded an empty deferred payload, so the SPA mounts the same deferred shell and pages from
 * the same-origin /b/propertiesSearch endpoint. Styles are scoped under
 * #ap-root[data-app="properties-search"].
 *
 * States: the table shows its own loading skeleton while the first page loads; endpoint errors
 * show as the app's warning banner; a 401/403 on the summary request replaces the page with a
 * no-access message.
 */

const ENDPOINT = "/b/propertiesSearch";

export function PropertiesSearchRoute() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [denied, setDenied] = useState(false);
  const [tabCounts, setTabCounts] = useState<PropertyTabCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSpaNavigate((path, options) => navigate(path, options));
    return () => setSpaNavigate(null);
  }, [navigate]);

  // Plain clicks on in-app property links go through the router instead of a full reload.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !isPlainClick(event)) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target === "_blank") return;
      if (target.origin !== window.location.origin) return;
      const path = stripBase(target.pathname);
      if (!path.startsWith("/properties/")) return;
      event.preventDefault();
      navigate(`${path}${target.search}${target.hash}`);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [navigate]);

  // Tab counts (the old main.tsx Root). Runs alongside the first table page; a 401/403 here
  // means the endpoint refuses this user.
  useEffect(() => {
    const controller = new AbortController();
    fetchTabCounts(controller.signal)
      .then((summary) => {
        setTabCounts(summary.tabCounts);
        // One-property users go straight to their property, as the classic page did
        // (redirectSingleProperty). ?list=1 keeps the list, as there.
        const total = Object.values(summary.tabCounts).reduce((sum, n) => sum + (Number(n) || 0), 0);
        if (total === 1 && new URLSearchParams(window.location.search).get("list") !== "1") {
          fetchPropertyPage({ tab: "all", sortKey: "name", sortDir: "asc", q: "", filters: EMPTY_PROPERTY_FILTERS }, controller.signal)
            .then((page) => {
              const only = page.properties.length === 1 ? page.properties[0].id : "";
              if (only) navigate(`/properties/${encodeURIComponent(only)}`, { replace: true });
            })
            .catch(() => {
              /* stay on the list */
            });
        }
        if (summary.error) setError((current) => current ?? summary.error);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        if (isAccessDenied(caught)) {
          setDenied(true);
          return;
        }
        // Counts failing is not fatal: the table still pages on its own.
        setError((current) => current ?? (caught instanceof Error ? caught.message : String(caught)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setCountsLoading(false);
      });
    return () => controller.abort();
  }, [navigate]);

  return (
    <div id="ap-root" ref={rootRef} data-app="properties-search" data-endpoint={ENDPOINT}>
      {denied ? (
        <div class="ap-wrap flex w-full flex-col gap-4">
          <header class="ap-report-header">
            <h1 class="ap-page-title">Properties</h1>
          </header>
          <div class="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900" role="alert">
            You do not have access to the property list. Sign in again, or ask an administrator for access.
          </div>
        </div>
      ) : (
        <TablePrefsGate tableId={PROPERTIES_TABLE_ID}>
          {(prefs) => (
            <App
              remote={true}
              properties={[]}
              levelLabels={[]}
              unitTree={[]}
              error={error}
              loading={false}
              tabCounts={tabCounts}
              countsLoading={countsLoading}
              prefs={prefs}
            />
          )}
        </TablePrefsGate>
      )}
    </div>
  );
}
