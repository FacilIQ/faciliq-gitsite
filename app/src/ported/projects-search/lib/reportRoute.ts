import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { stripBase } from "../../../lib/base";
import { useLocation, useNavigate } from "react-router-dom";
import { REPORT_STATE_URL_KEYS } from "./projectUrlState";

export const NEW_REPORT_ID = "new";
const REPORT_PARAM = "report";
/**
 * GitSite port: /capex and /rm open their default report when the URL names none, so the
 * reports overview needs its own marker (`?reports=all`) or "back to overview" would loop.
 */
const OVERVIEW_PARAM = "reports";

export type ReportRoute = { page: "overview" } | { page: "report"; reportId: string };

export function parseReportRoute(search: string, defaultReportId?: string): ReportRoute {
  const params = new URLSearchParams(search);
  const id = params.get(REPORT_PARAM)?.trim();
  if (id) return { page: "report", reportId: id };
  if (defaultReportId && !params.has(OVERVIEW_PARAM)) return { page: "report", reportId: defaultReportId };
  return { page: "overview" };
}

/** Keeps the page's other params and drops report/filter state. */
export function reportRouteUrl(route: ReportRoute, href: string, defaultReportId?: string): string {
  const url = new URL(href);
  url.searchParams.delete(REPORT_PARAM);
  url.searchParams.delete(OVERVIEW_PARAM);
  for (const key of REPORT_STATE_URL_KEYS) url.searchParams.delete(key);
  if (route.page === "report") url.searchParams.set(REPORT_PARAM, route.reportId);
  else if (defaultReportId) url.searchParams.set(OVERVIEW_PARAM, "all");
  const search = url.searchParams.toString();
  return `${stripBase(url.pathname)}${search ? `?${search}` : ""}${url.hash}`;
}

function routeKey(route: ReportRoute): string {
  return route.page === "overview" ? "overview" : `report:${route.reportId}`;
}

/**
 * The open report lives in the URL. Pushes go through react-router so the router and this
 * hook agree on history; back/forward and nav clicks arrive through the router's location.
 */
export function useReportRoute(defaultReportId?: string) {
  const routerNavigate = useNavigate();
  const location = useLocation();
  const [route, setRoute] = useState<ReportRoute>(() =>
    parseReportRoute(window.location.search, defaultReportId),
  );
  /** Bumps on real navigation so the report page remounts; stays put when a save only swaps the id. */
  const [visit, setVisit] = useState(0);
  /** The route this hook last set itself, so its own push is not counted twice. */
  const ownKey = useRef<string>(routeKey(route));

  useEffect(() => {
    const next = parseReportRoute(location.search, defaultReportId);
    const key = routeKey(next);
    if (key === ownKey.current) return;
    ownKey.current = key;
    setRoute(next);
    setVisit((current) => current + 1);
  }, [defaultReportId, location.search]);

  const navigate = useCallback(
    (next: ReportRoute) => {
      ownKey.current = routeKey(next);
      routerNavigate(reportRouteUrl(next, window.location.href, defaultReportId));
      window.scrollTo({ top: 0 });
      setRoute(next);
      setVisit((current) => current + 1);
    },
    [defaultReportId, routerNavigate],
  );

  /** Swap the open report id in place (after Save as) without reloading the page's data. */
  const replaceReportId = useCallback(
    (reportId: string) => {
      const url = new URL(window.location.href);
      url.searchParams.set(REPORT_PARAM, reportId);
      url.searchParams.delete(OVERVIEW_PARAM);
      const next: ReportRoute = { page: "report", reportId };
      ownKey.current = routeKey(next);
      routerNavigate(`${stripBase(url.pathname)}${url.search}${url.hash}`, { replace: true });
      setRoute(next);
    },
    [routerNavigate],
  );

  return { route, visit, navigate, replaceReportId };
}
