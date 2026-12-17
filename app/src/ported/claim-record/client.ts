// Claim record page, ported from faciliq-relate-apps apps/merge-reports/vanilla/claim-record
// (static/script.ts, the page script; its server code runs in the Maestro, action=claimRecord, and
// returns the same JSON the classic page embeds). Draws the claim in the classic sections: the claim
// on the left (dates, Claims management, Payments & Recoveries, Documentation pending, Closing
// notes, Action items, Claim documents, Claim notes, Claim history) and its incident report on the
// right. Styling is the classic page's, scoped to #clRec.
//
// Port changes (everything else is the classic code):
// - The classic page moves each claim field's own Relate input (mergeTag "F") into its section and
//   saves with the form's Save. Here the same inputs (same choices, from the classic rules) are
//   built in the page, and Save / Reopen post them to the Maestro (claimSave), which writes the
//   fields as the caller and commits, so Claims Pre-Save checks and finishes the save as on classic.
// - Files upload through the Maestro (claimUpload, the classic upload code behind the claims
//   check); the classic page posts them to the classic upload endpoint itself. A plain file picker, no Dropzone.
// - After a write the page reads the claim again from the Maestro (classic re-read its own page).
// - Claim notes: + Note opens a dialog here (Maestro claimNote, the same Global Notes row the
//   classic note popup saves). Note and action item Edit links open the classic page / SPA editor.
// - Documentation, payments, action items and the incident close-out post to the classic /b/claims
//   with the classic bodies, as on the classic page.
// - Files and photos open in a new tab (the classic document viewer is not ported).
import { assignablePeople } from "../../lib/assignablePeople";
import SweetAlert from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { cleanFragment } from "../../lib/safeHtml";
import { statusBadgeHtml } from "../project-contracting/vendor/statusBadge";
import {
  PAYMENT_TYPE,
  RECOVERY_TYPE,
  isClosedStatus,
  missingFields,
  paymentTotals,
  reasonsFor,
  requiredFields,
  validatePayment,
  type MissingField,
} from "./rules";

interface Note {
  noteType: string;
  note: string;
  author: string;
  at: number | null;
}
interface Change {
  at: number | null;
  by: string;
  what: string;
  from: string;
  to: string;
}
interface FileLink {
  name: string;
  url: string;
  at: number | null;
}
interface Documentation {
  id: string;
  docType: string;
  note: string;
  status: string;
  requestedAt: number | null;
  requestedBy: string;
  completedAt: number | null;
  completedBy: string;
  files: FileLink[];
}
interface Payment {
  id: string;
  type: string;
  date: string;
  party: string;
  method: string;
  amount: string;
  note: string;
  addedBy: string;
  addedAt: number | null;
  voided: boolean;
  voidedBy: string;
  voidedAt: number | null;
}
interface ClaimRecord {
  access: boolean;
  error?: boolean;
  canEdit: boolean;
  propertyId: string;
  claimId: string;
  claimNumber: string;
  status: string;
  closed: boolean;
  nextActionDate: string;
  overdue: boolean;
  assignedToUserId: string;
  assignedToName: string;
  unassignedLabel: string;
  created: string;
  createdBy: string;
  daysOpen: number;
  determination: string;
  determinationReason: string;
  /** The typed reason when the reason is Other. */
  determinationReasonOther: string;
  /** The reason item that asks for the typed reason ("Other"). */
  otherReason: string;
  determinationDate: string;
  determinedBy: string;
  relatedClaims: { claimNumber: string; status: string; url: string }[];
  closingNotes: string;
  closedDate: string;
  closedBy: string;
  autoCreated: boolean;
  documentationDays: Record<string, number>;
  documentationTypes: string[];
  statusDays: Record<string, number>;
  reopenedStatus: string;
  documentation: Documentation[];
  claimFiles: FileLink[];
  payments: Payment[];
  paymentTypes: string[];
  paymentMethods: string[];
  noteTypes: string[];
  incident: {
    ticketNumber: string;
    submitted: boolean;
    completed: boolean;
    viewUrl: string;
    types: string[];
    description: string;
    documents: FileLink[];
    photos: FileLink[];
  } | null;
  notes: Note[];
  history: Change[];
  assignees: { userId: string; name: string }[];
  propertyPeople: { userId: string; name: string }[];
  canCloseIncident: boolean;
}

type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const DOCUMENTATION_PENDING = "Documentation Pending";
const DOC_COMPLETE = "Complete";
const CLAIM_FILE_TYPE = "Claim document";
const CANCEL_COLOR = "#5B6B7C";

function esc(value: unknown): string {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function day(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[2]}/${m[3]}/${m[1]}` : "";
}

function stamp(ms: number | null): string {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.toLocaleDateString("en-US")} ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

function money(amount: string): string {
  if (!amount) return "";
  const n = Number(amount);
  return isNaN(n) ? amount : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Today plus `days`, as YYYY-MM-DD in the viewer's calendar. */
function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ── SPA glue: the Maestro payload, the page's own inputs, saves ─────────────

/** The choices the classic inputs offer (Maestro claimRecord, from the classic rules). */
export interface ClaimChoices {
  statuses: { value: string; group: string }[];
  determinations: { value: string; reasons: string[] }[];
  /** "Other", or "" on an org without the typed reason field. */
  otherReason?: string;
  reopened: string;
}

/** Maestro claimRecord: the classic page's JSON plus the shared Notes / Action Items list HTML. */
export interface ClaimPayload {
  data: ClaimRecord;
  notes: string;
  actionItems: string;
  errors: string[];
  choices: ClaimChoices;
}

export interface ClaimPageOptions {
  /** Read the claim again (Maestro claimRecord). */
  load: () => Promise<ClaimPayload>;
  /** Draw the page again from a fresh read (after a save of the claim's own fields). */
  reload: () => void;
  /** Open an SPA path through the router. */
  navigate: (path: string) => void;
  /** The SPA path of an entry on this claim's property (claims, incidentReport, actionItemsForm). */
  entryPath: (form: string, entryId: string) => string;
  /** The SPA basename, to tell SPA links from others. */
  base: string;
  /** The classic site, for links that stay classic (a note's Edit). */
  classicOrigin: string;
  /** Maestro POST (JSON); rejects with the server's message. */
  maestroPost: (action: string, payload: Record<string, unknown>) => Promise<any>;
}

let current: ClaimRecord | null = null;
let payload: ClaimPayload | null = null;
let options: ClaimPageOptions | null = null;
/** Something typed or picked that is not saved yet (the classic form's _fieldChanged). */
let dirty = false;
/** What the inputs held when the claim was drawn, and the stored values they were drawn from. */
let start: Record<string, string> = {};
let loaded: Record<string, string> = {};

function readData(): ClaimRecord | null {
  return current;
}

/** The ids a classic view link carries (_id = property, _id2 = entry). */
function idsOf(url: string): { propertyId: string; entryId: string } | null {
  try {
    const p = new URL(url, "https://spa.local").searchParams;
    const propertyId = (p.get("_id") || "").trim();
    const entryId = (p.get("_id2") || "").trim();
    return propertyId && entryId ? { propertyId, entryId } : null;
  } catch (e) {
    return null;
  }
}

/** The payload with the classic view links of related claims and the incident turned into SPA links. */
function withSpaLinks(d: ClaimRecord, opts: ClaimPageOptions): ClaimRecord {
  const link = (url: string, form: string) => {
    const ids = url ? idsOf(url) : null;
    return ids && ids.propertyId === d.propertyId ? opts.base + opts.entryPath(form, ids.entryId) : "";
  };
  return {
    ...d,
    relatedClaims: (d.relatedClaims || []).map((c) => ({ ...c, url: link(c.url, "claims") })),
    incident: d.incident ? { ...d.incident, viewUrl: link(d.incident.viewUrl, "incidentReport") } : null,
  };
}

/** A field's input, built by buildInputs: still in its holder, or already placed. */
function input(fid: string): FieldEl | null {
  return document.querySelector<FieldEl>(`#clRecInputs [data-fid="${fid}"], #clRec [data-fid="${fid}"]`);
}

/** Whether this page can save the claim: Full Access and the inputs are here. */
function editable(_host: HTMLElement, d: ClaimRecord): boolean {
  return d.canEdit && !!input("claimStatus");
}

function option(value: string, label: string, selected: boolean): string {
  return `<option value="${esc(value)}"${selected ? " selected" : ""}>${esc(label)}</option>`;
}

/**
 * The inputs the classic page gets from the form (each field's own control), built from the same
 * choices: status grouped Open / Closed, determination, reason grouped by determination, assigned
 * to (a hidden user id the picker writes), next action date (MM/DD/YYYY), closing notes. Values
 * are the lists' export values, which the classic rules use as labels.
 */
function buildInputs(d: ClaimRecord, choices: ClaimChoices): string {
  const groups = ["Open", "Closed"]
    .map((g) => {
      const items = choices.statuses.filter((s) => s.group === g);
      return items.length ? `<optgroup label="${g}">${items.map((s) => option(s.value, s.value, s.value === d.status)).join("")}</optgroup>` : "";
    })
    .join("");
  const determinations = option("", "", !d.determination) + choices.determinations.map((x) => option(x.value, x.value, x.value === d.determination)).join("");
  const reasons =
    option("", "", !d.determinationReason) +
    choices.determinations
      .map((x) => `<optgroup label="${esc(x.value)}">${x.reasons.filter((r) => r !== choices.otherReason).map((r) => option(r, r, r === d.determinationReason && x.value === d.determination)).join("")}</optgroup>`)
      .join("") +
    (choices.otherReason ? option(choices.otherReason, choices.otherReason, d.determinationReason === choices.otherReason) : "");
  const next = day(d.nextActionDate);
  return `<div id="clRecInputs" class="clRec-hide">
      <select class="form-control" data-fid="claimStatus" aria-label="Claim status">${groups}</select>
      <input type="hidden" data-fid="assignedToUserId" value="${esc(d.assignedToUserId)}">
      <input type="text" class="form-control" data-fid="nextActionDate" value="${esc(next)}">
      <select class="form-control" data-fid="determination" aria-label="Determination">${determinations}</select>
      <select class="form-control" data-fid="determinationReason" aria-label="Determination reason">${reasons}</select>
      ${choices.otherReason ? `<input type="text" class="form-control" data-fid="determinationReasonOther" aria-label="Other reason" value="${esc(d.determinationReasonOther)}">` : ""}
      <textarea class="form-control" data-fid="closingNotes" rows="3" aria-label="Closing notes">${esc(d.closingNotes)}</textarea>
    </div>`;
}

/** What the page's inputs hold now, as claimSave takes them. */
function inputValues(): Record<string, string> {
  const v = (fid: string) => (input(fid)?.value || "").trim();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v("nextActionDate"));
  return {
    claimStatus: v("claimStatus"),
    assignedToUserId: v("assignedToUserId"),
    nextActionDate: m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : "",
    determination: v("determination"),
    determinationReason: v("determinationReason"),
    ...(input("determinationReasonOther") ? { determinationReasonOther: v("determinationReasonOther") } : {}),
    closingNotes: v("closingNotes"),
  };
}

