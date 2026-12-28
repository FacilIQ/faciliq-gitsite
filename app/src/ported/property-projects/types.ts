export type PropertySource = "capex" | "rm";

/** The Projects switch: a stage of the workflow, worked out from the row's status (view.ts statusGroup). */
export type ProjectGroup = "preApproval" | "inProgress" | "completion" | "inactive";

/** One project on this property, as the CapEx report reads it (projects-search-preact toProjectRow). */
export type PropertyProjectRow = {
  id: string;
  viewUrl: string;
  ticketNumber: string;
  createdDate: string;
  type: string;
  createdBy: string;
  description: string;
  asset: string;
  status: string;
  subStatus: string;
  pendingWith: string;
  assignedContractor: string;
  /** Capex only: the project's Budget field. */
  budget: number | null;
  estimate: number | null;
  contractedAmount: number | null;
  /** MM/DD/YYYY. */
  expectedDate: string;
  finalCost: number | null;
  supervisor: string;
  priority: string;
  /** MM/DD/YYYY. */
  completionDate: string;
  source: PropertySource;
  propertyName: string;
  propertyNumber: string;
  /** The property's lowest unit, as the CapEx report shows it. */
  unit: string;
  /** Null until the CapEx report endpoint answers (projectEnrichment.ts). */
  internalNoteCount: number | null;
  /** Unit head title holders, `title:<Unit Heads entry id>`, from the same endpoint. */
  [titleKey: `title:${string}`]: string | undefined;
};

export interface PropertyProjectsPayload {
  source: PropertySource;
  propertyId: string;
  /** As the CapEx report names this property; the browser asks its endpoint for this property's notes and unit heads. */
  propertyName: string;
  rows: PropertyProjectRow[];
  /** The org's Project type and Status picklists (server.ts readFilterOptions), whatever the date range. */
  typeOptions: string[];
  /** Project types that are hidden, obsolete or disabled on the form: never offered as a pill. */
  hiddenTypeOptions?: string[];
  statusOptions: string[];
  /** The org's sub status names, archived ones too; empty (no filter) when the org has none. */
  subStatusOptions?: string[];
  /** yyyy-mm-dd, the saved per-user range on Expected Date. */
  from: string;
  to: string;
  /** View-only users get no create button. */
  viewOnly: boolean;
  /** This property's asset tree (summaryJsonLight) for the create picker. */
  assetTree: string;
  /** The notes merge report path the create endpoint expects as formEntryId. */
  notesReport: string;
  error?: string | null;
}
