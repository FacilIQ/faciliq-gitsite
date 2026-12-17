/**
 * Claims rules (docs/claims/PLAN.md). Pure: no `B`, no DOM, no clock.
 * A person changes a claim on its own form page; Claims Pre-Save runs every save through
 * `applyUpdate`. The option lists on the form are built from these lists (claims-native.mjs).
 *
 * Dates here are calendar dates as "YYYY-MM-DD". The caller supplies today.
 */

export const OPEN_STATUSES = [
  "New",
  "Documentation Pending",
  "Coverage Review",
  "Release Agreement Pending",
  "Manager Review",
  "Adjuster Review",
  "Approved – Payment Pending",
  "Legal Review",
  "Reopened",
] as const;

export const CLOSED_STATUSES = ["Paid", "Denied", "No Further Action Required", "No Coverage", "Duplicate"] as const;

/**
 * Status values a claim may still carry from before a rename (2026-12-14: No Action became No
 * Further Action Required, item name and value). The option item is renamed in place, so a claim's
 * own field reads the new value; the `savedValues` JSON of an older save can still hold the old one.
 * Damage to Company Property is an OBSOLETE item now: no claim had it, and none can pick it.
 */
export const LEGACY_STATUSES: Record<string, string> = { "No Action": "No Further Action Required" };

/** The status as it is called today. */
export function currentStatus(status: string): string {
  return LEGACY_STATUSES[status] || status;
}

export const ALL_STATUSES: readonly string[] = [...OPEN_STATUSES, ...CLOSED_STATUSES];

export const NEW_STATUS = "New";
export const REOPENED_STATUS = "Reopened";
export const DOCUMENTATION_PENDING = "Documentation Pending";
/** A Paid claim needs at least one payment or recovery row (Payments & Recoveries). */
export const PAID_STATUS = "Paid";

export type ClaimState = "Open" | "Closed";

export function isClosedStatus(status: string): boolean {
  return (CLOSED_STATUSES as readonly string[]).indexOf(currentStatus(status)) !== -1;
}

export function claimState(status: string): ClaimState {
  return isClosedStatus(status) ? "Closed" : "Open";
}

/** Who the documentation is waiting on, and how many calendar days that allows. */
export const DOCUMENTATION_FROM: Record<string, number> = {
  Property: 7,
  Tenant: 30,
  "Property/Tenant": 30,
  Vendor: 7,
};

/** The kinds of documentation a claim waits on, each its own row (Claim Documentation). */
export const DOCUMENTATION_TYPES = ["Vendor", "Tenant", "Property"] as const;

export const DOC_PENDING = "Pending";
export const DOC_COMPLETE = "Complete";
/** A pending row taken back before anything was added to it. Kept, so the history still reads. */
export const DOC_REMOVED = "Removed";

/**
 * Days to the next action while documentation is pending: the shortest wait among the rows still
 * pending, so the first follow-up comes due first. With nothing pending yet, the Property wait.
 */
export function documentationDays(pendingTypes: string[]): number {
  const days = (pendingTypes || []).map((t) => DOCUMENTATION_FROM[t]).filter((n) => n != null);
  return days.length ? Math.min(...days) : DOCUMENTATION_FROM.Property;
}

/** Calendar days allowed in a status before the next action is due. 48 hours is two days. */
export const STATUS_DAYS: Record<string, number> = {
  New: 2,
  "Coverage Review": 2,
  "Release Agreement Pending": 30,
  "Manager Review": 2,
  "Adjuster Review": 45,
  "Approved – Payment Pending": 30,
  "Legal Review": 14,
};

/** Days until the next action is due, or null when the status has no timeline (Reopened, closed). */
export function timelineDays(status: string, documentationFrom: string): number | null {
  if (status === DOCUMENTATION_PENDING) {
    const days = DOCUMENTATION_FROM[documentationFrom];
    return days == null ? null : days;
  }
  const days = STATUS_DAYS[status];
  return days == null ? null : days;
}

export function addDays(isoDate: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  const pad = (n: number) => (n < 10 ? "0" + n : String(n));
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}

/** Whole calendar days from `fromIso` to `toIso` (negative when `toIso` is earlier). */
export function daysBetween(fromIso: string, toIso: string): number {
  const ms = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  const diff = ms(toIso) - ms(fromIso);
  return isNaN(diff) ? 0 : Math.round(diff / 86400000);
}