function hideForm(mount: HTMLElement, message: string): void {
  mount.innerHTML = `<div class="clRec-denied">${esc(message)}</div>`;
  mount.classList.add("clRec--on");
}

function selectedText(select: HTMLSelectElement): string {
  const opt = select.options[select.selectedIndex];
  return opt && opt.value ? (opt.textContent || "").trim() : "";
}

function selectedGroup(select: HTMLSelectElement): string {
  const opt = select.options[select.selectedIndex];
  const group = opt && opt.parentElement;
  return group && group.tagName === "OPTGROUP" ? (group as HTMLOptGroupElement).label : "";
}

/** A closed status: its list group, or the rules where the org's list has no groups (some sites). */
function closedStatusChosen(status: HTMLSelectElement): boolean {
  const group = selectedGroup(status);
  return group ? group === "Closed" : isClosedStatus(selectedText(status));
}

/** Tell the form a field changed, as typing into it would. */
function touch(el: FieldEl): void {
  dirty = true;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** A section that folds; open unless `open` is false (Claim history starts closed). */
function card(id: string, title: string, body: string, extra = "", open = true): string {
  return `<details class="clRec-card clRec-card--fold" data-card="${id}"${open ? " open" : ""}${extra}>
      <summary class="clRec-card__title">${title}</summary>
      ${body}
    </details>`;
}

/** A section title with a button at its right; the button does not fold the section. */
function titleWithButton(title: string, button: string): string {
  return `<span>${esc(title)}</span>${button}`;
}

/** A labelled field: a slot the input moves into, or the value as text. */
function field(label: string, slot: string, text: string, wide = false, hint = "", required = false): string {
  return `<div class="clRec-field${wide ? " clRec-field--wide" : ""}">
      <span class="clRec-field__label">${esc(label)}${
        required
          ? ` <span class="clRec-req" data-req="${slot}" aria-label="required" hidden>*</span> <span class="clRec-reqTag" data-reqtag="${slot}" hidden>Required</span>`
          : ""
      }</span>
      <div class="clRec-slot" data-slot="${slot}"><span class="clRec-value">${text ? esc(text) : "—"}</span></div>
      ${hint ? `<span class="clRec-field__hint">${esc(hint)}</span>` : ""}
    </div>`;
}

function fact(label: string, value: string): string {
  return `<div class="clRec-fact"><dt>${esc(label)}</dt><dd>${value || "—"}</dd></div>`;
}

/** Full Access on an open claim: the only case where anything on the page can change. */
function canWork(d: ClaimRecord): boolean {
  return d.canEdit && !d.closed;
}

function header(d: ClaimRecord): string {
  return `<header class="clRec-head">
      <div class="clRec-title">
        <h1 class="clRec-number">${esc(d.claimNumber || "Claim")}</h1>
        <span data-status-pill>${statusBadgeHtml("claim", d.status)}</span>
        ${d.overdue ? `<span class="clRec-tag clRec-tag--overdue">Overdue</span>` : ""}
      </div>
    </header>
    <div class="clRec-message" role="alert" hidden></div>
    ${
      d.canCloseIncident
        ? `<div class="clRec-closeout">
            <div><strong>This claim is closed and the incident report is still open.</strong>
              <div class="clRec-closeout__sub">Signing completes incident report ${esc(d.incident ? d.incident.ticketNumber : "")} and removes its approvals that are still waiting.</div>
            </div>
            <button type="button" class="clRec-btn clRec-btn--primary" data-close-incident>Sign and complete incident report</button>
          </div>`
        : ""
    }`;
}

function management(d: ClaimRecord): string {
  const closed = d.closed
    ? `${field("Closed date", "closedDate", day(d.closedDate))}${field("Closed by", "closedBy", d.closedBy)}`
    : "";
  // Other claims on the same incident report; nothing at all when there are none.
  const related = d.relatedClaims.length
    ? `<div class="clRec-field clRec-field--wide">
        <span class="clRec-field__label">Related claims</span>
        <div class="clRec-related">${d.relatedClaims
          .map(
            (c) =>
              `<span class="clRec-related__item">${c.url ? `<a class="clRec-link" href="${esc(c.url)}">${esc(c.claimNumber)}</a>` : esc(c.claimNumber)}${c.status ? ` ${statusBadgeHtml("claim", c.status)}` : ""}</span>`,
          )
          .join("")}</div>
      </div>`
    : "";
  return card(
    "management",
    "Claims management",
    `<div class="clRec-grid">
        ${field("Claim status", "claimStatus", d.status, false, "", canWork(d))}
        ${field("Assigned to", "assignedToUserId", d.assignedToName)}
        ${field("Next action date", "nextActionDate", day(d.nextActionDate), false, canWork(d) ? "Filled in when you pick a status. You can change it." : "")}
        ${determinationFields(d)}
        ${closed}
        ${related}
      </div>`,
  );
}

function fileList(files: FileLink[]): string {
  if (!files.length) return "";
  return `<ul class="clRec-files">${files
    .map((f) => `<li><a class="clRec-link" href="${esc(f.url)}" data-doc-view data-doc-name="${esc(f.name)}">${esc(f.name)}</a>${f.at ? ` <span class="clRec-muted">${esc(stamp(f.at))}</span>` : ""}</li>`)
    .join("")}</ul>`;
}

/** The day a documentation row is needed by: requested plus the wait for who it is from (7 or 30 days). */
function neededBy(doc: Documentation, d: ClaimRecord): Date | null {
  const days = d.documentationDays[doc.docType];
  if (!doc.requestedAt || days == null) return null;
  const due = new Date(doc.requestedAt);
  due.setHours(0, 0, 0, 0);
  due.setDate(due.getDate() + days);
  return due;
}

/** Pending past the day it was needed by. */
function docOverdue(doc: Documentation, d: ClaimRecord): boolean {
  const due = neededBy(doc, d);
  if (!due || doc.status === DOC_COMPLETE) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today.getTime() > due.getTime();
}

function docPill(doc: Documentation, d: ClaimRecord): string {
  const pill = statusBadgeHtml("documentation", doc.status === DOC_COMPLETE ? "Complete" : "Pending");
  return docOverdue(doc, d) ? `${pill} ${statusBadgeHtml("documentation", "Overdue")}` : pill;
}

/** One documentation row: who it is from, what is needed and by when, its files, and (pending) its buttons at the right. */
function docRow(doc: Documentation, work: boolean, d: ClaimRecord): string {
  const done = doc.status === DOC_COMPLETE;
  const who = done
    ? `Completed ${esc(stamp(doc.completedAt))}${doc.completedBy ? ` by ${esc(doc.completedBy)}` : ""}`
    : `Requested ${esc(stamp(doc.requestedAt))}${doc.requestedBy ? ` by ${esc(doc.requestedBy)}` : ""}`;
  const pending = work && !done;
  const due = done ? null : neededBy(doc, d);
  const need =
    doc.note || pending
      ? `<div class="clRec-doc__line">
          <span class="clRec-doc__label">What is needed</span>
          <span class="clRec-pre">${doc.note ? esc(doc.note) : `<span class="clRec-muted">Not filled in</span>`}</span>
          ${pending ? `<button type="button" class="clRec-textBtn" data-doc-edit="${esc(doc.id)}" aria-label="Edit what is needed">Edit</button>` : ""}
        </div>`
      : "";
  const by = due
    ? `<div class="clRec-doc__line">
        <span class="clRec-doc__label">Due date</span>
        <span${docOverdue(doc, d) ? ` class="clRec-doc__late"` : ""}>${esc(due.toLocaleDateString("en-US"))}</span>
        <span class="clRec-muted">${esc(d.documentationDays[doc.docType])} days from the request</span>
      </div>`
    : "";
  // Complete needs the documents; a row with nothing in it can be deleted instead.
  const actions = pending
    ? `<div class="clRec-doc__actions">
        ${doc.files.length ? "" : `<button type="button" class="clRec-btn" data-doc-delete="${esc(doc.id)}">Delete</button>`}
        <button type="button" class="clRec-btn clRec-btn--secondary" data-doc-files="${esc(doc.id)}">+ Add documents</button>
        ${doc.files.length ? `<button type="button" class="clRec-btn clRec-btn--primary" data-doc-complete="${esc(doc.id)}">Mark complete</button>` : ""}
      </div>`
    : "";
  return `<div class="clRec-doc" data-doc="${esc(doc.id)}">
      <div class="clRec-doc__body">
        <div class="clRec-doc__head">
          <strong>${esc(doc.docType)} documentation</strong>
          ${docPill(doc, d)}
          <span class="clRec-muted clRec-doc__when">${who}</span>
        </div>
        ${need}
        ${by}
        ${fileList(doc.files)}
      </div>
      ${actions}
    </div>`;
}

function pendingDocs(d: ClaimRecord): Documentation[] {
  return d.documentation.filter((x) => x.status !== DOC_COMPLETE);
}

/** What the claim is waiting on. Always shown, so a request can be added whatever the status. */
function documentation(d: ClaimRecord): string {
  const pending = pendingDocs(d);
  const button = canWork(d) ? `<button type="button" class="clRec-btn clRec-btn--primary clRec-summaryBtn" data-add-documentation>+ Add documentation</button>` : "";
  const required = canWork(d) ? `<span class="clRec-reqTag" data-reqtag="documentation"${d.status === DOCUMENTATION_PENDING && !d.documentation.length ? "" : " hidden"}>Required</span>` : "";
  return card(
    "documentation",
    `<span>Documentation pending</span>${required}${button}`,
    pending.length
      ? `<div class="clRec-docs">${pending.map((x) => docRow(x, canWork(d), d)).join("")}</div>`
      : `<p class="clRec-empty">Nothing pending. Add what the claim is waiting on from the vendor, tenant or property.</p>`,
  );
}

/** Every file on the claim: completed documentation, and documents added to the claim itself. */
function claimDocuments(d: ClaimRecord): string {
  const done = d.documentation.filter((x) => x.status === DOC_COMPLETE);
  const button = canWork(d) ? `<button type="button" class="clRec-btn clRec-btn--primary clRec-summaryBtn" data-add-files>+ Add documents</button>` : "";
  const count = done.reduce((n, x) => n + x.files.length, d.claimFiles.length);
  const general = d.claimFiles.length
    ? `<div class="clRec-doc"><div class="clRec-doc__body"><div class="clRec-doc__head"><strong>Claim documents</strong></div>${fileList(d.claimFiles)}</div></div>`
    : "";
  return card(
    "documents",
    titleWithButton("Claim documents", `<span class="clRec-count">${count}</span>${button}`),
    done.length || general
      ? `<div class="clRec-docs">${done.map((x) => docRow(x, false, d)).join("")}${general}</div>`
      : `<p class="clRec-empty">No documents yet.</p>`,
  );
}

/**
 * Determination and reason: the second row of Claims management, under status. The two share the
 * full width (payments have their own section).
 */
function determinationFields(d: ClaimRecord): string {
  const decided = d.determinationDate
    ? `${field("Determination date", "determinationDate", day(d.determinationDate))}${field("Determined by", "determinedBy", d.determinedBy)}`
    : "";
  const isOther = !!d.otherReason && d.determinationReason === d.otherReason;
  // Read-only, an Other reason reads as what was typed. Editing, the typed reason has its own box
  // under the pair, shown while Other is picked (wireReasons).
  const reasonText = isOther && d.determinationReasonOther && !canWork(d) ? `${d.otherReason}: ${d.determinationReasonOther}` : d.determinationReason;
  const other = canWork(d)
    ? `<div class="clRec-pair" data-other-reason${isOther ? "" : " hidden"}>
          <span></span>
          ${field("Other reason", "determinationReasonOther", d.determinationReasonOther, false, "Required when the reason is Other.", true)}
        </div>`
    : "";
  return `<div class="clRec-pair">
          ${field("Determination", "determination", d.determination, false, canWork(d) ? "Required to close the claim." : "", canWork(d))}
          ${field("Determination reason", "determinationReason", reasonText, false, canWork(d) ? "Required once a determination is picked." : "", canWork(d))}
        </div>
        ${other}
        ${decided}`;
}

/** Rows that count toward the totals and toward Paid. */
function livePayments(d: ClaimRecord): Payment[] {
  return d.payments.filter((p) => !p.voided);
}

function shortDay(ms: number | null): string {
  return ms ? new Date(ms).toLocaleDateString("en-US") : "";
}

function paymentRow(p: Payment, work: boolean): string {
  const recovery = p.type === RECOVERY_TYPE;
  const added = `Added by ${esc(p.addedBy || "Unknown")}${p.addedAt ? `, ${esc(shortDay(p.addedAt))}` : ""}`;
  const voided = p.voided
    ? ` · Voided${p.voidedBy ? ` by ${esc(p.voidedBy)}` : ""}${p.voidedAt ? `, ${esc(shortDay(p.voidedAt))}` : ""}`
    : "";
  return `<tr${p.voided ? ` class="clRec-pay--void"` : ""} data-payment="${esc(p.id)}">
      <td class="clRec-nowrap">${esc(day(p.date))}</td>
      <td><span class="clRec-payType clRec-payType--${recovery ? "in" : "out"}">${esc(p.type)}</span></td>
      <td>
        <div class="clRec-pay__party">${esc(p.party)}</div>
        ${p.note ? `<div class="clRec-pre clRec-pay__meta">${esc(p.note)}</div>` : ""}
        <div class="clRec-pay__meta">${added}${voided}</div>
      </td>
      <td>${esc(p.method)}</td>
      <td class="clRec-num">${recovery ? "" : esc(money(p.amount))}</td>
      <td class="clRec-num clRec-pay__in">${recovery ? esc(money(p.amount)) : ""}</td>
      <td class="clRec-num">${work && !p.voided ? `<button type="button" class="clRec-textBtn" data-void-payment="${esc(p.id)}">Void</button>` : ""}</td>
    </tr>`;
}

/**
 * Payments & Recoveries: money paid out on the claim and money recovered, with the totals and the
 * net cost (paid minus recovered). Always open. Voided rows stay, struck out, outside the totals.
 */
function payments(d: ClaimRecord): string {
  const t = paymentTotals(d.payments);
  const work = canWork(d);
  const buttons = work
    ? `<span class="clRec-payBtns">
        <button type="button" class="clRec-btn clRec-btn--primary" data-add-payment="${esc(PAYMENT_TYPE)}">+ Payment</button>
        <button type="button" class="clRec-btn clRec-btn--primary" data-add-payment="${esc(RECOVERY_TYPE)}">+ Recovery</button>
      </span>`
    : "";
  const required = work ? `<span class="clRec-reqTag" data-reqtag="payments" hidden>Required</span>` : "";
  const net = Number(t.net);
  const rows = d.payments.length
    ? `<div class="clRec-scroll"><table class="clRec-table clRec-payTable">
        <thead><tr><th>Date</th><th>Type</th><th>Paid to / Received from</th><th>Method</th><th class="clRec-num">Paid</th><th class="clRec-num">Recovered</th><th><span class="clRec-hide">Actions</span></th></tr></thead>
        <tbody>${d.payments.map((p) => paymentRow(p, work)).join("")}</tbody>
      </table></div>`
    : `<p class="clRec-empty">No payments or recoveries yet.${work ? " Use + Payment for money paid out and + Recovery for money coming in." : ""}</p>`;
  return `<section class="clRec-card" data-card="payments">
      <h3 class="clRec-card__title clRec-card__title--bar"><span>Payments &amp; Recoveries</span><span class="clRec-count">${t.count}</span>${required}${buttons}</h3>
      <div class="clRec-totals">
        <div class="clRec-total"><span class="clRec-total__label">Total paid</span><span class="clRec-total__value">${esc(money(t.paid))}</span></div>
        <div class="clRec-total"><span class="clRec-total__label">Total recovered</span><span class="clRec-total__value clRec-total__value--in">${esc(money(t.recovered))}</span></div>
        <div class="clRec-total clRec-total--net"><span class="clRec-total__label">Net cost</span><span class="clRec-total__value">${net < 0 ? "-" : ""}${esc(money(Math.abs(net).toFixed(2)))}</span><span class="clRec-total__hint">Paid minus recovered</span></div>
      </div>
      ${rows}
    </section>`;
}

function closing(d: ClaimRecord): string {
  return card(
    "closing",
    "Closing notes",
    `<div class="clRec-grid">${field("Closing notes (optional)", "closingNotes", d.closingNotes, true, canWork(d) ? "Saved as a Closing note when the claim closes." : "")}</div>`,
    d.closed || d.closingNotes ? "" : " hidden",
  );
}

/**
 * A card for one of the shared merge reports on the Claims form (Global Notes, Global Action Items),
 * the same sections Projects, R&M and Incident Report carry. adoptShared moves the report in.
 */
function sharedCard(id: string, title: string): string {
  return card(id, `<span>${esc(title)}</span><span data-shared-btn></span>`, `<div class="clRec-shared" data-shared-body><p class="clRec-empty">Loading…</p></div>`);
}

function historyRow(h: Change): string {
  return `<tr><td class="clRec-nowrap">${esc(stamp(h.at))}</td><td>${esc(h.by)}</td><td>${esc(h.what)}</td><td>${esc(h.from || "—")}</td><td>${esc(h.to || "—")}</td></tr>`;
}

function historyTable(rows: string): string {
  return `<div class="clRec-scroll"><table class="clRec-table"><thead><tr><th>Date / time</th><th>Changed by</th><th>Field / action</th><th>Old value</th><th>New value</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function history(d: ClaimRecord, open = false): string {
  const rows = d.history.map(historyRow).join("");
  return card(
    "history",
    `Claim history <span class="clRec-count">${d.history.length}</span>`,
    rows ? historyTable(rows) : `<p class="clRec-empty">No changes yet.</p>`,
    "",
    open,
  );
}

/** The claim's dates, at the top of the claim column. */
function dates(d: ClaimRecord): string {
  return card(
    "dates",
    "Claim dates",
    `<dl class="clRec-facts clRec-facts--row">
      ${fact("Created", esc(`${day(d.created)}${d.createdBy ? ` by ${d.createdBy}` : ""}`))}
      ${fact("Days open", esc(d.daysOpen))}
      ${fact("Determined", esc(d.determinationDate ? `${day(d.determinationDate)}${d.determinedBy ? ` by ${d.determinedBy}` : ""}` : ""))}
      ${fact("Closed", esc(d.closedDate ? `${day(d.closedDate)}${d.closedBy ? ` by ${d.closedBy}` : ""}` : ""))}
    </dl>`,
  );
}

/** The incident report's photos as thumbnails; each opens in the document viewer. */
function photoGrid(photos: FileLink[]): string {
  return `<ul class="clRec-photos">${photos
    .map(
      (p) =>
        `<li><a href="${esc(p.url)}" data-doc-view data-doc-name="${esc(p.name)}" title="${esc(p.name)}"><img src="${esc(p.url)}" alt="${esc(p.name)}" loading="lazy"></a></li>`,
    )
    .join("")}</ul>`;
}

function aside(d: ClaimRecord): string {
  const ir = d.incident;
  const irLink = ir
    ? ir.viewUrl
      ? `<a class="clRec-link" href="${esc(ir.viewUrl)}">${esc(ir.ticketNumber || "Open incident report")}</a>`
      : esc(ir.ticketNumber)
    : "";
  const irState = ir ? (ir.completed ? "Completed" : ir.submitted ? "Submitted" : "Not submitted") : "";
  // When Sign and complete incident report appears (the button sits above the cards).
  const signHint =
    ir && d.canEdit && !ir.completed && !d.canCloseIncident
      ? `<p class="clRec-field__hint">${
          !ir.submitted
            ? "Sign and complete becomes available once the incident report is submitted and the claim is closed."
            : d.closed
              ? "Signing off the incident report takes the incident completion permission."
              : "Close the claim to sign and complete this incident report."
        }</p>`
      : "";
  return `<aside class="clRec-side">
      ${card(
        "incident",
        "Incident report",
        ir
          ? `<dl class="clRec-facts">
              ${fact("Ticket", irLink)}
              ${fact("Incident status", esc(irState))}
              ${fact("Type of incident", esc(ir.types.join(", ")))}
              ${fact("Description", ir.description ? `<span class="clRec-pre">${esc(ir.description)}</span>` : "")}
            </dl>${signHint}
            <h3 class="clRec-subhead">Documents <span class="clRec-count">${ir.documents.length}</span></h3>
            ${ir.documents.length ? fileList(ir.documents) : `<p class="clRec-empty">No documents on the incident report.</p>`}
            <h3 class="clRec-subhead">Photos <span class="clRec-count">${ir.photos.length}</span></h3>
            ${ir.photos.length ? photoGrid(ir.photos) : `<p class="clRec-empty">No photos on the incident report.</p>`}`
          : `<p class="clRec-empty">The incident report for this claim was not found.</p>`,
      )}
    </aside>`;
}

function page(d: ClaimRecord, canWrite: boolean): string {
  let actions = "";
  if (canWrite && d.closed)
    actions = `<div class="clRec-actions clRec-actions--closed">
        <span class="clRec-muted">This claim is closed. Reopen it to make changes.</span>
        <button type="button" class="clRec-btn clRec-btn--primary" data-reopen>Reopen claim</button>
      </div>`;
  else if (!d.canEdit) actions = `<p class="clRec-muted">You can view this claim. Changing it takes Full Access to claims.</p>`;
  // Save claim and Cancel: dockFooter moves them into the form's sticky footer.
  const footer =
    canWrite && !d.closed
      ? `<div class="clRec-footer">
          <button type="button" class="clRec-btn clRec-btn--primary" data-save>Save claim</button>
          <button type="button" class="clRec-btn clRec-btn--quiet" data-cancel>Cancel</button>
        </div>`
      : "";
  return `${header(d)}
    <div class="clRec-layout">
      <div class="clRec-main">
        ${dates(d)}
        ${management(d)}
        ${payments(d)}
        ${documentation(d)}
        ${closing(d)}
        ${actions}
        ${sharedCard("actionItems", "Action items")}
        ${claimDocuments(d)}
        ${sharedCard("notes", "Claim notes")}
        ${history(d)}
      </div>
      ${aside(d)}
    </div>
    ${footer}`;
}

/** Put a field's own input in its slot. */
function place(host: HTMLElement, fid: string, el: Element): void {
  const slot = host.querySelector<HTMLElement>(`[data-slot="${fid}"]`);
  if (!slot) return;
  slot.innerHTML = "";
  slot.appendChild(el);
}

/** Assigned To: a picker of the people with Full Access here, writing the hidden user id input. */
function wireAssign(host: HTMLElement, d: ClaimRecord): void {
  const hidden = input("assignedToUserId") as HTMLInputElement | null;
  if (!hidden) return;
  const select = document.createElement("select");
  select.className = "form-control";
  select.setAttribute("aria-label", "Assigned to");
  const extra =
    d.assignedToUserId && !d.assignees.some((a) => a.userId === d.assignedToUserId)
      ? [{ userId: d.assignedToUserId, name: d.assignedToName }]
      : [];
  select.innerHTML = [`<option value="">${esc(d.unassignedLabel)}</option>`]
    .concat(
      d.assignees.concat(extra).map((a) => `<option value="${esc(a.userId)}"${a.userId === hidden.value ? " selected" : ""}>${esc(a.name)}</option>`),
    )
    .join("");
  select.addEventListener("change", () => {
    hidden.value = select.value;
    touch(hidden);
  });
  place(host, "assignedToUserId", select);
}

/**
 * Next action date: a calendar input in place of the form's MM/DD/YYYY text box. Returns a setter,
 * so picking a status can fill the date.
 */
function wireDate(host: HTMLElement): (iso: string) => void {
  const text = input("nextActionDate") as HTMLInputElement | null;
  if (!text) return () => undefined;
  const date = document.createElement("input");
  date.type = "date";
  date.className = "form-control";
  date.setAttribute("aria-label", "Next action date");
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.value.trim());
  if (m) date.value = `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  const write = () => {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.value);
    text.value = iso ? `${iso[2]}/${iso[3]}/${iso[1]}` : "";
    touch(text);
  };
  date.addEventListener("change", write);
  place(host, "nextActionDate", date);
  return (iso: string) => {
    date.value = iso;
    write();
  };
}

