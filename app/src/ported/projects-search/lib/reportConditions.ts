import type { ProjectTableRow } from "../types";
import { toIsoDate } from "./projectDate";

/** Status labels differ by tenant ("Submitted" vs "Submitted for Approval"), so compare loose keys. */
function statusKey(status: string | null | undefined): string {
  return (status ?? "").toLowerCase().replace(/[^a-z]/g, "");
}

export function isPendingApprovalStatus(status: string | null | undefined): boolean {
  const key = statusKey(status);
  return key.startsWith("submitted") || key === "pendingapproval";
}

// Exact keys: "Completed, pending verification" (jobDone), "Completed, invoiced" (invoiced) and "Completed, closed" (paid) are open.
const CLOSED_KEYS = new Set(["complete", "completed", "completedpendinginvoice"]);

export function isClosedStatus(status: string | null | undefined): boolean {
  const key = statusKey(status);
  return CLOSED_KEYS.has(key) || key.startsWith("cancel") || key.startsWith("reject");
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function isoDaysAgo(days: number, today = new Date()): string {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Open (not complete/cancelled/rejected) and created more than `days` days ago. */
export function isOpenOlderThan(
  row: Pick<ProjectTableRow, "status" | "createdDate">,
  days: number,
  today = new Date(),
): boolean {
  if (isClosedStatus(row.status)) return false;
  const created = toIsoDate(row.createdDate);
  if (!created) return false;
  return created < isoDaysAgo(days, today);
}

export function hasAssignedContractor(row: Pick<ProjectTableRow, "assignedContractor">): boolean {
  return Boolean(row.assignedContractor?.trim());
}
