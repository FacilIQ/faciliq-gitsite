/*
 * What differs between the dashboards ported from the classic site. Everything else (fetching the
 * page's server-built HTML from the Maestro, making it inert, charts, filter panel, saved searches)
 * is shared in DashboardRoute and lib/.
 */

/** A URL / saved-search key the dashboards' server code reads. */
export type ServerParam = "qid" | "ownershipEntity" | "nameSearchParam" | "type" | "ptypes" | "status" | "searchFields" | "searchValues" | "priority" | "auditType" | "evalMonth";

export interface DashboardSpec {
  /** The Maestro dashboard name (action=dashboard&name=...). */
  name: string;
  title: string;
  /** This route's SPA path, e.g. "/dashboards/capex". */
  path: string;
  /** #ap-root data-app value; the dashboard's classic.css is scoped to it. */
  appId: string;
  /** localStorage prefix for the last dashboard seen per filters. */
  cachePrefix: string;
  /** URL params the page's server code reads; also the saved-search keys (plus minDate/maxDate). */
  serverParams: readonly ServerParam[];
  /** The classic /b/reportsEndpoint reportType for saved and last searches. */
  reportType: string;
  /** The classic /b/reportsEndpoint action that saves the date range (minDateVal, maxDateVal). */
  dateAction: string;
  /** SPA path a Projects bar opens (bucket label), or null for none. */
  barPath?: (label: string, search: URLSearchParams) => string | null;
  /** SPA path a status tile or a chart's category click opens (the classic selectReport key). */
  reportPath?: (key: string) => string | null;
  /**
   * The dashboard's own client, for pages whose classic script does more than the shared one
   * (Evaluations: drill-downs, its charts, CSV export). Runs after mountDashboard on the same root,
   * with the Maestro's HTML as text (its data scripts are read as JSON, never run). Returns a disposer.
   */
  client?: (root: HTMLElement, ctx: ClientContext) => () => void;
}

export interface ClientContext {
  /** The page's HTML as the Maestro sent it (scripts included, as text). */
  html: string;
  search: URLSearchParams;
  basePath: string;
  navigate: (path: string) => void;
}

/**
 * The Projects chart's buckets (both dashboards' Aggregation.ts) as list statuses. Remaining's
 * "no status" rows cannot be named in a filter.
 */
const BUCKET_STATUSES: Record<string, string[]> = {
  Approved: ["approved"],
  Contracted: ["contractSent", "assignmentSent", "bidAwarded", "assigned", "jobDone"],
  Completed: ["complete", "invoiced", "paid"],
  Remaining: ["proposed", "submitted", "outToBid"],
};

/** `${list}?status=...` for a bucket, with the dashboard's type filter when `withType`. */
export function bucketListPath(list: string, bucketLabel: string, current: URLSearchParams, withType: boolean): string | null {
  const statuses = BUCKET_STATUSES[bucketLabel];
  if (!statuses) return null;
  const p = new URLSearchParams();
  for (const s of statuses) p.append("status", s);
  if (withType) for (const t of (current.get("type") || "").split(",").filter(Boolean)) p.append("type", t);
  return `${list}?${p.toString()}`;
}
