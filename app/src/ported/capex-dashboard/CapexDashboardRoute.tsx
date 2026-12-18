/** @jsxImportSource preact */
import { DashboardRoute } from "../dashboards/DashboardRoute";
import { bucketListPath, type DashboardSpec } from "../dashboards/spec";
import "./styles.css";

/*
 * The classic CapEx Dashboard (faciliq-relate-apps apps/merge-reports/vanilla/capex-dashboard) in
 * the SPA. A Projects bar opens the CapEx list filtered to that bucket and the dashboard's types
 * (the classic setStatus link, without its userData write).
 */

export const DASHBOARD_PATH = "/dashboards/capex";

const CAPEX: DashboardSpec = {
  name: "capex",
  title: "CapEx Dashboard",
  path: DASHBOARD_PATH,
  appId: "capex-dashboard",
  cachePrefix: "capexDash:v1:",
  serverParams: ["qid", "ownershipEntity", "nameSearchParam", "status", "type", "ptypes", "searchFields", "searchValues"],
  reportType: "capex",
  dateAction: "setCapexDash",
  barPath: (label, search) => bucketListPath("/capex", label, search, true),
};

export function CapexDashboardRoute() {
  return <DashboardRoute spec={CAPEX} />;
}