/**
 * Determination reason lists only the chosen determination's reasons, then Other (one item outside
 * the groups); a new determination clears it. Other shows the Other reason box.
 */
function wireReasons(host: HTMLElement, d: ClaimRecord): void {
  const det = input("determination") as HTMLSelectElement | null;
  const reason = input("determinationReason") as HTMLSelectElement | null;
  if (!det || !reason) return;
  const groups = Array.from(reason.querySelectorAll("optgroup")).map((g) => g.cloneNode(true) as HTMLOptGroupElement);
  const isOtherOption = (o: HTMLOptionElement) => !!d.otherReason && (o.textContent || "").trim() === d.otherReason;
  // Options outside any group: every option on an org whose list has no groups (some sites;
  // filtered by the rules), and Other everywhere.
  const loose = Array.from(reason.options)
    .filter((o) => o.value && (!groups.length || (o.parentElement === reason && isOtherOption(o))))
    .map((o) => o.cloneNode(true) as HTMLOptionElement);
  const blank = reason.querySelector("option[value='']");
  const otherRow = host.querySelector<HTMLElement>("[data-other-reason]");
  const otherInput = input("determinationReasonOther") as HTMLInputElement | HTMLTextAreaElement | null;
  const showOther = () => {
    const on = selectedText(reason) === d.otherReason;
    if (otherRow) otherRow.hidden = !on;
    if (!on && otherInput && otherInput.value) {
      otherInput.value = "";
      touch(otherInput);
    }
  };
  const show = () => {
    const chosen = selectedText(det);
    const current = reason.value;
    Array.from(reason.querySelectorAll("optgroup")).forEach((g) => g.remove());
    Array.from(reason.options).filter((o) => o.value).forEach((o) => o.remove());
    let options: HTMLOptionElement[] = [];
    const group = groups.find((g) => g.label === chosen);
    const allowed = reasonsFor(chosen);
    if (group) options = Array.from((group.cloneNode(true) as HTMLOptGroupElement).querySelectorAll("option"));
    if (allowed.length) {
      const extra = group ? loose.filter(isOtherOption) : loose.filter((o) => allowed.indexOf((o.textContent || "").trim()) !== -1);
      options = options.concat(extra.map((o) => o.cloneNode(true) as HTMLOptionElement));
    }
    options.forEach((o) => {
      o.selected = o.value === current;
      reason.appendChild(o);
    });
    if (!Array.from(reason.options).some((o) => o.value === current) && blank) (blank as HTMLOptionElement).selected = true;
    reason.disabled = !options.length;
    showOther();
  };
  show();
  det.addEventListener("change", () => {
    reason.value = "";
    show();
    touch(reason);
  });
  reason.addEventListener("change", showOther);
}

