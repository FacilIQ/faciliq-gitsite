// The queue slice of faciliq-relate-apps lib/claims/rules.ts (pure: no `B`, no DOM, no clock),
// copied for the GitSite port. Only what the Claims list's queues need. Keep in step with the
// source: the /b/claims endpoint applies the same rules. Dates are calendar dates "YYYY-MM-DD".

export const CLOSED_STATUSES = ["Paid", "Denied", "No Further Action Required", "No Coverage", "Duplicate"] as const;

export const NEW_STATUS = "New";
export const DOCUMENTATION_PENDING = "Documentation Pending";

export function isClosedStatus(status: string): boolean {
  return (CLOSED_STATUSES as readonly string[]).indexOf(status) !== -1;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const ms = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  const diff = ms(toIso) - ms(fromIso);
  return isNaN(diff) ? 0 : Math.round(diff / 86400000);
}

export function isOverdue(status: string, nextAction: string, today: string): boolean {
  return !isClosedStatus(status) && !!nextAction && daysBetween(nextAction, today) > 0;
}

export function isDueToday(status: string, nextAction: string, today: string): boolean {
  return !isClosedStatus(status) && !!nextAction && nextAction === today;
}

export const QUEUES = [
  { id: "mine", label: "My claims" },
  { id: "dueToday", label: "Due today" },
  { id: "overdue", label: "Overdue" },
  { id: "newUnassigned", label: "New unassigned" },
  { id: "waitingDocs", label: "Waiting on documents" },
  { id: "open", label: "All open" },
  { id: "closed", label: "All closed" },
  { id: "all", label: "All claims" },
] as const;

export type QueueId = (typeof QUEUES)[number]["id"];

export function inQueue(
  queue: QueueId,
  claim: { claimStatus: string; assignedToUserId: string; nextActionDate: string },
  viewerUserId: string,
  today: string,
): boolean {
  const open = !isClosedStatus(claim.claimStatus);
  switch (queue) {
    case "mine":
      return open && !!viewerUserId && claim.assignedToUserId === viewerUserId;
    case "dueToday":
      return isDueToday(claim.claimStatus, claim.nextActionDate, today);
    case "overdue":
      return isOverdue(claim.claimStatus, claim.nextActionDate, today);
    case "newUnassigned":
      return claim.claimStatus === NEW_STATUS && !claim.assignedToUserId;
    case "waitingDocs":
      return claim.claimStatus === DOCUMENTATION_PENDING;
    case "open":
      return open;
    case "closed":
      return !open;
    default:
      return true;
  }
}