/** The next action date for a status entered on `fromIso`; "" when the status has no timeline. */
export function nextActionDate(status: string, documentationFrom: string, fromIso: string): string {
  const days = timelineDays(status, documentationFrom);
  return days == null ? "" : addDays(fromIso, days);
}

export const DETERMINATIONS: Record<string, readonly string[]> = {
  Approved: [
    "Covered Loss - Water",
    "Covered Loss - Break-in",
    "Covered Loss - Infestation",
    "Covered Loss - Fire",
    "Covered Loss - Other",
    "Settlement Agreement",
    "Company Property Damage Paid",
  ],
  Denied: [
    "Surface/Ground Water",
    "Flood",
    "Mold/Mildew/Fungus",
    "Heat/Temperature Damage",
    "HVAC/Climate Control Issue",
    "Mysterious Disappearance",
    "No Evidence of Forcible Entry",
    "Infestation w/ food in unit",
    "Cause of loss not verified",
    "Insufficient documentation",
    "Claimed Property not covered",
    "Loss before active coverage",
    "Loss after coverage ended",
    "Intentional act",
    "Improperly Locked",
  ],
  "Referred to Third Party": [
    "Responsible Vendor/Contractor",
    "Moving company responsible",
    "Towing company responsible",
    "Utility company responsible",
    "Law enforcement/Emergency Services",
    "Other third parties responsible",
  ],
  Withdrawn: ["Tenant no longer pursuing claim"],
  Administrative: [
    "No tenant response",
    "Request documentation not received",
    "Duplicate",
    "Submitted in error",
    "Matter resolved without payment",
    "Tracking Purposes",
  ],
};

/**
 * The reason a person types in: offered under every determination, and picking it needs the text in
 * Other reason (`determinationReasonOther`). One item in the list, outside the determination groups.
 */
export const OTHER_REASON = "Other";

/** A determination's reasons, Other last. None for a determination that is not one of the choices. */
export function reasonsFor(determination: string): readonly string[] {
  const own = DETERMINATIONS[determination];
  return own ? [...own, OTHER_REASON] : [];
}

export const NOTE_TYPES = [
  "General",
  "Tenant Contact",
  "Vendor Contact",
  "Adjuster",
  "Payment",
  "Legal",
  "Closing",
] as const;

export const CLOSING_NOTE_TYPE = "Closing";

/** Blank Assigned To means the Claims Department queue. */
export const UNASSIGNED_LABEL = "Claims Department";
/** How a blank Assigned To reads on the claim page and the claims list. History keeps UNASSIGNED_LABEL. */
export const UNASSIGNED_DISPLAY = "Claims Department (unassigned)";

export const SYSTEM_USER = "System";

// ── Claim numbers ────────────────────────────────────────────────────────────

/** The ticket number without its "IR-": claim CL-L009-12-1 belongs to incident IR-L009-12. */
function ticketCore(ticketNumber: string): string {
  return String(ticketNumber || "")
    .trim()
    .replace(/^IR-/i, "");
}

export function claimNumber(ticketNumber: string, n: number): string {
  return "CL-" + ticketCore(ticketNumber) + "-" + n;
}

/**
 * The next free `CL-<ticket>-<n>` given the claim numbers already on the property. Two incident
 * reports can share a ticket number, so every claim with this prefix counts, not only the
 * incident's own. Claims numbered before the "IR-" was dropped (CL-IR-...) count too.
 */
export function nextClaimNumber(ticketNumber: string, existing: string[]): string {
  const core = ticketCore(ticketNumber);
  const prefixes = ["CL-" + core + "-", "CL-IR-" + core + "-"];
  let max = 0;
  let count = 0;
  (existing || []).forEach((num) => {
    const s = String(num || "");
    const prefix = prefixes.filter((p) => s.indexOf(p) === 0)[0];
    if (!prefix) return;
    count++;
    const n = parseInt(s.slice(prefix.length), 10);
    if (!isNaN(n) && n > max) max = n;
  });
  // A row with an unreadable suffix still counts, so two claims never share a number.
  return claimNumber(ticketNumber, Math.max(max, count) + 1);
}

// ── Automatic claims ─────────────────────────────────────────────────────────

/**
 * An incident opens a claim on its own when it is submitted, at least one of its types is in the
 * Property Settings list, and it has no claim yet. An empty setting means no automatic claims.
 */
