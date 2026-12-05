/** @jsxImportSource preact */
import { DashboardRoute } from "../dashboards/DashboardRoute";
import type { DashboardSpec } from "../dashboards/spec";
import "./styles.css";

/*
 * The classic Incident Report Dashboard (faciliq-relate-apps apps/merge-reports/vanilla/ir-dashboard)
 * in the SPA. A status tile or an incident type in the pie opens the Incidents list: the classic
 * links (setIRStatus / setIRType) open the All Incidents page after saving a status the list does
 * not read, so the SPA opens /incidents without that write.
 */

export const DASHBOARD_PATH = "/dashboards/incidents";

const INCIDENTS: DashboardSpec = {
  name: "incidents",
  title: "Incidents Dashboard",
  path: DASHBOARD_PATH,
  appId: "ir-dashboard",
  cachePrefix: "irDash:v1:",
  serverParams: ["qid", "ownershipEntity", "status", "type", "searchFields", "searchValues"],
  reportType: "irDash",
  dateAction: "setDatesIRDash",
  reportPath: () => "/incidents",
};

export function IncidentsDashboardRoute() {
  return <DashboardRoute spec={INCIDENTS} />;
}