/** Reopened is never picked from the dropdown: a closed claim has its Reopen button. */
function dropReopened(status: HTMLSelectElement, d: ClaimRecord): void {
  Array.from(status.options).forEach((o) => {
    if ((o.textContent || "").trim() === d.reopenedStatus && !o.selected) o.remove();
  });
}

/**
 * Status: the pill follows the choice, the sections that belong to it appear, and the next action
 * date is filled in at once from the status's timeline (the person can change it before saving).
 */
function wireStatus(host: HTMLElement, d: ClaimRecord, setDate: (iso: string) => void): void {
  const status = input("claimStatus") as HTMLSelectElement | null;
  if (!status) return;
  dropReopened(status, d);
  const apply = () => {
    const name = selectedText(status);
    const closed = closedStatusChosen(status);
    const pill = host.querySelector<HTMLElement>("[data-status-pill]");
    if (pill && name) pill.innerHTML = statusBadgeHtml("claim", name);
    const notesCard = host.querySelector<HTMLElement>(`[data-card="closing"]`);
    if (notesCard) notesCard.hidden = !(closed || d.closingNotes);
    markMissing(host, false);
  };
  status.addEventListener("change", () => {
    apply();
    const name = selectedText(status);
    let days: number | null = null;
    if (!closedStatusChosen(status)) {
      if (name === DOCUMENTATION_PENDING) {
        const waits = pendingDocs(d)
          .map((x) => d.documentationDays[x.docType])
          .filter((n) => n != null);
        days = waits.length ? Math.min(...waits) : d.documentationDays.Property;
      } else if (d.statusDays[name] != null) days = d.statusDays[name];
    }
    setDate(days == null ? "" : isoInDays(days));
  });
  apply();
}

/** Determination, its reason and the typed reason are one choice: a change to one sends all three. */
const DECISION = ["determination", "determinationReason", "determinationReasonOther"];
const CLAIM_LABELS: Record<string, string> = {
  claimStatus: "Status",
  assignedToUserId: "Assigned to",
  nextActionDate: "Next action date",
  determination: "Determination",
  determinationReason: "Determination reason",
  determinationReasonOther: "Other reason",
  closingNotes: "Closing notes",
};

/** The inputs the user (or a status choice) changed: what nobody touched here is not written over. */
function changedValues(): Record<string, string> {
  const now = inputValues();
  const keys = Object.keys(now).filter((k) => now[k] !== (start[k] ?? ""));
  if (keys.some((k) => DECISION.indexOf(k) >= 0)) DECISION.forEach((k) => k in now && keys.indexOf(k) < 0 && keys.push(k));
  const out: Record<string, string> = {};
  keys.forEach((k) => (out[k] = now[k]));
  return out;
}

/** Put a stored value in its input, as choosing it would. A status does not refill the next action date here. */
function setInput(host: HTMLElement, d: ClaimRecord, key: string, value: string): void {
  const el = input(key);
  if (!el) return;
  const date = host.querySelector<HTMLInputElement>('[data-slot="nextActionDate"] input[type="date"]');
  if (key === "nextActionDate") {
    if (date) {
      date.value = value;
      date.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return;
  }
  if (key === "assignedToUserId") {
    const select = host.querySelector<HTMLSelectElement>('[data-slot="assignedToUserId"] select');
    if (select) {
      if (!Array.from(select.options).some((o) => o.value === value)) select.add(new Option(personName(d, value), value));
      select.value = value;
    }
    el.value = value;
    touch(el);
    return;
  }
  const day = date ? date.value : "";
  if (el instanceof HTMLSelectElement && !Array.from(el.options).some((o) => o.value === value)) el.add(new Option(value, value));
  el.value = value;
  touch(el);
  if (key === "claimStatus" && date && date.value !== day) {
    date.value = day;
    date.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

function personName(d: ClaimRecord, id: string): string {
  return (d.assignees.find((a) => a.userId === id) || { name: "" }).name || (id ? "Someone else" : d.unassignedLabel);
}

/** Both values of each field that changed since the claim was drawn, one choice per field; then Save again. */
function showClashes(host: HTMLElement, d: ClaimRecord, now: Record<string, unknown>, mine: Record<string, string>): void {
  host.querySelector(".clashes")?.remove();
  const message = host.querySelector<HTMLElement>(".clRec-message");
  if (!message) return;
  const keys = Object.keys(CLAIM_LABELS).filter((k) => k in now);
  const box = document.createElement("div");
  box.className = "clashes";
  const show = (k: string, v: string) =>
    k === "assignedToUserId" ? esc(personName(d, v)) : v ? esc(k === "nextActionDate" ? day(v) : v) : '<span class="inactive">[no data]</span>';
  box.innerHTML = keys
    .map(
      (k) => `<div class="clash" role="group" aria-label="${esc(CLAIM_LABELS[k])}" data-clash="${k}">
        <div class="clash__label">${esc(CLAIM_LABELS[k])}</div>
        <div class="clash__side"><span class="clash__who">Saved now</span><div class="clash__value">${show(k, String(now[k] ?? ""))}</div><button type="button" class="btn btn--secondary" data-use="${k}">Use saved value</button></div>
        <div class="clash__side"><span class="clash__who">Yours</span><div class="clash__value">${show(k, mine[k] ?? "")}</div><button type="button" class="btn btn--secondary" data-keep="${k}">Keep mine</button></div>
      </div>`,
    )
    .join("");
  box.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-use], [data-keep]");
    if (!b) return;
    const key = b.dataset.use || b.dataset.keep || "";
    const value = String(now[key] ?? "");
    loaded[key] = value;
    if (b.dataset.use) {
      start[key] = value;
      setInput(host, d, key, value);
    }
    box.querySelector(`[data-clash="${key}"]`)?.remove();
    if (!box.querySelector("[data-clash]")) {
      box.remove();
      message.hidden = true;
    }
  });
  message.after(box);
  showMessage(host, `Not saved. ${keys.map((k) => CLAIM_LABELS[k]).join(", ")} changed while you were editing. Choose which to keep below, then save.`);
}