export function shouldAutoCreate(
  incidentTypes: string[],
  settingTypes: string[],
  existingClaims: number,
  submitted: boolean,
): boolean {
  if (!submitted || existingClaims > 0) return false;
  const wanted = (settingTypes || []).filter((t) => !!t);
  if (!wanted.length) return false;
  return (incidentTypes || []).some((t) => !!t && wanted.indexOf(t) !== -1);
}

// ── Status picker ────────────────────────────────────────────────────────────

/**
 * The statuses offered in the status dropdown. Reopened is never picked there: a closed claim is
 * reopened with its Reopen button. A claim already Reopened keeps it as its current value.
 */
export function statusChoices(current: string): string[] {
  return ALL_STATUSES.filter((s) => s !== REOPENED_STATUS || current === REOPENED_STATUS);
}

// ── Updates ──────────────────────────────────────────────────────────────────

/** The fields of a claim that a person can change, plus the ones the rules set for them. */
export interface ClaimValues {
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
  /** What the person typed when the reason is Other; "" for any other reason. */
  determinationReasonOther: string;
  /** "" when blank, else a plain number string with two decimals ("1250.00"). */
  paymentAmount: string;
  determinationDate: string;
  determinedBy: string;
  closingNotes: string;
  closedBy: string;
}

export type ClaimPatch = Partial<
  Pick<
    ClaimValues,
    | "claimStatus"
    | "assignedToName"
    | "assignedToUserId"
    | "nextActionDate"
    | "externalClaimNumber"
    | "relatedClaimNumber"
    | "documentationFrom"
    | "pendingReason"
    | "determination"
    | "determinationReason"
    | "determinationReasonOther"
    | "paymentAmount"
    | "closingNotes"
  >
>;

export interface HistoryRow {
  changedBy: string;
  fieldAction: string;
  oldValue: string;
  newValue: string;
}

export interface UpdateResult {
  ok: boolean;
  error: string;
  next: ClaimValues;
  history: HistoryRow[];
  /** This save moved the claim from open to closed: the caller stamps Closed Date. */
  closed: boolean;
  /** This save reopened a closed claim: the caller clears Closed Date. */
  reopened: boolean;
}

export function emptyClaim(): ClaimValues {
  return {
    claimStatus: NEW_STATUS,
    assignedToName: "",
    assignedToUserId: "",
    nextActionDate: "",
    nextActionOverridden: false,
    externalClaimNumber: "",
    relatedClaimNumber: "",
    documentationFrom: "",
    pendingReason: "",
    determination: "",
    determinationReason: "",
    determinationReasonOther: "",
    paymentAmount: "",
    determinationDate: "",
    determinedBy: "",
    closingNotes: "",
    closedBy: "",
  };
}

function clean(v: unknown): string {
  return String(v == null ? "" : v).trim();
}

/** "" for blank, a two-decimal number string for a valid amount, null for anything else. */
export function normalizeAmount(v: unknown): string | null {
  const s = clean(v).replace(/[$,\s]/g, "");
  if (!s) return "";
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s).toFixed(2);
}

function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;
}

const LABELS: Array<[keyof ClaimValues, string]> = [
  ["claimStatus", "Status"],
  ["assignedToName", "Assigned To"],
  ["externalClaimNumber", "External Claim #"],
  ["relatedClaimNumber", "Related Claim #"],
  ["documentationFrom", "Documentation From"],
  ["pendingReason", "Pending Reason"],
  ["determination", "Determination"],
  ["determinationReason", "Determination Reason"],
  ["determinationReasonOther", "Other Reason"],
  ["paymentAmount", "Payment Amount"],
  ["determinationDate", "Determination Date"],
  ["determinedBy", "Determined By"],
  ["closingNotes", "Closing Notes"],
];

/** The fields a person edits on the claim page. */
const PATCH_KEYS = [
  "claimStatus",
  "assignedToUserId",
  "nextActionDate",
  "externalClaimNumber",
  "relatedClaimNumber",
  "documentationFrom",
  "pendingReason",
  "determination",
  "determinationReason",
  "determinationReasonOther",
  "paymentAmount",
  "closingNotes",
] as const;

/**
 * What a save on the claim page changed: the edited fields that differ from the last save. The
 * Claims pre-save feeds this to applyUpdate, as the endpoint once fed it the page's patch.
 */
export function patchFrom(before: ClaimValues, after: ClaimValues): ClaimPatch {
  const patch: ClaimPatch = {};
  PATCH_KEYS.forEach((k) => {
    if (before[k] !== after[k]) patch[k] = after[k];
  });
  return patch;
}

