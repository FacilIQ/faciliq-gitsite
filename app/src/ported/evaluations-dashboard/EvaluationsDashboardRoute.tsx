/** @jsxImportSource preact */
import { DashboardRoute } from "../dashboards/DashboardRoute";
import type { DashboardSpec } from "../dashboards/spec";
import { mountEvaluations } from "./client";
import "./styles.css";

/*
 * The classic Evaluations (Audits) Dashboard (faciliq-relate-apps apps/merge-reports/vanilla/audits-dashboard)
 * in the SPA. The Maestro runs the page's own server code with its SQL reads answered from the forms
 * API, so it works on any org with the Maestro's wiring. Without an evaluation type the page shows the
 * classic type picker; the drill-downs, charts and Export Data are the page's client (client.ts).
 */

export const DASHBOARD_PATH = "/dashboards/evaluations";

const EVALUATIONS: DashboardSpec = {
  name: "evaluations",
  title: "Evaluations Dashboard",
  path: DASHBOARD_PATH,
  appId: "evaluations-dashboard",
  cachePrefix: "evalDash:v1:",
  serverParams: ["auditType", "evalMonth", "qid", "ownershipEntity", "searchFields", "searchValues"],
  reportType: "auditsDash",
  dateAction: "setDatesAuditDash",
  client: mountEvaluations,
};

export function EvaluationsDashboardRoute() {
  return <DashboardRoute spec={EVALUATIONS} />;
}