/**
 * Save: the classic page submits the form (Save and Refresh), so Claims Pre-Save checks and
 * finishes it and the claim opens again. Here the inputs go to the Maestro's claimSave, which
 * writes the same fields and commits (the same pre-save runs); then the claim is read again.
 * `only` limits what is sent (Reopen sends only the status).
 */
async function submit(only?: Record<string, string>): Promise<void> {
  const host = document.getElementById("clRec");
  const d = readData();
  if (!host || !d || !options) return;
  const values = only || changedValues();
  const seen: Record<string, string> = {};
  Object.keys(values).forEach((k) => (seen[k] = loaded[k] ?? ""));
  host.querySelectorAll<HTMLButtonElement>("[data-save], [data-reopen]").forEach((b) => (b.disabled = true));
  busy("Saving…");
  try {
    await options.maestroPost("claimSave", { recordId: d.propertyId, claimId: d.claimId, values, seen });
    dirty = false;
    Swal.close();
    options.reload();
  } catch (e) {
    Swal.close();
    host.querySelectorAll<HTMLButtonElement>("[data-save], [data-reopen]").forEach((b) => (b.disabled = false));
    const now = (e as { data?: { now?: Record<string, unknown> } }).data?.now;
    if (now && !only) return showClashes(host, d, now, values);
    showMessage(host, (e as Error).message.replace(/\s*\{action=[A-Z_]+\}\s*$/, ""));
  }
}

/**
 * SweetAlert2 as the classic code calls it (the classic page loads v11; the SPA bundles 8.18.4,
 * as the other ported pages): the v11-only options it also passes (icon, didOpen) are dropped, the
 * v8 ones (type, onOpen) kept.
 */
const Swal = {
  fire: (p: Record<string, unknown>): Promise<any> => {
    const { icon: _icon, didOpen: _didOpen, ...v8 } = p;
    void _icon;
    void _didOpen;
    return SweetAlert.fire(v8 as never);
  },
  showValidationMessage: (m: string) => SweetAlert.showValidationMessage(m),
  showLoading: () => SweetAlert.showLoading(),
  close: () => SweetAlert.close(),
  isLoading: () => SweetAlert.isLoading(),
};

async function ensureSwal(): Promise<void> {
  /* bundled */
}

/** The classic page loads Dropzone; here the dialogs use a plain file picker. */
async function ensureDropzone(): Promise<void> {
  /* no Dropzone */
}

/** True when the dialog was confirmed (SweetAlert2 v8 and v11 alike). */
function confirmed(r: any): boolean {
  return !!r && !r.dismiss && r.value !== undefined && r.value !== false;
}

/** Runs after the dialog renders, on v8 (onOpen) and v11 (didOpen). */
function opened(fn: () => void): { onOpen: () => void; didOpen: () => void } {
  let ran = false;
  const once = () => {
    if (ran) return;
    ran = true;
    fn();
  };
  return { onOpen: once, didOpen: once };
}

async function post(d: ClaimRecord, action: string, payload: Record<string, unknown>): Promise<any> {
  const r = await fetch("/b/claims", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ action, propertyId: d.propertyId, claimId: d.claimId, ...payload }),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body || body.ok === false) throw new Error((body && body.error) || "That did not save. Try again.");
  return body;
}

/**
 * Mark a row complete right after its files uploaded. The endpoint finds the files in Global
 * Documents, which can miss an upload committed a moment ago, so that one refusal is retried.
 */
async function completeAfterUpload(d: ClaimRecord, documentationId: string, sent: number): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await post(d, "completeDocumentation", { documentationId, files: sent });
    } catch (e) {
      if (!sent || attempt >= 3 || !/Add the documents/.test((e as Error).message)) throw e;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
}

// ── Documents ───────────────────────────────────────────────────────────────

/** The drop area in a document popup. Files wait there until OK; nothing uploads on drop. */
function dropHtml(): string {
  return `<div id="clRecDrop" class="dropzone clRec-drop"><div class="dz-message">Drop documents here or click to add them</div></div>
    <p class="clRec-swal__hint">Nothing uploads until you click OK.</p>`;
}

/** Wire the file picker once the popup is open (the classic fallback when Dropzone is missing); returns how to read the files picked. */
function wireDrop(onAdd: () => void): () => File[] {
  const zone = document.getElementById("clRecDrop");
  if (zone) {
    zone.classList.remove("dropzone");
    zone.innerHTML = `<input id="clRecFiles" type="file" multiple class="clRec-swal__input" aria-label="Documents">`;
    zone.querySelector("input")?.addEventListener("change", onAdd);
  }
  return () => {
    const el = document.getElementById("clRecFiles") as HTMLInputElement | null;
    return el && el.files ? Array.from(el.files) : [];
  };
}

/** Upload files against a documentation row or the claim. Returns how many uploaded. */
async function upload(d: ClaimRecord, entryId: string, files: File[]): Promise<number> {
  // The classic query (curPropertyId, documentType, fileType, entryId) to the Maestro's claimUpload,
  // which checks the caller and the target, then runs the classic upload code.
  const url =
    `/b/faciliqMaestro?action=claimUpload&claimId=${encodeURIComponent(d.claimId)}` +
    `&curPropertyId=${encodeURIComponent(d.propertyId)}&documentType=document` +
    `&fileType=${encodeURIComponent(CLAIM_FILE_TYPE)}&entryId=${encodeURIComponent(entryId)}`;
  let ok = 0;
  for (const file of files) {
    try {
      const body = new FormData();
      body.append("file", file, file.name);
      const res = await fetch(url, { method: "POST", credentials: "same-origin", body });
      if (res.ok) ok++;
    } catch (e) {
      /* counted as failed below */
    }
  }
  return ok;
}

function busy(text: string): void {
  Swal.fire({ title: text, allowOutsideClick: false, showConfirmButton: false, ...opened(() => Swal.showLoading()) });
}

async function finish(host: HTMLElement, failed: number): Promise<void> {
  await refreshDocuments(host);
  if (failed) {
    const what = failed === 1 ? "One document" : `${failed} documents`;
    await Swal.fire({ type: "warning", icon: "warning", title: "Some documents did not upload", text: `${what} did not upload. Try adding ${failed === 1 ? "it" : "them"} again.` });
  } else Swal.close();
}

const PROPERTY_DOC_TYPE = "Property";

/**
 * Property documentation can be emailed to people on the property: a filterable checklist, shown
 * only while Property is picked. Each person gets a link to the Claim Document Upload page.
 */
function sendToHtml(d: ClaimRecord): string {
  if (!d.documentationTypes.includes(PROPERTY_DOC_TYPE)) return "";
  const people = d.propertyPeople
    .map(
      (p) =>
        `<label class="clRec-sendTo__person" data-name="${esc(p.name.toLowerCase())}"><input type="checkbox" name="clRecSendTo" value="${esc(p.userId)}"> <span>${esc(p.name)}</span></label>`,
    )
    .join("");
  return `<div class="clRec-sendTo" id="clRecSendTo" hidden>
      <span class="clRec-swal__label">Send the request to (optional)</span>
      ${
        d.propertyPeople.length
          ? `<input type="search" class="clRec-swal__input clRec-sendTo__filter" id="clRecSendToFilter" placeholder="Search people on this property">
            <div class="clRec-sendTo__list">${people}</div>
            <p class="clRec-swal__hint">Each person gets an email with a link to upload the documents. You are told when they do.</p>`
          : `<p class="clRec-swal__hint">Nobody else has access to this property.</p>`
      }
    </div>`;
}

function wireSendTo(): void {
  const box = document.getElementById("clRecSendTo");
  if (!box) return;
  const sync = () => {
    const type = (document.querySelector("input[name=clRecDocType]:checked") as HTMLInputElement | null)?.value || "";
    box.hidden = type !== PROPERTY_DOC_TYPE;
  };
  document.querySelectorAll("input[name=clRecDocType]").forEach((r) => r.addEventListener("change", sync));
  sync();
  const filter = document.getElementById("clRecSendToFilter") as HTMLInputElement | null;
  filter?.addEventListener("input", () => {
    const q = filter.value.trim().toLowerCase();
    box.querySelectorAll<HTMLElement>(".clRec-sendTo__person").forEach((el) => {
      el.hidden = !!q && !(el.dataset.name || "").includes(q);
    });
  });
}

/** + Add documentation: who it is from, what is needed, and the files if they are already in hand. */
async function addDocumentation(host: HTMLElement, d: ClaimRecord): Promise<void> {
  await Promise.all([ensureSwal(), ensureDropzone()]);
  let readFiles: () => File[] = () => [];
  const types = d.documentationTypes
    .map(
      (t, i) =>
        `<label class="clRec-radio"><input type="radio" name="clRecDocType" value="${esc(t)}"${i === 0 ? " checked" : ""}> <span>${esc(t)}</span> <span class="clRec-radio__days">${d.documentationDays[t] || ""} days</span></label>`,
    )
    .join("");
  const r = await Swal.fire({
    title: "Add Documentation",
    width: 640,
    html: `<div class="clRec-swal">
        <span class="clRec-swal__label">Documentation from</span>
        <div class="clRec-radios">${types}</div>
        <label class="clRec-swal__label" for="clRecDocNote">What is needed</label>
        <textarea id="clRecDocNote" class="clRec-swal__input clRec-swal__area" rows="3" placeholder="Receipts, photos, police report…"></textarea>
        ${sendToHtml(d)}
        <span class="clRec-swal__label">Documents (optional)</span>
        ${dropHtml()}
        <label class="clRec-check"><input type="checkbox" id="clRecDocDone"> Mark complete now (the documents are all here)</label>
      </div>`,
    showCancelButton: true,
    confirmButtonText: "OK",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
    focusConfirm: false,
    // Mark complete stays off until the person ticks it; adding files does not tick it.
    ...opened(() => {
      readFiles = wireDrop(() => undefined);
      wireSendTo();
    }),
    preConfirm: () => {
      const type = (document.querySelector("input[name=clRecDocType]:checked") as HTMLInputElement | null)?.value || "";
      if (!type) {
        Swal.showValidationMessage("Choose who the documentation is from.");
        return false;
      }
      const files = readFiles();
      const complete = (document.getElementById("clRecDocDone") as HTMLInputElement).checked;
      if (complete && !files.length) {
        Swal.showValidationMessage("Add the documents to mark this complete.");
        return false;
      }
      const recipients =
        type === PROPERTY_DOC_TYPE
          ? Array.from(document.querySelectorAll<HTMLInputElement>("input[name=clRecSendTo]:checked")).map((x) => x.value)
          : [];
      return {
        docType: type,
        note: (document.getElementById("clRecDocNote") as HTMLTextAreaElement).value.trim(),
        complete,
        files,
        recipients,
      };
    },
  });
  if (!confirmed(r)) return;
  const v = r.value as { docType: string; note: string; complete: boolean; files: File[]; recipients: string[] };
  busy(v.files.length ? "Uploading documents…" : v.recipients.length ? "Sending the request…" : "Saving…");
  try {
    const row = (await post(d, "addDocumentation", { docType: v.docType, note: v.note, recipients: v.recipients })).documentation;
    const sent = await upload(d, row.id, v.files);
    if (v.complete) await completeAfterUpload(d, row.id, sent);
    else if (sent) await post(d, "filesAdded", { documentationId: row.id, files: sent });
    await finish(host, v.files.length - sent);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not saved", text: (e as Error).message });
  }
}