function fail(current: ClaimValues, error: string): UpdateResult {
  return { ok: false, error, next: current, history: [], closed: false, reopened: false };
}

/**
 * Apply a person's changes to a claim. Returns the new values and the history rows to write, or
 * an error and the claim unchanged. Nothing is written when no field changed.
 */
export function applyUpdate(
  current: ClaimValues,
  patch: ClaimPatch,
  ctx: { user: string; today: string },
): UpdateResult {
  const next: ClaimValues = { ...current };
  const has = (k: keyof ClaimPatch) => patch[k] !== undefined;
  const user = clean(ctx.user) || SYSTEM_USER;

  // A closed claim is read-only. The one change it takes is its Reopen button: status Reopened.
  if (isClosedStatus(current.claimStatus)) {
    const changed = (Object.keys(patch) as (keyof ClaimPatch)[]).filter(
      (k) => patch[k] !== undefined && clean(patch[k]) !== clean(current[k]),
    );
    const reopening = clean(patch.claimStatus) === REOPENED_STATUS;
    if (changed.length && (!reopening || changed.some((k) => k !== "claimStatus"))) {
      return fail(current, "This claim is closed. Reopen it to change it.");
    }
  }

  (
    [
      "externalClaimNumber",
      "relatedClaimNumber",
      "pendingReason",
      "closingNotes",
      "assignedToName",
      "assignedToUserId",
      "documentationFrom",
    ] as const
  ).forEach((k) => {
    if (has(k)) next[k] = clean(patch[k]);
  });
  // Blank Assigned To is the Claims Department: a name and its user id travel together.
  if (!next.assignedToUserId) next.assignedToName = "";

  if (next.documentationFrom && DOCUMENTATION_FROM[next.documentationFrom] == null) {
    return fail(current, "Documentation From is not one of the choices.");
  }

  if (has("paymentAmount")) {
    const amount = normalizeAmount(patch.paymentAmount);
    if (amount == null) return fail(current, "Payment Amount must be a number.");
    next.paymentAmount = amount;
  }

  // Determination: a new one clears the reason unless the same save picks a reason for it.
  if (has("determination")) {
    const det = clean(patch.determination);
    if (det && !DETERMINATIONS[det]) return fail(current, "Determination is not one of the choices.");
    if (det !== current.determination) next.determinationReason = "";
    next.determination = det;
  }
  if (has("determinationReason")) next.determinationReason = clean(patch.determinationReason);
  if (!next.determination) next.determinationReason = "";
  if (has("determinationReasonOther")) next.determinationReasonOther = clean(patch.determinationReasonOther);
  if (next.determinationReason !== OTHER_REASON) next.determinationReasonOther = "";
  if (
    next.determinationReason &&
    reasonsFor(next.determination).indexOf(next.determinationReason) === -1
  ) {
    return fail(current, "Determination Reason does not belong to " + next.determination + ".");
  }
  if (next.determination !== current.determination) {
    next.determinationDate = next.determination ? ctx.today : "";
    next.determinedBy = next.determination ? user : "";
  }

  // Status.
  if (has("claimStatus")) {
    const status = currentStatus(clean(patch.claimStatus));
    if (ALL_STATUSES.indexOf(status) === -1) return fail(current, "Status is not one of the choices.");
    if (status === REOPENED_STATUS && status !== current.claimStatus && !isClosedStatus(current.claimStatus)) {
      return fail(current, "Reopened is only for a closed claim.");
    }
    next.claimStatus = status;
  }
  const wasClosed = isClosedStatus(current.claimStatus);
  const nowClosed = isClosedStatus(next.claimStatus);
  const closed = !wasClosed && nowClosed;
  const reopened = wasClosed && !nowClosed;

  if (nowClosed && !next.determination) {
    return fail(current, "A determination is required to close a claim.");
  }
  if (closed) next.closedBy = user;
  if (reopened) next.closedBy = "";

  // Next action date: the claim page fills it in the moment a status is picked, and the person can
  // change it from there. A save stores what the page sends; it never re-dates the claim itself.
  if (has("nextActionDate")) {
    const typed = clean(patch.nextActionDate);
    if (typed && !isIsoDate(typed)) return fail(current, "Next Action Date is not a date.");
    next.nextActionDate = typed;
  }
  next.nextActionOverridden = false;
  if (nowClosed) next.nextActionDate = "";

  const history: HistoryRow[] = [];
  const row = (fieldAction: string, oldValue: string, newValue: string, by?: string) =>
    history.push({ changedBy: by || user, fieldAction, oldValue, newValue });

  LABELS.forEach(([key, label]) => {
    const before = String(current[key]);
    const after = String(next[key]);
    if (before === after) return;
    const auto = key === "determinationDate" || key === "determinedBy";
    const shown = (v: string) => (key === "assignedToName" && !v ? UNASSIGNED_LABEL : v);
    row(label, shown(before), shown(after), auto ? SYSTEM_USER : user);
    if (key === "claimStatus") {
      if (closed) row("Claim closed", "", next.claimStatus);
      if (reopened) row("Claim reopened", current.claimStatus, next.claimStatus);
    }
  });
  if (next.nextActionDate !== current.nextActionDate) {
    row("Next Action Date", current.nextActionDate, next.nextActionDate, nowClosed ? SYSTEM_USER : user);
  }

  return { ok: true, error: "", next, history, closed, reopened };
}

