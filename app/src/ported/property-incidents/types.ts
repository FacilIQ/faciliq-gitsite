/** One incident report on this property. Text is "" when blank. */
export type IncidentRow = {
  id: string;
  /** The entry's view page. */
  viewUrl: string;
  /** The entry's edit page; "" when the platform gives none. */
  editUrl: string;
  ticketNumber: string;
  /** Date of incident, MM/DD/YYYY. */
  date: string;
  propertyName: string;
  propertyNumber: string;
  /** Type of incident labels as the form shows them (trailing "*" dropped), joined with ", ". */
  types: string;
  /** The same labels, one per type, for the Type filter. */
  typeList: string[];
  /** Tenant name; only for a Tenant Property Incident. */
  tenantName: string;
  description: string;
  status: string;
  pendingWith: string;
  /** Date the Completed signature was signed, MM/DD/YYYY. */
  dateCompleted: string;
  /** Submit IR is signed. */
  submitted: boolean;
};

export interface IncidentTabPayload {
  rows: IncidentRow[];
  /** yyyy-mm-dd, the saved per-user range on Date of incident. */
  from: string;
  to: string;
  /** View-only users get no + IR or Edit. */
  viewOnly: boolean;
  error?: string | null;
}