/** + Add documents: files for a pending documentation row (and, if ticked, mark it complete), or for the claim. */
async function addFiles(host: HTMLElement, d: ClaimRecord, doc: Documentation | null): Promise<void> {
  await Promise.all([ensureSwal(), ensureDropzone()]);
  let readFiles: () => File[] = () => [];
  const r = await Swal.fire({
    title: doc ? `${doc.docType} documentation` : "Add documents",
    width: 640,
    html: `<div class="clRec-swal">
        ${doc && doc.note ? `<p class="clRec-swal__hint clRec-pre">${esc(doc.note)}</p>` : ""}
        ${dropHtml()}
        ${doc ? `<label class="clRec-check"><input type="checkbox" id="clRecDocDone"> Mark complete (the documents are all here)</label>` : ""}
      </div>`,
    showCancelButton: true,
    confirmButtonText: "OK",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
    ...opened(() => (readFiles = wireDrop(() => undefined))),
    preConfirm: () => {
      const files = readFiles();
      const complete = !!(document.getElementById("clRecDocDone") as HTMLInputElement | null)?.checked;
      if (!files.length && !(complete && doc && doc.files.length)) {
        Swal.showValidationMessage(complete ? "Add the documents to mark this complete." : "Add at least one document.");
        return false;
      }
      return { files, complete };
    },
  });
  if (!confirmed(r)) return;
  const v = r.value as { files: File[]; complete: boolean };
  busy(v.files.length ? "Uploading documents…" : "Saving…");
  try {
    const sent = await upload(d, doc ? doc.id : d.claimId, v.files);
    if (doc && v.complete) await completeAfterUpload(d, doc.id, sent);
    else if (sent) await post(d, "filesAdded", { documentationId: doc ? doc.id : "", files: sent });
    await finish(host, v.files.length - sent);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not saved", text: (e as Error).message });
  }
}

/** Edit what is needed on a pending row. Saved on its own, like a note, so the claim stays open. */
async function editNeed(host: HTMLElement, d: ClaimRecord, doc: Documentation): Promise<void> {
  await ensureSwal();
  const r = await Swal.fire({
    title: `${doc.docType} documentation`,
    html: `<div class="clRec-swal">
        <label class="clRec-swal__label" for="clRecDocNoteEdit">What is needed</label>
        <textarea id="clRecDocNoteEdit" class="clRec-swal__input clRec-swal__area" rows="4">${esc(doc.note)}</textarea>
      </div>`,
    showCancelButton: true,
    confirmButtonText: "Save",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
    focusConfirm: false,
    showLoaderOnConfirm: true,
    ...opened(() => document.getElementById("clRecDocNoteEdit")?.focus()),
    preConfirm: async () => {
      const note = (document.getElementById("clRecDocNoteEdit") as HTMLTextAreaElement).value.trim();
      try {
        await post(d, "editDocumentation", { documentationId: doc.id, note });
        return true;
      } catch (e) {
        Swal.showValidationMessage((e as Error).message);
        return false;
      }
    },
    allowOutsideClick: () => !Swal.isLoading(),
  });
  if (!confirmed(r)) return;
  busy("Saving…");
  await finish(host, 0);
}

async function completeDoc(host: HTMLElement, d: ClaimRecord, doc: Documentation): Promise<void> {
  await ensureSwal();
  const r = await Swal.fire({
    title: "Mark complete?",
    text: `${doc.docType} documentation moves to Claim documents.`,
    showCancelButton: true,
    confirmButtonText: "Mark complete",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
  });
  if (!confirmed(r)) return;
  busy("Saving…");
  try {
    await post(d, "completeDocumentation", { documentationId: doc.id });
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not saved", text: (e as Error).message });
  }
}

/** Take back a pending row with nothing in it. The claim history keeps a row saying so. */
async function deleteDoc(host: HTMLElement, d: ClaimRecord, doc: Documentation): Promise<void> {
  await ensureSwal();
  const r = await Swal.fire({
    title: "Delete this documentation?",
    text: `${doc.docType} documentation${doc.note ? `: ${doc.note}` : ""}. The claim history records that it was deleted.`,
    showCancelButton: true,
    confirmButtonText: "Delete",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
  });
  if (!confirmed(r)) return;
  busy("Deleting…");
  try {
    await post(d, "deleteDocumentation", { documentationId: doc.id });
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not deleted", text: (e as Error).message });
  }
}

/** An Action Items row's Delete: classic asks (DEL_MSSG), then deletes the row. */
async function deleteActionItem(host: HTMLElement, d: ClaimRecord, entryId: string): Promise<void> {
  if (!options) return;
  await ensureSwal();
  const r = await Swal.fire({
    title: "Delete this action item?",
    text: "It goes to the platform's trash, as a delete on the classic page does.",
    showCancelButton: true,
    confirmButtonText: "Delete",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
  });
  if (!confirmed(r)) return;
  busy("Deleting…");
  try {
    await options.maestroPost("actionItemDelete", { recordId: d.propertyId, entryId });
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not deleted", text: (e as Error).message });
  }
}

/** + Payment (money paid out) or + Recovery (money coming in): one row, saved at once. */
async function addPayment(host: HTMLElement, d: ClaimRecord, type: string): Promise<void> {
  await ensureSwal();
  const recovery = type === RECOVERY_TYPE;
  const methods = d.paymentMethods.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join("");
  const r = await Swal.fire({
    title: recovery ? "Add Recovery" : "Add Payment",
    width: 560,
    html: `<div class="clRec-swal">
        <p class="clRec-swal__hint">${recovery ? "Money coming in on the claim, such as from an insurance carrier or the responsible party." : "Money paid out on the claim."}</p>
        <label class="clRec-swal__label" for="clRecPayDate">Date</label>
        <input id="clRecPayDate" type="date" class="clRec-swal__input" value="${isoInDays(0)}">
        <label class="clRec-swal__label" for="clRecPayParty">${recovery ? "Received from" : "Paid to"}</label>
        <input id="clRecPayParty" type="text" class="clRec-swal__input" maxlength="200" placeholder="${recovery ? "Insurance carrier, tenant…" : "Vendor, tenant, claimant…"}">
        <label class="clRec-swal__label" for="clRecPayAmount">Amount</label>
        <input id="clRecPayAmount" type="text" inputmode="decimal" class="clRec-swal__input" placeholder="0.00">
        <label class="clRec-swal__label" for="clRecPayMethod">Method (optional)</label>
        <select id="clRecPayMethod" class="clRec-swal__input"><option value=""></option>${methods}</select>
        <label class="clRec-swal__label" for="clRecPayNote">Note (optional)</label>
        <textarea id="clRecPayNote" class="clRec-swal__input clRec-swal__area" rows="2" placeholder="Check number, reference…"></textarea>
      </div>`,
    showCancelButton: true,
    confirmButtonText: "Add",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
    focusConfirm: false,
    ...opened(() => (document.getElementById("clRecPayParty") as HTMLInputElement | null)?.focus()),
    preConfirm: () => {
      const val = (id: string) => ((document.getElementById(id) as HTMLInputElement | null)?.value || "").trim();
      const checked = validatePayment({
        type,
        date: val("clRecPayDate"),
        party: val("clRecPayParty"),
        method: val("clRecPayMethod"),
        amount: val("clRecPayAmount"),
        note: val("clRecPayNote"),
      });
      if (!checked.ok) {
        Swal.showValidationMessage(checked.error);
        return false;
      }
      return checked.value;
    },
  });
  if (!confirmed(r)) return;
  busy("Saving…");
  try {
    await post(d, "addPayment", r.value);
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not saved", text: (e as Error).message });
  }
}

/** Void a row: it stays on the claim, struck out, and drops out of the totals. */
async function voidPayment(host: HTMLElement, d: ClaimRecord, p: Payment): Promise<void> {
  await ensureSwal();
  const r = await Swal.fire({
    title: `Void this ${p.type.toLowerCase()}?`,
    text: `${money(p.amount)} ${p.type === RECOVERY_TYPE ? "from" : "to"} ${p.party}. It stays on the claim, struck out, and no longer counts toward the totals. This cannot be undone.`,
    showCancelButton: true,
    confirmButtonText: "Void",
    confirmButtonColor: "#DC2626",
    cancelButtonColor: CANCEL_COLOR,
  });
  if (!confirmed(r)) return;
  busy("Voiding…");
  try {
    await post(d, "voidPayment", { paymentId: p.id });
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not voided", text: (e as Error).message });
  }
}

// ── Action items ────────────────────────────────────────────────────────────

interface ActionGroup {
  value: string;
  label: string;
}

/** The org's Action Item Groups, as the shared report put them on its button. */
function actionItemGroups(button: HTMLElement): ActionGroup[] {
  try {
    const list = JSON.parse(button.getAttribute("data-groups") || "[]");
    return Array.isArray(list)
      ? list.filter((g) => g && g.value).map((g) => ({ value: String(g.value), label: String(g.label || g.value) }))
      : [];
  } catch (e) {
    return [];
  }
}

/** A filterable checklist in a dialog (the same look as "Send the request to"). */
function checklist(name: string, items: { value: string; label: string }[], search: string): string {
  const rows = items
    .map(
      (it) =>
        `<label class="clRec-sendTo__person" data-name="${esc(it.label.toLowerCase())}"><input type="checkbox" name="${name}" value="${esc(it.value)}"> <span>${esc(it.label)}</span></label>`,
    )
    .join("");
  const filter = search ? `<input type="search" class="clRec-swal__input clRec-sendTo__filter" data-filter="${name}" placeholder="${esc(search)}">` : "";
  return `<div class="clRec-sendTo">${filter}<div class="clRec-sendTo__list">${rows}</div></div>`;
}

function checkedValues(name: string): string[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>(`input[name=${name}]:checked`)).map((el) => el.value);
}

/** Who the signed-in user may assign here (unit head rules). On a failed read, everyone on the property; the save checks again. */
async function assignableHere(d: ClaimRecord): Promise<{ value: string; label: string }[]> {
  try {
    return (await assignablePeople(d.propertyId, d.claimId)).map((p) => ({ value: p.userId, label: p.fullName }));
  } catch (e) {
    console.error("assignable people not read", e);
    return d.propertyPeople.map((p) => ({ value: p.userId, label: p.name }));
  }
}