// ── Required fields ──────────────────────────────────────────────────────────

/** A field a claim still needs before it can be saved, and what to tell the person. */
export interface MissingField {
  key: RequiredKey;
  message: string;
}

export type RequiredKey =
  | "claimStatus"
  | "determination"
  | "determinationReason"
  | "determinationReasonOther"
  | "documentation"
  | "payments";

export interface RequiredValues {
  claimStatus: string;
  determination: string;
  determinationReason?: string;
  determinationReasonOther?: string;
}

/**
 * What the claim requires right now, filled in or not: a status always; a determination to close;
 * a reason once a determination with reasons is picked; at least one documentation row while
 * Documentation Pending. The claim page marks these as the person works.
 */
export function requiredFields(values: RequiredValues): RequiredKey[] {
  const out: RequiredKey[] = ["claimStatus"];
  const status = clean(values.claimStatus);
  const det = clean(values.determination);
  if (isClosedStatus(status)) out.push("determination");
  if (det && reasonsFor(det).length) out.push("determinationReason");
  if (det && clean(values.determinationReason) === OTHER_REASON) out.push("determinationReasonOther");
  if (status === DOCUMENTATION_PENDING) out.push("documentation");
  if (status === PAID_STATUS) out.push("payments");
  return out;
}

/**
 * The required fields that are still empty. The claim page marks these before Save, and the
 * pre-save refuses the save when one is missing.
 */
export function missingFields(values: RequiredValues, documentationRows: number, paymentRows: number): MissingField[] {
  const out: MissingField[] = [];
  const det = clean(values.determination);
  requiredFields(values).forEach((key) => {
    if (key === "claimStatus" && !clean(values.claimStatus)) out.push({ key, message: "Pick a claim status." });
    if (key === "determination" && !det) out.push({ key, message: "A determination is required to close a claim." });
    if (key === "determinationReason" && !clean(values.determinationReason)) {
      out.push({ key, message: `Pick a determination reason for ${det}.` });
    }
    if (key === "determinationReasonOther" && !clean(values.determinationReasonOther)) {
      out.push({ key, message: "Type the other reason." });
    }
    if (key === "documentation" && documentationRows < 1) {
      out.push({ key, message: "Documentation Pending needs at least one documentation item. Use + Add Documentation." });
    }
    if (key === "payments" && paymentRows < 1) {
      out.push({ key, message: "Paid needs at least one payment or recovery. Use + Payment or + Recovery under Payments & Recoveries." });
    }
  });
  return out;
}

/** The history a new claim starts with. */
export function createdHistory(number: string, createdBy: string, auto: boolean): HistoryRow[] {
  return [
    {
      changedBy: auto ? SYSTEM_USER : clean(createdBy) || SYSTEM_USER,
      fieldAction: auto ? "Claim created automatically" : "Claim created",
      oldValue: "",
      newValue: number,
    },
  ];
}

export function noteHistory(noteType: string, author: string): HistoryRow {
  return { changedBy: clean(author) || SYSTEM_USER, fieldAction: "Note added", oldValue: "", newValue: noteType };
}

export function validateNote(noteType: string, text: string): string {
  if ((NOTE_TYPES as readonly string[]).indexOf(noteType) === -1) return "Note type is not one of the choices.";
  if (!clean(text)) return "Write a note first.";
  return "";
}

// ── Payments & Recoveries ────────────────────────────────────────────────────

