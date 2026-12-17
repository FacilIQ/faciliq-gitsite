// Status pill tone and wording, copied from faciliq-relate-apps apps/merge-reports/vanilla/shared/statusBadge.ts.
// Same stage, same color. Light pill = waiting on someone. Solid pill = that step is done.

export type StatusKind = "project" | "contractor" | "incident" | "claim" | "documentation";

export type StatusTone =
  | "proposed"
  | "submitted"
  | "approved"
  | "engagement"
  | "engaged"
  | "verification"
  | "workComplete"
  | "invoice"
  | "paid"
  | "rejected"
  | "cancelled"
  | "converted";

/** Light tones have a border; solid tones fill with the stage color and use white text. */
export const STATUS_COLORS: Record<StatusTone, { bg: string; border: string; text: string }> = {
  proposed: { bg: "#F1F5F9", border: "#CBD5E1", text: "#64748B" },
  submitted: { bg: "#DBEAFE", border: "#BFDBFE", text: "#1D4ED8" },
  approved: { bg: "#1D4ED8", border: "#1D4ED8", text: "#FFFFFF" },
  engagement: { bg: "#F3E8FF", border: "#E9D5FF", text: "#7E22CE" },
  engaged: { bg: "#7E22CE", border: "#7E22CE", text: "#FFFFFF" },
  verification: { bg: "#DCFCE7", border: "#BBF7D0", text: "#15803D" },
  workComplete: { bg: "#15803D", border: "#15803D", text: "#FFFFFF" },
  invoice: { bg: "#AAC0E2", border: "#628AC9", text: "#1B2F4E" },
  paid: { bg: "#1B2F4E", border: "#1B2F4E", text: "#FFFFFF" },
  rejected: { bg: "#FEE2E2", border: "#FECACA", text: "#DC2626" },
  cancelled: { bg: "#FFEDD5", border: "#FED7AA", text: "#EA580C" },
  converted: { bg: "#FEF9C3", border: "#FEF08A", text: "#CA8A04" },
};

export type StatusStyle = { tone: StatusTone; label: string };

/** Case, spaces and punctuation removed, so export values and tenant label variants share one key. */
export function statusKey(value: string): string {
  return (value || "").toLowerCase().replace(/[^a-z]/g, "");
}

function keyed(entries: [string[], StatusTone, string][]): Record<string, StatusStyle> {
  const out: Record<string, StatusStyle> = {};
  for (const [keys, tone, label] of entries) for (const key of keys) {
    const k = statusKey(key);
    if (out[k] && out[k].label !== label) throw new Error(`status key collision: ${key}`);
    out[k] = { tone, label };
  }
  return out;
}

/** Project (property side). Keys: option-list export values and labels, old and new wording. */
const PROJECT: Record<string, StatusStyle> = keyed([
  [["proposed", "Proposed not submitted", "Proposed – not submitted"], "proposed", "Proposed – not submitted"],
  // Scheduled is retired; any leftover record shows grey with its own name.
  [["scheduled"], "proposed", "Scheduled"],
  [["submitted", "Submitted for approval"], "submitted", "Submitted for approval"],
  [["approved", "Approved not awarded"], "approved", "Approved"],
  [["outToBid", "RFP requested", "RFP sent"], "engagement", "RFP sent"],
  [["contractSent"], "engagement", "Contract sent"],
  [["assignmentSent"], "engagement", "Assignment sent"],
  [["bidAwarded", "Contracted"], "engaged", "Contracted"],
  [["assigned"], "engaged", "Assigned"],
  [["jobDone", "Job Done, awaiting verification", "Completed, awaiting verification", "Completed, pending verification"], "verification", "Completed, pending verification"],
  [["complete", "Completed", "Work complete – awaiting invoice", "Completed, pending invoice"], "workComplete", "Completed, pending invoice"],
  [["invoiced", "Invoice submitted", "Completed, invoiced"], "invoice", "Completed, invoiced"],
  [["paid", "Paid – closed out", "Completed, closed"], "paid", "Completed, closed"],
  [["rejected"], "rejected", "Rejected"],
  [["cancelled", "canceled"], "cancelled", "Cancelled"],
  [["converted"], "converted", "Converted"],
]);

