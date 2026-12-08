import type { ApprovalKind, ApprovalPageData } from "./approvalCards";
import type { ContractorPageData } from "./contractorApprovalCards";

/**
 * The SPA's approval types (the Maestro's `action=approval&type=<type>`), in tab order, with the
 * classic labels and the card renderer's kind. The kind is also the key the classic pills read
 * from the Maestro `approval` tabs answer, mapped to `pages.<kind>`.
 */
export const APPROVAL_TYPES: ReadonlyArray<{ type: string; label: string; kind: ApprovalKind }> = [
  { type: "capex", label: "CapEx", kind: "capex" },
  { type: "revenueAdd", label: "Revenue Add", kind: "revenue" },
  { type: "nextYearCapex", label: "Next Year Budget Capex", kind: "nextYear" },
  { type: "solar", label: "Solar", kind: "solar" },
  { type: "pca", label: "PCA", kind: "pca" },
  { type: "insurance", label: "Insurance", kind: "insurance" },
  { type: "rm", label: "R&M", kind: "rm" },
  { type: "incident", label: "Incident Report", kind: "ir" },
  { type: "invoice", label: "Invoice", kind: "invoice" },
  { type: "siteAudit", label: "Site Audits", kind: "siteAudit" },
  { type: "completion", label: "Completion Verification", kind: "completion" },
  { type: "changeOrders", label: "Change Orders", kind: "changeOrder" },
  { type: "contractors", label: "Contractors", kind: "contractor" },
];

/**
 * The CapEx page's type pills, in classic's order and wording (shared/approvalCards.ts PILLS): every
 * CapEx type shows them; every other approval type is its own page with no pills.
 */
export const CAPEX_PILLS: ReadonlyArray<{ type: string; label: string }> = [
  { type: "capex", label: "OBR / Lender" },
  { type: "nextYearCapex", label: "Budgeted CapEx" },
  { type: "revenueAdd", label: "Revenue Add" },
  { type: "solar", label: "Solar" },
  { type: "pca", label: "PCA" },
  { type: "insurance", label: "Insurance" },
];

export function typeInfo(type: string) {
  return APPROVAL_TYPES.find((t) => t.type === type) ?? null;
}

/** A page that wrote no JSON: the Maestro returns its text instead. */
export interface NoticePayload {
  cards: [];
  notice: string;
}

export type ApprovalPayload = ApprovalPageData | ContractorPageData | NoticePayload;

export function isNotice(p: unknown): p is NoticePayload {
  return !!p && typeof p === "object" && typeof (p as NoticePayload).notice === "string";
}
