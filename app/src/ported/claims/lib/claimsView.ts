// What the Claims list shows: queues, filters, sort, export. The queue rules themselves are the
// shared ones (lib/claims/rules.ts), so the page and the endpoint cannot disagree.
import { matchesSearch, type CsvColumn } from "../../table-preact/report";
import { inQueue, type QueueId } from "./claimRules";
import type { Claim } from "../types";

export type ColumnKey =
  | "claimNumber"
  | "propertyName"
  | "propertyNumber"
  | "incidentTicketNumber"
  | "claimStatus"
  | "assignedToName"
  | "nextActionDate"
  | "daysOpen"
  | "created"
  | "determination"
  | "paymentAmount";

export const COLUMNS: Array<{ key: ColumnKey; label: string }> = [
  { key: "claimNumber", label: "Claim #" },
  { key: "propertyName", label: "Property name" },
  { key: "propertyNumber", label: "Property number" },
  { key: "incidentTicketNumber", label: "Incident report" },
  { key: "claimStatus", label: "Status" },
  { key: "assignedToName", label: "Assigned to" },
  { key: "nextActionDate", label: "Next action" },
  { key: "daysOpen", label: "Days open" },
  { key: "created", label: "Created" },
  { key: "determination", label: "Determination" },
  { key: "paymentAmount", label: "Payment" },
];

/** Blank Assigned To is the Claims Department queue. */
export function assignedLabel(claim: Pick<Claim, "assignedToName">, unassignedLabel: string): string {
  return claim.assignedToName || unassignedLabel;
}

/** "2026-11-09" or an ISO date-time -> "11/09/2026"; "" stays "". */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[2]}/${m[3]}/${m[1]}` : "";
}

export function formatDateTime(millis: number | null): string {
  if (!millis) return "";
  const d = new Date(millis);
  return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }) + " " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function formatMoney(amount: string): string {
  const n = Number(String(amount || "").replace(/[$,]/g, ""));
  if (!amount || isNaN(n)) return "";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function queueCounts(
  claims: readonly Claim[],
  queues: ReadonlyArray<{ id: string }>,
  viewerUserId: string,
  today: string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const queue of queues) {
    counts[queue.id] = claims.filter((claim) => inQueue(queue.id as QueueId, claim, viewerUserId, today)).length;
  }
  return counts;
}

export interface ClaimFilters {
  statuses: string[];
  excludedStatuses: string[];
  assigned: string[];
  excludedAssigned: string[];
  properties: string[];
  excludedProperties: string[];
}

export const EMPTY_FILTERS: ClaimFilters = {
  statuses: [],
  excludedStatuses: [],
  assigned: [],
  excludedAssigned: [],
  properties: [],
  excludedProperties: [],
};

function passes(value: string, selected: readonly string[], excluded: readonly string[]): boolean {
  if (selected.length > 0 && !selected.includes(value)) return false;
  return !excluded.includes(value);
}

/** What the search box and the export see in a column. */
export function cellText(claim: Claim, key: ColumnKey, unassignedLabel: string): string {
  switch (key) {
    case "assignedToName":
      return assignedLabel(claim, unassignedLabel);
    case "nextActionDate":
      return formatDate(claim.nextActionDate);
    case "created":
      return formatDate(claim.created);
    case "daysOpen":
      return String(claim.daysOpen);
    case "paymentAmount":
      return formatMoney(claim.paymentAmount);
    default:
      return claim[key];
  }
}

export function filterClaims(
  claims: readonly Claim[],
  opts: {
    queue: string;
    filters: ClaimFilters;
    search: string;
    viewerUserId: string;
    today: string;
    unassignedLabel: string;
  },
): Claim[] {
  const { queue, filters, search, viewerUserId, today, unassignedLabel } = opts;
  return claims.filter((claim) => {
    if (!inQueue(queue as QueueId, claim, viewerUserId, today)) return false;
    if (!passes(claim.claimStatus, filters.statuses, filters.excludedStatuses)) return false;
    if (!passes(assignedLabel(claim, unassignedLabel), filters.assigned, filters.excludedAssigned)) return false;
    if (!passes(claim.propertyName, filters.properties, filters.excludedProperties)) return false;
    return matchesSearch(search, COLUMNS.map((column) => cellText(claim, column.key, unassignedLabel)));
  });
}

/** Overdue first, then the earliest next action, then the oldest claim. The list's order until a header is clicked. */
export function defaultOrder(claims: readonly Claim[]): Claim[] {
  return [...claims].sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    const an = a.nextActionDate || "9999";
    const bn = b.nextActionDate || "9999";
    if (an !== bn) return an < bn ? -1 : 1;
    return a.created < b.created ? -1 : a.created > b.created ? 1 : 0;
  });
}

export function sortClaims(claims: readonly Claim[], key: string, dir: number, unassignedLabel = ""): Claim[] {
  const value = (claim: Claim): string | number => {
    if (key === "daysOpen") return claim.daysOpen;
    if (key === "paymentAmount") return Number(String(claim.paymentAmount || "").replace(/[$,]/g, "")) || 0;
    if (key === "nextActionDate" || key === "created") return claim[key];
    return cellText(claim, key as ColumnKey, unassignedLabel).toLowerCase();
  };
  return [...claims].sort((a, b) => {
    const av = value(a);
    const bv = value(b);
    if (av === bv) return 0;
    // Blank dates and text go last either way.
    if (av === "") return 1;
    if (bv === "") return -1;
    return (av < bv ? -1 : 1) * dir;
  });
}

export function filterChips(filters: ClaimFilters): Array<{ id: string; label: string; clear: Partial<ClaimFilters> }> {
  const chips: Array<{ id: string; label: string; clear: Partial<ClaimFilters> }> = [];
  const add = (id: string, name: string, selected: string[], excluded: string[], clear: Partial<ClaimFilters>) => {
    if (selected.length) chips.push({ id, label: `${name}: ${selected.join(", ")}`, clear });
    if (excluded.length) chips.push({ id: `${id}-not`, label: `${name} not: ${excluded.join(", ")}`, clear });
  };
  add("status", "Status", filters.statuses, filters.excludedStatuses, { statuses: [], excludedStatuses: [] });
  add("assigned", "Assigned to", filters.assigned, filters.excludedAssigned, { assigned: [], excludedAssigned: [] });
  add("property", "Property", filters.properties, filters.excludedProperties, { properties: [], excludedProperties: [] });
  return chips;
}

export function csvColumns(visibleKeys: ReadonlySet<string>, unassignedLabel: string): CsvColumn<Claim>[] {
  return COLUMNS.filter((column, index) => index === 0 || visibleKeys.has(column.key)).map((column) => ({
    label: column.label,
    value: (claim: Claim) => cellText(claim, column.key, unassignedLabel),
  }));
}

/** The claim's own form page (docs/claims/PLAN.md, "Native claim record"). */
export function claimHref(claim: Pick<Claim, "viewUrl">): string {
  return claim.viewUrl || "";
}
