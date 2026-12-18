/** @jsxImportSource preact */
import { DashboardRoute } from "../dashboards/DashboardRoute";
import { bucketListPath, type DashboardSpec } from "../dashboards/spec";
import "./styles.css";

/*
 * The classic R&M Dashboard (faciliq-relate-apps apps/merge-reports/vanilla/rm-dashboard) in the
 * SPA. Same client as the CapEx Dashboard plus the Priority filter. A Projects bar opens the R&M
 * list filtered to that bucket (the classic setStatus link with isRMProjects, without its userData
 * write; the classic link carries no type).
 */

export const DASHBOARD_PATH = "/dashboards/rm";

const RM: DashboardSpec = {
  name: "rm",
  title: "R&M Dashboard",
  path: DASHBOARD_PATH,
  appId: "rm-dashboard",
  cachePrefix: "rmDash:v1:",
  serverParams: ["qid", "ownershipEntity", "nameSearchParam", "status", "type", "ptypes", "searchFields", "searchValues", "priority"],
  reportType: "rmDash",
  dateAction: "setRMDash",
  barPath: (label, search) => bucketListPath("/rm", label, search, false),
};

export function RmDashboardRoute() {
  return <DashboardRoute spec={RM} />;
}