/**
 * + Action Item: a dialog on this page, saved through /b/claims. The item is linked to this claim
 * and listed under Action Items; the claim's own fields are not saved or reloaded.
 */
async function addActionItem(host: HTMLElement, d: ClaimRecord, groups: ActionGroup[]): Promise<void> {
  await ensureSwal();
  const people = await assignableHere(d);
  const r = await Swal.fire({
    title: "Add Action Item",
    width: 600,
    html: `<div class="clRec-swal">
        <label class="clRec-swal__label" for="clRecAiTitle">Action item</label>
        <input id="clRecAiTitle" type="text" class="clRec-swal__input" maxlength="200" placeholder="What needs to be done">
        <label class="clRec-swal__label" for="clRecAiDesc">Description (optional)</label>
        <textarea id="clRecAiDesc" class="clRec-swal__input clRec-swal__area" rows="3"></textarea>
        <span class="clRec-swal__label">Assign to (optional)</span>
        ${people.length ? checklist("clRecAiPeople", people, "Search people on this property") : `<p class="clRec-swal__hint">There is nobody you can assign on this property.</p>`}
        ${
          groups.length
            ? `<span class="clRec-swal__label">Action item groups (optional)</span>${checklist("clRecAiGroups", groups, "")}
              <p class="clRec-swal__hint">Everyone in a group picked here whom you can assign on this property is assigned too.</p>`
            : ""
        }
        <p class="clRec-swal__hint">Whoever is assigned is notified.</p>
      </div>`,
    showCancelButton: true,
    confirmButtonText: "Add",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
    focusConfirm: false,
    ...opened(() => {
      (document.getElementById("clRecAiTitle") as HTMLInputElement | null)?.focus();
      document.querySelectorAll<HTMLInputElement>("[data-filter]").forEach((filter) => {
        const box = filter.closest<HTMLElement>(".clRec-sendTo");
        filter.addEventListener("input", () => {
          const q = filter.value.trim().toLowerCase();
          box?.querySelectorAll<HTMLElement>(".clRec-sendTo__person").forEach((el) => {
            el.hidden = !!q && !(el.dataset.name || "").includes(q);
          });
        });
      });
    }),
    preConfirm: () => {
      const val = (id: string) => ((document.getElementById(id) as HTMLInputElement | null)?.value || "").trim();
      const title = val("clRecAiTitle");
      if (!title) {
        Swal.showValidationMessage("Enter what needs to be done.");
        return false;
      }
      return { title, description: val("clRecAiDesc"), assignees: checkedValues("clRecAiPeople"), groups: checkedValues("clRecAiGroups") };
    },
  });
  if (!confirmed(r)) return;
  busy("Saving…");
  try {
    await post(d, "addActionItem", r.value);
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not saved", text: (e as Error).message });
  }
}

/**
 * Redraw the document sections, payments, history and the shared lists from a fresh read of the
 * claim (Maestro claimRecord), without touching the inputs: they may hold unsaved edits.
 */
async function refreshDocuments(host: HTMLElement): Promise<void> {
  const before = readData();
  let fresh: ClaimPayload | null = null;
  try {
    fresh = options ? await options.load() : null;
  } catch (e) {
    fresh = null;
  }
  if (!fresh || !fresh.data || !fresh.data.access || !before || !options) {
    if (options) options.reload();
    return;
  }
  payload = fresh;
  const d: ClaimRecord = {
    ...before,
    documentation: fresh.data.documentation,
    claimFiles: fresh.data.claimFiles,
    payments: fresh.data.payments,
    history: fresh.data.history,
    notes: fresh.data.notes,
  };
  current = d;
  const swap = (id: string, html: string) => {
    const el = host.querySelector<HTMLElement>(`[data-card="${id}"]`);
    if (!el) return;
    const wasOpen = (el as HTMLDetailsElement).open;
    el.outerHTML = html;
    const next = host.querySelector<HTMLDetailsElement>(`[data-card="${id}"]`);
    if (next) next.open = wasOpen;
  };
  swap("documentation", documentation(d));
  swap("documents", claimDocuments(d));
  swap("payments", payments(d));
  swap("history", history(d));
  fillShared(host, d, false);
  // The redrawn section gets its Required tag back; a row added may satisfy it.
  markMissing(host, false);
}

function showMessage(host: HTMLElement, text: string): void {
  const message = host.querySelector<HTMLElement>(".clRec-message");
  if (!message) return;
  message.hidden = false;
  message.textContent = text;
  delete message.dataset.kind;
  message.scrollIntoView({ block: "center", behavior: "smooth" });
}

/** What the claim still needs, read from the page as it is now (unsaved choices included). */
function valuesNow(): {
  claimStatus: string;
  determination: string;
  determinationReason: string;
  determinationReasonOther: string;
} | null {
  const status = input("claimStatus") as HTMLSelectElement | null;
  const det = input("determination") as HTMLSelectElement | null;
  const reason = input("determinationReason") as HTMLSelectElement | null;
  const other = input("determinationReasonOther");
  if (!status) return null;
  return {
    claimStatus: selectedText(status),
    determination: det ? selectedText(det) : "",
    determinationReason: reason && reason.value ? selectedText(reason) : "",
    // No box (an org without the field yet): nothing to require.
    determinationReasonOther: other ? other.value.trim() : "-",
  };
}

function missingNow(): MissingField[] {
  const d = readData();
  const values = valuesNow();
  if (!d || !values) return [];
  return missingFields(values, d.documentation.length, livePayments(d).length);
}

/**
 * The star on every field the claim requires right now, and a red Required tag on each one still
 * empty, so what is needed shows before Save is pressed.
 */
function showRequired(host: HTMLElement, missing: MissingField[]): void {
  const values = valuesNow();
  const required = values ? requiredFields(values) : [];
  const empty = missing.map((m) => m.key);
  host.querySelectorAll<HTMLElement>("[data-req]").forEach((el) => {
    el.hidden = required.indexOf(el.dataset.req as MissingField["key"]) === -1;
  });
  host.querySelectorAll<HTMLElement>("[data-reqtag]").forEach((el) => {
    el.hidden = empty.indexOf(el.dataset.reqtag as MissingField["key"]) === -1;
  });
}

/**
 * Outline what is missing. With `report`, also say what and scroll to it (Save); without, only
 * clear the outlines that are now filled in (a field changed).
 */
function markMissing(host: HTMLElement, report: boolean): boolean {
  const missing = missingNow();
  showRequired(host, missing);
  const keys = missing.map((m) => m.key);
  const targets: Record<string, HTMLElement | null> = {
    claimStatus: host.querySelector<HTMLElement>(`[data-slot="claimStatus"]`)?.closest<HTMLElement>(".clRec-field") || null,
    determination: host.querySelector<HTMLElement>(`[data-slot="determination"]`)?.closest<HTMLElement>(".clRec-field") || null,
    determinationReason: host.querySelector<HTMLElement>(`[data-slot="determinationReason"]`)?.closest<HTMLElement>(".clRec-field") || null,
    determinationReasonOther:
      host.querySelector<HTMLElement>(`[data-slot="determinationReasonOther"]`)?.closest<HTMLElement>(".clRec-field") || null,
    documentation: host.querySelector<HTMLElement>(`[data-card="documentation"]`),
    payments: host.querySelector<HTMLElement>(`[data-card="payments"]`),
  };
  Object.keys(targets).forEach((key) => {
    const el = targets[key];
    if (!el) return;
    if (keys.indexOf(key as MissingField["key"]) === -1) el.classList.remove("clRec-missing");
    else if (report) el.classList.add("clRec-missing");
  });
  if (!report) {
    if (!host.querySelector(".clRec-missing")) {
      const message = host.querySelector<HTMLElement>(".clRec-message");
      if (message && message.dataset.kind === "required") message.hidden = true;
    }
    return missing.length === 0;
  }
  if (missing.length) {
    showMessage(host, "Not saved. " + missing.map((m) => m.message).join(" "));
    const message = host.querySelector<HTMLElement>(".clRec-message");
    if (message) message.dataset.kind = "required";
    const first = targets[missing[0].key];
    if (first) {
      if (first.tagName === "DETAILS") (first as HTMLDetailsElement).open = true;
      first.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  return missing.length === 0;
}

function wireSave(host: HTMLElement): void {
  // Save checks what the status requires first; nothing is sent while something is missing.
  host.querySelector("[data-save]")?.addEventListener("click", () => {
    if (markMissing(host, true)) void submit();
  });
  ["claimStatus", "determination", "determinationReason"].forEach((fid) => input(fid)?.addEventListener("change", () => markMissing(host, false)));
  input("determinationReasonOther")?.addEventListener("input", () => markMissing(host, false));
  ["claimStatus", "assignedToUserId", "nextActionDate", "determination", "determinationReason", "determinationReasonOther", "closingNotes"].forEach((fid) => {
    const el = input(fid);
    el?.addEventListener("input", () => (dirty = true));
    el?.addEventListener("change", () => (dirty = true));
  });
  markMissing(host, false);
  host.querySelector("[data-cancel]")?.addEventListener("click", () => window.history.back());
}

/** Reopen: the one change a closed claim takes. Saves status Reopened (only the status is sent). */
function wireReopen(host: HTMLElement, d: ClaimRecord): void {
  host.querySelector("[data-reopen]")?.addEventListener("click", async () => {
    if (!d.reopenedStatus) {
      showMessage(host, "This claim cannot be reopened here. Reload the page and try again.");
      return;
    }
    await ensureSwal();
    const r = await Swal.fire({
      title: "Reopen this claim?",
      text: `Its status becomes ${d.reopenedStatus} and it can be changed again.`,
      showCancelButton: true,
      confirmButtonText: "Reopen claim",
      confirmButtonColor: "#0664BA",
      cancelButtonColor: CANCEL_COLOR,
    });
    if (!confirmed(r)) return;
    void submit({ claimStatus: d.reopenedStatus });
  });
}

function wireClose(host: HTMLElement, d: ClaimRecord, canWrite: boolean): void {
  const button = host.querySelector<HTMLButtonElement>("[data-close-incident]");
  if (!button) return;
  button.addEventListener("click", () => {
    // The claim is not written here, but an unsaved edit would be lost by the reload below.
    if (canWrite && dirty) {
      showMessage(host, "Save the claim first, then complete the incident report.");
      return;
    }
    if (!window.confirm("Sign and complete the incident report? Its approvals that nobody signed are removed.")) return;
    button.disabled = true;
    post(d, "closeIncident", {})
      .then(() => options?.reload())
      .catch((error) => {
        button.disabled = false;
        showMessage(host, (error as Error).message);
      });
  });
}

/** + Note: the classic Global Notes popup (date + note), saved by the Maestro's claimNote. */
async function addNote(host: HTMLElement, d: ClaimRecord): Promise<void> {
  if (!options) return;
  const r = await Swal.fire({
    title: "Add Note",
    width: 600,
    html: `<div class="clRec-swal">
        <label class="clRec-swal__label" for="clRecNoteDate">Date</label>
        <input id="clRecNoteDate" type="date" class="clRec-swal__input" value="${isoInDays(0)}">
        <label class="clRec-swal__label" for="clRecNoteText">Note</label>
        <textarea id="clRecNoteText" class="clRec-swal__input clRec-swal__area" rows="4"></textarea>
      </div>`,
    showCancelButton: true,
    confirmButtonText: "Add",
    confirmButtonColor: "#0664BA",
    cancelButtonColor: CANCEL_COLOR,
    focusConfirm: false,
    ...opened(() => document.getElementById("clRecNoteText")?.focus()),
    preConfirm: () => {
      const date = ((document.getElementById("clRecNoteDate") as HTMLInputElement | null)?.value || "").trim();
      const note = ((document.getElementById("clRecNoteText") as HTMLTextAreaElement | null)?.value || "").trim();
      if (!note) {
        Swal.showValidationMessage("Enter the note.");
        return false;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        Swal.showValidationMessage("Pick the date.");
        return false;
      }
      return { date, note };
    },
  });
  if (!confirmed(r)) return;
  busy("Saving…");
  try {
    await options.maestroPost("claimNote", { recordId: d.propertyId, claimId: d.claimId, note: r.value.note, date: r.value.date });
    await finish(host, 0);
  } catch (e) {
    await Swal.fire({ type: "error", icon: "error", title: "Not saved", text: (e as Error).message });
  }
}

/** Buttons inside the section headers and document rows. They act; they never fold a section. */
function wireButtons(host: HTMLElement): void {
  host.addEventListener("click", (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-add-documentation], [data-add-files], [data-doc-files], [data-doc-complete], [data-doc-edit], [data-doc-delete], [data-doc-view], [data-add-payment], [data-void-payment], [data-add-action-item], [data-add-note], [data-delete-action-item]",
    );
    if (!target || !host.contains(target)) return;
    e.preventDefault();
    if (target.hasAttribute("data-doc-view")) {
      window.open(target.getAttribute("href") || "", "_blank", "noopener");
      return;
    }
    const d = readData();
    if (!d) return;
    const doc = (id: string | undefined) => d.documentation.find((x) => x.id === id) || null;
    if (target.dataset.deleteActionItem) void deleteActionItem(host, d, target.dataset.deleteActionItem);
    else if (target.hasAttribute("data-add-note")) void addNote(host, d);
    else if (target.hasAttribute("data-add-action-item")) void addActionItem(host, d, actionItemGroups(target));
    else if (target.dataset.addPayment) void addPayment(host, d, target.dataset.addPayment);
    else if (target.dataset.voidPayment) {
      const row = d.payments.find((p) => p.id === target.dataset.voidPayment);
      if (row) void voidPayment(host, d, row);
    } else if (target.hasAttribute("data-add-documentation")) void addDocumentation(host, d);
    else if (target.hasAttribute("data-add-files")) void addFiles(host, d, null);
    else if (target.dataset.docFiles) {
      const row = doc(target.dataset.docFiles);
      if (row) void addFiles(host, d, row);
    } else if (target.dataset.docEdit) {
      const row = doc(target.dataset.docEdit);
      if (row) void editNeed(host, d, row);
    } else if (target.dataset.docDelete) {
      const row = doc(target.dataset.docDelete);
      if (row) void deleteDoc(host, d, row);
    } else if (target.dataset.docComplete) {
      const row = doc(target.dataset.docComplete);
      if (row) void completeDoc(host, d, row);
    }
  });
}

