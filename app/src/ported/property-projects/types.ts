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
  pendingWith: string;
  assignedContractor: string;
  /** Capex only: the project's Budget field. */
  budget: number | null;
  estimate: number | null;
  contractedAmount: number | null;
  /** MM/DD/YYYY. */
  expectedDate: string;
  finalCost: number | null;
};

export interface PropertyProjectsPayload {
  source: PropertySource;
  propertyId: string;
  rows: PropertyProjectRow[];
  /** The org's Project type and Status picklists (server.ts readFilterOptions), whatever the date range. */
  typeOptions: string[];
  statusOptions: string[];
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