/**
 * Contractor side. Keys: RFPs and Contracts status export values, their option-list labels, and the
 * next-action texts the contractor pages printed before. Rows not drawn in the spec take their stage color.
 */
const CONTRACTOR: Record<string, StatusStyle> = keyed([
  [["rfpRequested", "Submit bid", "RFP requested"], "engagement", "Submit bid"],
  [["bidSubmitted", "RFP submitted"], "engagement", "RFP submitted"],
  // "Bid submitted" text is not a key: it folds to bidSubmitted (RFP submitted).
  [["nteExceeded", "NTE exceeded"], "engagement", "Bid submitted"],
  [["contractAwarded", "Sign contract / accept job", "Sign contract", "Contract awarded"], "engagement", "Sign contract / accept job"],
  [["directlyAssigned", "Accept / reject job", "Directly assigned"], "engagement", "Accept / reject job"],
  [["contractSigned", "Contracted", "Contract signed"], "engaged", "Contracted"],
  [["assigned"], "engaged", "Assigned"],
  [["pendingCompletionVerification"], "verification", "Pending completion verification"],
  [["jobCompleted", "Job complete"], "workComplete", "Job complete"],
  [["invoiceSent"], "invoice", "Invoice sent"],
  [["invoicePaid", "Paid"], "paid", "Paid"],
  [["contractRejected", "Rejected"], "rejected", "Rejected"],
  [["contractLost", "Contract lost"], "rejected", "Contract lost"],
  [["cancelled", "canceled", "Contract cancelled"], "cancelled", "Cancelled"],
]);

/** Incident Reports (Incident Status). Their Completed is final, so it does not take the project wording. */
const INCIDENT: Record<string, StatusStyle> = keyed([
  [["Incomplete"], "proposed", "Incomplete"],
  [["Submitted"], "submitted", "Submitted"],
  [["Completed"], "workComplete", "Completed"],
  [["Rejected"], "rejected", "Rejected"],
  [["Cancelled"], "cancelled", "Cancelled"],
]);

/** Claims (Claim Status, lib/claims/rules.ts). Light pill = still being worked; solid or red = closed. */
const CLAIM: Record<string, StatusStyle> = keyed([
  [["New"], "proposed", "New"],
  [["Documentation Pending"], "engagement", "Documentation Pending"],
  [["Coverage Review"], "submitted", "Coverage Review"],
  [["Release Agreement Pending"], "engagement", "Release Agreement Pending"],
  [["Manager Review"], "submitted", "Manager Review"],
  [["Adjuster Review"], "submitted", "Adjuster Review"],
  [["Approved – Payment Pending"], "invoice", "Approved – Payment Pending"],
  [["Legal Review"], "converted", "Legal Review"],
  [["Damage to Company Property"], "cancelled", "Damage to Company Property"],
  [["Reopened"], "converted", "Reopened"],
  [["Paid"], "paid", "Paid"],
  [["Denied"], "rejected", "Denied"],
  [["No Further Action Required", "No Action"], "proposed", "No Further Action Required"],
  [["No Coverage"], "rejected", "No Coverage"],
  [["Duplicate"], "proposed", "Duplicate"],
]);

/** Claim Documentation rows: waiting on someone, received, or past the date it was needed by. */
const DOCUMENTATION: Record<string, StatusStyle> = keyed([
  [["Pending"], "converted", "Pending"],
  [["Complete"], "workComplete", "Complete"],
  [["Overdue"], "rejected", "Overdue"],
]);

/** Spec tone and label for a status export value or label; null when it is not a known status. */
export function statusStyle(kind: StatusKind, value: string): StatusStyle | null {
  return { project: PROJECT, contractor: CONTRACTOR, incident: INCIDENT, claim: CLAIM, documentation: DOCUMENTATION }[kind][statusKey(value)] ?? null;
}

// GitSite port: only the lookup is copied. The HTML/DOM upgrade helpers of the original are not needed here.
