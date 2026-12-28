export type ProjectSource = "capex" | "rm";

export interface UnitRef {
  id: string;
  name: string;
}

export interface UnitTreeNode {
  id: string;
  name: string;
  children: UnitTreeNode[];
}

export interface ProjectPerson {
  id: string;
  name: string;
  title: string;
}

/** A Global Notes entry linked to a project through its `entryId` field. */
export interface ProjectNote {
  id: string;
  text: string;
  author: string;
  /** Epoch millis of the note's creation; null when the platform did not expose it. */
  createdAt: number | null;
  /**
   * The Recipients field as stored, e.g. "Admin, Test". Names are "Last, First" and the list is
   * also comma-joined, so it is shown as-is rather than split.
   */
  recipients?: string;
  viewUrl?: string | null;
}

/** Someone a note can be shared with, from the notifications endpoint's Management list. */
export interface NoteRecipient {
  fullName: string;
  email: string;
  userId: string;
  title: string;
}

// GitSite port: a type alias (not an interface) so rows fit the table's Record<string, unknown> rows.
export type Project = {
  id: string;
  viewUrl: string | null;
  source: ProjectSource;
  ticketNumber: string;
  propertyId: string;
  propertyName: string;
  propertyNumber: string;
  /** Property ownership entity name. Blank when the property has none. */
  ownershipEntity?: string;
  propertyType?: string;
  /** Property Previous Ownership text. Blank when unset or the org has no such field. */
  previousOwnership?: string;
  subStatus?: string;
  description: string;
  status: string;
  type: string;
  priority: string;
  /** Linked asset name from the project's Asset field. */
  asset?: string;
  supervisor: string;
  assignedContractor: string;
  expectedDate: string;
  budget: number | null;
  estimate: number | null;
  /** Stored total of accepted assignments and contracts. */
  contractedAmount: number | null;
  /** CapEx $ only. The Cost column is the combined estimate. */
  capexAmount?: number | null;
  finalCost: number | null;
  pendingWith: string;
  createdDate: string;
  createdBy: string;
  completionDate: string;
  /** At least one linked invoice has status paid. */
  hasPaidInvoice?: boolean;
  /** At least one linked invoice is submitted or approved and not yet paid. */
  hasPendingInvoice?: boolean;
  internalNoteCount?: number;
  /** Note text and authors. The search box matches this; the table does not show it. */
  internalNoteSearch?: string;
  /** Note bodies. Export joins these into the Internal Notes cell. */
  internalNoteTexts?: string[];
  /** Newest first. */
  internalNotes?: ProjectNote[];
  unitPath: UnitRef[];
  /** Lowest unit in `unitPath`; blank when the property sits at the org. */
  unit?: string;
  people: ProjectPerson[];
  /** Holders of each report-column unit head title, keyed `title:<Unit Heads entry id>`. */
  [titleKey: `title:${string}`]: string | undefined;
  /** Sent by the endpoint and shown by optional columns; missing from the original type. */
  category?: string;
  title?: string;
  remaining?: number | null;
};

export type ProjectTableRow = Project;

export interface ApPayload {
  projects: Project[];
  error: string | null;
  deferred?: boolean;
  offset?: number;
  limit?: number | null;
  hasMore?: boolean;
  /** Rows in the whole view, when the request carried one. */
  total?: number;
  strategy?: "database" | "merge" | "keys" | "rows";
  /** Org budget year. Presets resolve this when opened; saved reports do not. */
  budgetYear?: { custom: boolean; startMonthDay: string };
}

export type ProjectTabId = "all" | "capex" | "rm";

export type ProjectTabCounts = Record<ProjectTabId, number>;

export interface TabCountsPayload {
  tabCounts: ProjectTabCounts;
  error: string | null;
}
