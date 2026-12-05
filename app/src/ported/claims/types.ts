/** One claim, as the Claims endpoint (/b/claims) sends it. Text is "" when blank; dates are YYYY-MM-DD. */
export type Claim = {
  id: string;
  propertyId: string;
  propertyName: string;
  propertyNumber: string;
  claimNumber: string;
  incidentEntryId: string;
  incidentTicketNumber: string;
  claimStatus: string;
  assignedToName: string;
  assignedToUserId: string;
  nextActionDate: string;
  nextActionOverridden: boolean;
  externalClaimNumber: string;
  relatedClaimNumber: string;
  documentationFrom: string;
  pendingReason: string;
  determination: string;
  determinationReason: string;
  paymentAmount: string;
  determinationDate: string;
  determinedBy: string;
  closingNotes: string;
  closedBy: string;
  claimState: "Open" | "Closed";
  /** Date and time, ISO. */
  created: string;
  createdBy: string;
  autoCreated: boolean;
  closedDate: string;
  daysOpen: number;
  overdue: boolean;
  closed: boolean;
  canEdit: boolean;
  /** The statuses this claim may move to, its own included. */
  statusChoices: string[];
  /** The claim's own form page. */
  viewUrl: string;
};

export type ClaimsMeta = {
  statuses: string[];
  closedStatuses: string[];
  unassignedLabel: string;
};

export type ClaimsListPayload = {
  ok: boolean;
  claims: Claim[];
  queues: Array<{ id: string; label: string }>;
  viewerUserId: string;
  today: string;
  canEdit: boolean;
  meta: ClaimsMeta;
};
