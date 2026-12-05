import type { IrView } from "./lib/irViews";

/** One incident report. Text is "" when blank. */
export type IncidentRow = {
  id: string;
  ticketNumber: string;
  /** Incident report entry link. */
  viewUrl: string;
  /** Date of incident, MM/DD/YYYY. */
  date: string;
  propertyName: string;
  propertyNumber: string;
  ownershipEntity: string;
  /** Names of the property's connected users, for the User filter. */
  connectedUsers: string;
  /** Type of incident labels, joined with ", ". */
  types: string;
  /** Type of incident export values. */
  typeValues: string[];
  description: string;
  status: string;
  /** Unsigned approvers, joined with ", " (recomputed, as the Pending approval from column). */
  pendingApprovalFrom: string;
  /** MM/DD/YYYY (recomputed, as the Pending date column). */
  pendingDate: string;
  /** Stored Pending with text. */
  pendingWith: string;
  /** "Name, MM/DD/YYYY" when signed complete. */
  completed: string;
  notifiedUsers: string;
  statusTimeline: string;
};

export interface IncidentReportsPayload {
  view: IrView;
  title: string;
  rows: IncidentRow[];
  /** Locations the user may pick, as in the IR search header. */
  units: Array<{ id: string; name: string }>;
  unit: string;
  /** yyyy-mm-dd. */
  from: string;
  to: string;
  /** Users flagged for report search, for the User filter. */
  users: string[];
  error?: string | null;
}
