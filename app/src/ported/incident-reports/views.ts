import { IR_VIEWS, type IrView } from "./lib/irViews";

/*
 * The four Incident Reports pages as SPA routes. The Maestro report picks the view (and so the
 * list's conditions and columns) from `view`, the classic page's menu `_altId`.
 */

export interface IncidentViewDef {
  /** Route slug: "" is /incidents, the others /incidents/<slug>. */
  slug: string;
  /** SPA path. */
  path: string;
  /** The classic page's `_altId` (IR_VIEWS key). */
  irView: IrView;
  label: string;
}

function view(slug: string, irView: IrView): IncidentViewDef {
  return { slug, path: slug ? `/incidents/${slug}` : "/incidents", irView, label: IR_VIEWS[irView].label };
}

export const INCIDENT_VIEWS: readonly IncidentViewDef[] = [
  view("", "incidentReportsAll"),
  view("high-priority", "incidentReportsHighPriority"),
  view("insurance", "incidentReportsInsurance"),
  view("pending-approvals", "incidentReportsPending"),
];

/** The view for a route slug, or undefined for an unknown slug. */
export function viewBySlug(slug: string): IncidentViewDef | undefined {
  return INCIDENT_VIEWS.find((v) => v.slug === slug);
}

/** What the Maestro report needs to pick this view: the classic page's menu altId. */
export function viewParam(view: IncidentViewDef): string {
  return view.irView;
}
