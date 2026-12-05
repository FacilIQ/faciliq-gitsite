export interface ItemNote {
  /** "Last, First" when the author is a known user, else the stored text. */
  author: string;
  /** ISO date-time. */
  createdAt: string;
  /** Plain text. */
  text: string;
}

export interface ActionItem {
  ticket: string;
  /** Record view link; empty for sample rows. */
  url: string;
  property: string;
  createdBy: string;
  assignedTo: string;
  title: string;
  description: string;
  asset: string;
  category: string;
  status: ItemStatus;
  notesCount: number;
  /** Internal notes (Global Notes linked by entryId), newest first. */
  notes: ItemNote[];
  /** ISO date-time. */
  createdAt: string;
  /** Who signed the completion, "Last, First" when known; empty while open. */
  completedBy: string;
  /** ISO date-time, or null until completed. Set from the actionItemComplete signature. */
  completedAt: string | null;
}

export interface ActionItemsPayload {
  items: ActionItem[];
  /** Assigned to options: staff plus anyone already assigned. "Last, First". */
  people?: string[];
  /** Property options: every property the viewer may see. */
  properties?: string[];
  deferred?: boolean;
  error?: string | null;
}

export type ItemStatus = "open" | "completed";
/** The Status filter: one choice, "all" means no status filter. */
export type StatusFilter = "all" | ItemStatus;
export type DateBasis = "created" | "completed";
/** "all" is the cleared state (no date filter); it is not one of the dropdown options. */
export type RangeKey = "all" | "last7" | "last30" | "thisMonth" | "prevMonth" | "prevQuarter" | "custom";
export type GroupBy = "none" | "employee" | "property" | "category";
/** Every column sorts, like Project Reports. */
export type SortKey = ColumnKey;
export interface Sort {
  key: SortKey;
  dir: "asc" | "desc";
}

/** List filters are multi-select like the Projects report (an empty list means all); Status is one choice. */
export interface Filters {
  status: StatusFilter;
  dateBasis: DateBasis;
  range: RangeKey;
  /** YYYY-MM-DD, used when range is custom. */
  customFrom: string;
  customTo: string;
  assignedTo: string[];
  createdBy: string[];
  property: string[];
  category: string[];
  agingOn: boolean;
  agingHours: number;
  search: string;
}

export type ColumnKey =
  | "ticket"
  | "property"
  | "createdBy"
  | "assignedTo"
  | "title"
  | "description"
  | "asset"
  | "category"
  | "notes"
  | "created"
  | "status"
  | "completed"
  | "completedBy"
  | "time";

// Saved-report types: used by the /b/actionItemReports endpoint (server/teamReports.ts). The page no
// longer offers saving (2026-10-20), but the stores and endpoint stay on the platform for when it returns.

/** What a saved report keeps: the filters, grouping, hidden columns and sort it opens with. */
export interface SavedSnapshot {
  filters: Filters;
  groupBy: GroupBy;
  hidden: ColumnKey[];
  sort: Sort;
}

/** A report saved to "Saved by your team". */
export interface TeamReport {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  snapshot: SavedSnapshot;
  /** ISO date-times. */
  createdAt: string;
  updatedAt: string;
  /** Last time anyone opened it ("Last run"); null when never. */
  lastOpenedAt: string | null;
}