/**
 * The shared Notes and Action Items lists (the classic page moves the rendered reports in; here the
 * Maestro sends their HTML). Their scripts, stylesheet links, inline handlers and own add buttons
 * go; with Full Access our own + Note / + Action Item go in the section title. A note's Edit opens
 * the classic page in a new tab; an action item's Edit opens the SPA editor.
 */
function fillShared(host: HTMLElement, d: ClaimRecord, _first: boolean): void {
  if (!payload || !options) return;
  const opts = options;
  const lists: { card: string; html: string; form: string }[] = [
    { card: "notes", html: payload.notes, form: "" },
    { card: "actionItems", html: payload.actionItems, form: "actionItemsForm" },
  ];
  lists.forEach((s) => {
    const body = host.querySelector<HTMLElement>(`[data-card="${s.card}"] [data-shared-body]`);
    if (!body) return;
    if (!s.html) {
      body.innerHTML = `<p class="clRec-empty">This section is not set up on this site yet.</p>`;
      return;
    }
    const frag = cleanFragment(s.html);
    frag.querySelectorAll("script, link, style, iframe, object, embed").forEach((el) => el.remove());
    frag.querySelectorAll<HTMLElement>("*").forEach((el) => {
      Array.from(el.attributes).forEach((a) => {
        if (/^on/i.test(a.name)) el.removeAttribute(a.name);
      });
    });
    const groups = frag.querySelector<HTMLElement>(".addActionItemButton")?.getAttribute("data-groups") || "[]";
    frag.querySelectorAll(".addNotesButton, .addActionItemButton").forEach((el) => el.remove());
    // Classic draws the pencil and trash icons (its page swaps them in as inline SVG).
    const icon = (name: string, alt: string) => `<img src="${esc(opts.classicOrigin)}/images/icons/relate-icons/${name}.svg" class="svg" alt="${alt}" width="24" height="24">`;
    frag.querySelectorAll<HTMLElement>('span[title="Edit"]').forEach((el) => (el.innerHTML = icon("pencil", "Edit")));
    frag.querySelectorAll<HTMLElement>('span[title="Delete"]').forEach((el) => (el.innerHTML = icon("trash", "Delete")));
    // An action item's Delete (classic delAndPersist on the row id) deletes through the Maestro.
    // (classic delObj / delAndPersist; cleanFragment keeps the javascript: link as data-js-href).
    frag.querySelectorAll<HTMLAnchorElement>("td.Delete a").forEach((a) => {
      const js = a.getAttribute("data-js-href") || a.getAttribute("href") || "";
      const id = /^\s*javascript:del(?:Obj|AndPersist)\(.*'(\d+___\w+)'\)\s*$/i.exec(js)?.[1];
      a.removeAttribute("href");
      a.removeAttribute("data-js-href");
      if (id && s.form === "actionItemsForm") {
        a.setAttribute("href", "#");
        a.setAttribute("data-delete-action-item", id);
      }
    });
    // A column whose header ends in "hide" (the action items' "id hide") carries ids, not content.
    frag.querySelectorAll<HTMLTableElement>("table").forEach((table) => {
      const heads = Array.from(table.querySelectorAll("tr:first-child > th, thead th"));
      heads.forEach((th, i) => {
        if (!/\bhide$/i.test((th.textContent || "").trim())) return;
        table.querySelectorAll("tr").forEach((tr) => {
          const cell = tr.children[i] as HTMLElement | undefined;
          if (cell) cell.style.display = "none";
        });
      });
    });
    frag.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      if (a.hasAttribute("data-delete-action-item")) return;
      if (/^\s*javascript:/i.test(href)) {
        a.removeAttribute("href");
        return;
      }
      const ids = s.form ? idsOf(href) : null;
      if (ids && ids.propertyId === d.propertyId) {
        a.setAttribute("href", opts.base + opts.entryPath(s.form, ids.entryId));
        a.removeAttribute("target");
        return;
      }
      try {
        a.setAttribute("href", new URL(href, opts.classicOrigin).toString());
      } catch (e) {
        a.removeAttribute("href");
        return;
      }
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener");
    });
    frag.querySelectorAll<HTMLImageElement>("img[src]").forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (src.startsWith("/images/")) img.setAttribute("src", opts.classicOrigin + src);
    });
    body.innerHTML = "";
    body.appendChild(frag);
    const slot = host.querySelector<HTMLElement>(`[data-card="${s.card}"] [data-shared-btn]`);
    if (slot && d.canEdit) {
      const ours = document.createElement("button");
      ours.type = "button";
      ours.className = "clRec-btn clRec-btn--primary clRec-summaryBtn";
      if (s.card === "notes") {
        ours.setAttribute("data-add-note", "");
        ours.textContent = "+ Note";
      } else {
        ours.setAttribute("data-add-action-item", "");
        ours.setAttribute("data-groups", groups);
        ours.textContent = "+ Action Item";
      }
      slot.replaceWith(ours);
    }
  });
}

/**
 * Draw the claim in `host` from a Maestro claimRecord payload and wire it. Returns a function that
 * unwires it (the route unmounts or reloads).
 */
export function mountClaimRecord(host: HTMLElement, data: ClaimPayload, opts: ClaimPageOptions): () => void {
  options = opts;
  payload = data;
  dirty = false;
  host.id = "clRec";
  if (!data || !data.data || !data.data.access) {
    current = null;
    hideForm(host, data && data.data && data.data.error ? "This claim could not be loaded." : "You do not have access to claims.");
    return () => undefined;
  }
  const d = withSpaLinks(data.data, opts);
  current = d;
  host.innerHTML = page(d, d.canEdit) + (d.canEdit ? buildInputs(d, data.choices) : "");
  const canWrite = editable(host, d);
  fillShared(host, d, true);
  // SPA links (related claims, the incident report, action items) go through the router.
  const onNav = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
    if (!a || !host.contains(a) || a.target) return;
    const href = a.getAttribute("href") || "";
    if (!href.startsWith(opts.base + "/")) return;
    if (dirty && !window.confirm("Leave this claim? Your unsaved changes are lost.")) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    opts.navigate(href.slice(opts.base.length));
  };
  host.addEventListener("click", onNav);
  host.classList.add("clRec--on");
  if (canWrite && d.closed) {
    // Closed: values stay as text. Reopen sends the status alone.
    wireReopen(host, d);
  } else if (canWrite) {
    ["claimStatus", "determination", "determinationReason", "determinationReasonOther", "closingNotes"].forEach((fid) => {
      const el = input(fid);
      if (el) place(host, fid, el);
    });
    wireAssign(host, d);
    const setDate = wireDate(host);
    wireReasons(host, d);
    wireStatus(host, d, setDate);
    wireSave(host);
  }
  wireClose(host, d, canWrite);
  wireButtons(host);
  // Wiring sets up the inputs; nothing typed yet.
  dirty = false;
  start = input("claimStatus") ? inputValues() : {};
  loaded = {
    claimStatus: d.status,
    assignedToUserId: d.assignedToUserId,
    nextActionDate: d.nextActionDate,
    determination: d.determination,
    determinationReason: d.determinationReason,
    determinationReasonOther: d.determinationReasonOther,
    closingNotes: d.closingNotes,
  };
  return () => {
    host.removeEventListener("click", onNav);
    if (current === d) {
      current = null;
      payload = null;
      options = null;
      dirty = false;
    }
  };
}

/** Unsaved edits on the claim (for a route-leave prompt). */
export function claimHasUnsavedChanges(): boolean {
  return dirty;
}