/** Payment is money going out; Recovery is money coming in. */
export const PAYMENT_TYPE = "Payment";
export const RECOVERY_TYPE = "Recovery";
export const PAYMENT_TYPES = [PAYMENT_TYPE, RECOVERY_TYPE] as const;
export const PAYMENT_METHODS = ["Check", "ACH", "Wire", "Card", "Other"] as const;

export interface PaymentLine {
  type: string;
  amount: string;
  voided: boolean;
}

export interface PaymentTotals {
  /** Money out, "0.00". */
  paid: string;
  /** Money in. */
  recovered: string;
  /** Paid minus recovered; negative when more came in than went out. */
  net: string;
  /** Rows that count (not voided). */
  count: number;
}

function cents(amount: string): number {
  const n = Number(amount);
  return isNaN(n) ? 0 : Math.round(n * 100);
}

/** Totals over the rows that are not voided, summed in cents. */
export function paymentTotals(rows: PaymentLine[]): PaymentTotals {
  let paid = 0;
  let recovered = 0;
  let count = 0;
  rows.forEach((r) => {
    if (r.voided) return;
    count++;
    if (clean(r.type) === RECOVERY_TYPE) recovered += cents(r.amount);
    else paid += cents(r.amount);
  });
  const fixed = (c: number) => (c / 100).toFixed(2);
  return { paid: fixed(paid), recovered: fixed(recovered), net: fixed(paid - recovered), count };
}

export interface PaymentInput {
  type: unknown;
  date: unknown;
  party: unknown;
  method: unknown;
  amount: unknown;
  note: unknown;
}

export interface PaymentValues {
  type: string;
  date: string;
  party: string;
  method: string;
  amount: string;
  note: string;
}

/** Check a new payment or recovery. The amount is positive; its type says which way it went. */
export function validatePayment(v: PaymentInput): { ok: true; value: PaymentValues } | { ok: false; error: string } {
  const type = clean(v.type);
  if ((PAYMENT_TYPES as readonly string[]).indexOf(type) === -1) return { ok: false, error: "Choose Payment or Recovery." };
  const date = clean(v.date);
  if (!isIsoDate(date)) return { ok: false, error: "Enter the date." };
  const party = clean(v.party);
  if (!party) return { ok: false, error: type === RECOVERY_TYPE ? "Enter who it was received from." : "Enter who it was paid to." };
  const method = clean(v.method);
  if (method && (PAYMENT_METHODS as readonly string[]).indexOf(method) === -1) return { ok: false, error: "Method is not one of the choices." };
  const amount = normalizeAmount(v.amount);
  if (!amount || Number(amount) <= 0) return { ok: false, error: "Enter an amount greater than zero." };
  return { ok: true, value: { type, date, party, method, amount, note: clean(v.note) } };
}

// ── List ─────────────────────────────────────────────────────────────────────

export function isOverdue(status: string, nextAction: string, today: string): boolean {
  return !isClosedStatus(status) && !!nextAction && daysBetween(nextAction, today) > 0;
}

export function isDueToday(status: string, nextAction: string, today: string): boolean {
  return !isClosedStatus(status) && !!nextAction && nextAction === today;
}

/** Days from the day the claim was created to today, or to the day it closed. */
export function daysOpen(createdIso: string, closedIso: string, today: string): number {
  return Math.max(0, daysBetween(createdIso, closedIso || today));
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

// ── Incident sign-off ────────────────────────────────────────────────────────

export interface ClaimSignOff {
  name: string;
  /** "" in the copy shown to someone without the claims permission. */
  claimNumber: string;
  /** yyyy-mm-dd */
  date: string;
}

/** The text kept on the incident report (claimSignOff) when a claims user completes it. */
export function claimSignOffText(name: string, claimNumber: string, date: string): string {
  return name + " (Claims" + (claimNumber ? ", " + claimNumber : "") + ") on " + date;
}

export function parseClaimSignOff(value: string): ClaimSignOff | null {
  const m = /^(.*) \(Claims(?:, (.*))?\) on (\d{4}-\d{2}-\d{2})$/.exec(String(value || "").trim());
  if (!m || !m[1].trim()) return null;
  return { name: m[1].trim(), claimNumber: (m[2] || "").trim(), date: m[3] };
}

/** The sign-off without its claim number, for a viewer who may not know the claim exists. */
export function publicClaimSignOff(value: string): string {
  const s = parseClaimSignOff(value);
  return s ? claimSignOffText(s.name, "", s.date) : "";
}
