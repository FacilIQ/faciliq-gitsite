/**
 * Display names of the CapEx and R&M picklists. These are the option labels stored on
 * the project. Tenants differ only by case ("RFP requested" vs "RFP Requested"), so
 * matching ignores case. A single status is searched by export value, which is stable
 * where the label is not.
 */

/** In the form's order. Assignment sent through Completed, closed (paid), and Converted, exist only where the additional statuses are provisioned. */
export const STATUS_OPTIONS = [
  "Proposed not submitted",
  "Submitted for approval",
  "Approved",
  "RFP requested",
  "Assignment sent",
  "Contract sent",
  "Assigned",
  "Contracted",
  "Completed, pending verification",
  "Completed, invoiced",
  "Completed, closed",
  "Completed, pending invoice",
  "Cancelled",
  "Rejected",
  "Converted",
];

const STATUS_EXPORTS: Record<string, string> = {
  proposed: "proposed",
  proposednotsubmitted: "proposed",
  submitted: "submitted",
  submittedforapproval: "submitted",
  approved: "approved",
  approvednotawarded: "approved",
  outtobid: "outToBid",
  rfprequested: "outToBid",
  assignmentsent: "assignmentSent",
  contractsent: "contractSent",
  assigned: "assigned",
  contracted: "bidAwarded",
  bidawarded: "bidAwarded",
  jobdone: "jobDone",
  jobdoneawaitingverification: "jobDone",
  completedawaitingverification: "jobDone",
  completedpendingverification: "jobDone",
  invoiced: "invoiced",
  completedinvoiced: "invoiced",
  paid: "paid",
  completedclosed: "paid",
  complete: "complete",
  completed: "complete",
  completedpendinginvoice: "complete",
  cancelled: "cancelled",
  canceled: "cancelled",
  rejected: "rejected",
  converted: "converted",
};

function pickKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z]/g, "");
}

/** Value the status field's database search accepts. Unknown labels pass through. */
export function statusSearchValue(label: string): string {
  return STATUS_EXPORTS[pickKey(label)] ?? label.trim();
}

export function sameStatus(rowStatus: string, selected: string): boolean {
  const rowKey = pickKey(rowStatus);
  const selectedKey = pickKey(selected);
  if (!rowKey || !selectedKey) return false;
  if (rowKey === selectedKey) return true;
  const rowExport = STATUS_EXPORTS[rowKey];
  const selectedExport = STATUS_EXPORTS[selectedKey];
  return Boolean(rowExport && rowExport === selectedExport);
}

export function samePicklist(rowValue: string, selected: string): boolean {
  const rowKey = (rowValue ?? "").trim().toLowerCase();
  const selectedKey = selected.trim().toLowerCase();
  return rowKey.length > 0 && rowKey === selectedKey;
}

export const TYPE_OPTIONS = [
  "Budgeted Capex",
  "Off Budget Request",
  "Lender Requirement",
  "Revenue Add",
  "Insurance",
  "Solar",
  "PCA - (Property Condition Assessment)",
  "Break/fix",
  "Preventive maintenance",
];

export const PRIORITY_OPTIONS = ["Low", "Medium", "High"];
