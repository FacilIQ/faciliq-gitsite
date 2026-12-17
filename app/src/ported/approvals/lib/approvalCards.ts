// Pending approval pages, vendored from faciliq-relate-apps
// apps/merge-reports/vanilla/shared/approvalCards.ts. One layout for every "Approvals - …" page: a
// large title, a one-line intro, the Mine / View all toggle (top-level admins), then one card per
// waiting signature. Each card has a left border in its type's Pending Actions color. Approve /
// Reject open a dialog with a note (optional to approve, required to reject) and a Sign tick; the
// decision posts where the card says (the payload's `decide` target: /b/homepage decide,
// /b/changeOrders, ...). On success the card says so and leaves.
//
// GitSite port changes (decision, note, draft and reassign POSTs are unchanged):
// - mountApprovalPage takes the payload and a host element instead of reading the DOM block, and
//   returns a dispose function.
// - The CSS lives in ../styles.css, scoped under #ap-root[data-app="approvals"]; dialogs are
//   appended to `host` (inside #ap-root) instead of document.body so the scope reaches them.
// - The type pills are drawn by the SPA route (ApprovalsRoute.tsx); loadNav is exported for it.
// - Card clicks and openOnly buttons go through `openHref` (SPA route or classic page in a new
//   tab); secondary links (packet, photos) point at the classic site.
// - location.reload() after a bulk / Submit all becomes `reload` (the route fetches again).

import { runFollowUp } from "./pendingDecisions";
import { cardLink, classicUrl, type ResolvedLink } from "./spaLinks";
import { APPROVAL_TYPES } from "./types";

export type ApprovalKind =
  | "capex"
  | "nextYear"
  | "revenue"
  | "solar"
  | "pca"
  | "insurance"
  | "rm"
  | "changeOrder"
  | "ir"
  | "invoice"
  | "siteAudit"
  | "completion"
  | "contractor";

/** Pending Actions widget colors (user-homepage-v2 KIND_COLORS). Keep in step. */
export const KIND_COLORS: Record<ApprovalKind, string> = {
  capex: "#3b82f6",
  nextYear: "#3b82f6",
  revenue: "#3b82f6",
  solar: "#3b82f6",
  insurance: "#3b82f6",
  pca: "#3b82f6",
  rm: "#eab308",
  invoice: "#a855f7",
  ir: "#ef4444",
  completion: "#22c55e",
  siteAudit: "#22c55e",
  changeOrder: "#f97316",
  contractor: "#a855f7",
};

export type NotesRule = "none" | "optional" | "required";

/** Where a card's decision is posted. `params` gets approve / notes / signed added. */
export interface DecideTarget {
  url: string;
  json: boolean;
  params: Record<string, string>;
}

export interface CardField {
  label: string;
  value: string;
}

export interface ApprovalCard {
  /** Unique on the page (the signature row id is fine). */
  id: string;
  title: string;
  /** Opens when the card is clicked (the project, report or vendor record). */
  href?: string;
  /** Short pills / text under the title (property, step, type). */
  meta: string[];
  /** Label / value pairs shown in the card body (per-type ticket columns). */
  fields: CardField[];
  /** Someone else's row: shown under View all only (a top-level admin may act on it). */
  asAdmin: boolean;
  /** Someone else's row the caller may see but not decide (Completion verification View all). */
  viewOnly?: boolean;
  /** Who must sign, for View all and for admins. */
  pendingWith?: string;
  decide?: DecideTarget;
  notes?: { approve: NotesRule; decline: NotesRule };
  /** No Reject (site evaluations are marked complete only). */
  approveOnly?: boolean;
  approveLabel?: string;
  /** hidePendingApprovalSigs: the buttons open the record instead of signing here. */
  openOnly?: boolean;
  /** Current note on the row, prefilled in the dialog. */
  note?: string;
  /** Invoices: the note can be saved without a decision. */
  saveNote?: DecideTarget;
  /** Admins: change who must sign. */
  reassign?: DecideTarget;
  /** Completion verification: image / file URLs for View photos. */
  photos?: Array<{ url: string; name: string }>;
  /** A secondary link next to the buttons (Review packet). */
  link?: { label: string; href: string };
  /** Extra words the page search matches (the property's unit names). */
  search?: string;
  /** Batch pages: the project's cost, for the approved-budget total. */
  amount?: number;
  /** Batch pages: the unsigned mark saved on the row, "" for none. */
  draft?: "approve" | "reject" | "";
  /** Batch pages: where marks and notes are saved before Submit all. */
  saveDraft?: DecideTarget;
}

export interface ApprovalPageData {
  kind: ApprovalKind;
  title: string;
  intro: string;
  cards: ApprovalCard[];
  signerName: string;
  /** Global super or top-level admin: sees View all and every pill. */
  isAdmin: boolean;
  /** Everyone gets View all (others' rows arrive viewOnly). */
  viewAllForEveryone?: boolean;
  emptyText?: string;
  /** One sentence under the dialog title: what approving / rejecting does. */
  decisionHint?: { approve: string; decline: string };
  /** A header action (Next year: Sign all). */
  bulk?: { label: string; decide: DecideTarget; approve: boolean };
  /** Mark every card, then Submit all (Budgeted CapEx). */
  batch?: boolean;
}

export interface MountOptions {
  /** sessionStorage bs_notif_cache.pendingApprovals key this page clears. */
  cacheKey?: string;
  /** Called after a card leaves. */
  onDecided?: (id: string, left: number) => void;
  /** Dialogs are appended here (inside #ap-root, so the scoped CSS applies). Defaults to the root. */
  host?: HTMLElement;
  /** Opens a resolved link (SPA route through the router, classic page in a new tab). */
  openHref?: (link: ResolvedLink, newTab: boolean) => void;
  /** Fetch the page again (classic: location.reload()). */
  reload?: () => void;
}

/** What one mount shares with its dialogs and timers. */
interface MountCtx {
  host: HTMLElement;
  disposed: boolean;
  open: (link: ResolvedLink, newTab: boolean) => void;
  reload: () => void;
  observers: MutationObserver[];
}

// CSS: ../styles.css (scoped under #ap-root[data-app="approvals"]).

const NOTE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

const EYE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';

export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function post(target: DecideTarget, extra: Record<string, string>): Promise<any> {
  const params: Record<string, string> = { ...target.params, ...extra };
  const init: RequestInit = target.json
    ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(params) }
    : {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams(params).toString(),
      };
  const res = await fetch(target.url, init);
  const data = await res.json().catch(() => ({}) as any);
  if (!res.ok || data.ok === false || (typeof data.error === "string" && data.error)) {
    throw new Error(data.error || data.message || `failed (${res.status})`);
  }
  return data;
}

function overlay(ctx: MountCtx, html: string, wide = false): { root: HTMLElement; close: () => void } {
  const root = document.createElement("div");
  root.className = "apOverlay";
  root.innerHTML = `<div class="apDialog${wide ? " apWideDialog" : ""}" role="dialog" aria-modal="true">${html}</div>`;
  ctx.host.appendChild(root);
  const close = () => root.remove();
  root.addEventListener("click", (ev) => {
    if (ev.target === root) close();
  });
  root.querySelectorAll(".apCancel").forEach((b) => b.addEventListener("click", close));
  // Enter in a note must not submit the page's form.
  root.querySelectorAll("textarea").forEach((t) => t.addEventListener("keydown", (ev) => ev.stopPropagation()));
  return { root, close };
}

const WIDE_LABELS = ["Description", "Description of work", "Notes"];
const isWide = (label: string) => WIDE_LABELS.indexOf(label) !== -1;

/** Every short field label on the page, in first-seen order: the columns every card lines up on. */
function pageColumns(cards: ApprovalCard[]): string[] {
  const out: string[] = [];
  cards.forEach((c) =>
    c.fields.forEach((f) => {
      if (!isWide(f.label) && out.indexOf(f.label) === -1) out.push(f.label);
    }),
  );
  return out;
}

/**
 * The card's details on the page's shared columns (columns line up whatever the content), so an
 * empty value keeps its column. A missing asset says so in red; the description gets its own line
 * under the columns.
 */
function fieldsHtml(c: ApprovalCard, columns: string[]): string {
  if (!columns.length && !c.fields.some((f) => isWide(f.label))) return "";
  const cell = (label: string, value: string, wide = false) => {
    const empty = !value;
    const shown = empty ? (label === "Asset" ? "No asset" : "—") : value;
    const cls = empty ? (label === "Asset" ? " apMissing" : " apBlank") : "";
    return `<div class="apField${wide ? " apWide" : ""}"><div class="apFieldLabel">${esc(label)}</div><div class="apFieldValue${cls}">${esc(shown)}</div></div>`;
  };
  const value = (label: string) => (c.fields.find((f) => f.label === label) || { value: "" }).value;
  const cols = columns.map((label) => cell(label, value(label))).join("");
  const wide = c.fields
    .filter((f) => isWide(f.label) && f.value !== "")
    .map((f) => cell(f.label, f.value, true))
    .join("");
  return `<div class="apFields" style="grid-template-columns: repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))">${cols}${wide}</div>`;
}

function cardHtml(c: ApprovalCard, kind: ApprovalKind, showPendingWith: boolean, columns: string[]): string {
  const dot = '<span class="apDot">•</span>';
  const meta = [
    ...c.meta.map((m) => `<span class="apTag">${esc(m)}</span>`),
    ...(showPendingWith && c.pendingWith ? [`Pending with ${esc(c.pendingWith)}`] : []),
    ...(c.reassign && showPendingWith ? ['<button type="button" class="apTextBtn apReassign">Reassign</button>'] : []),
    ...(c.viewOnly ? ['<span class="apTag">View only</span>'] : c.asAdmin ? ['<span class="apAdminTag">Admin</span>'] : []),
  ].join(dot);
  // GitSite: secondary links open the classic page in a new tab.
  const link = c.link ? `<a class="apLink" href="${esc(classicUrl(c.link.href))}" target="_blank" rel="noopener">${EYE}${esc(c.link.label)}</a>` : "";
  const photos = c.photos ? `<button type="button" class="apLink apPhotosBtn">${EYE}View photos (${c.photos.length})</button>` : "";
  const noteBtn = c.saveNote ? `<button type="button" class="apLink apNoteBtn">${c.note ? "Edit note" : "Add note"}</button>` : "";
  const batch = !c.viewOnly && !!c.saveDraft;
  const buttons = batch
    ? `<span class="apSaving" aria-live="polite"></span>` +
      `<button type="button" class="apBtn apToggle apToggleApprove${c.draft === "approve" ? " is-on" : ""}" data-choice="approve" aria-pressed="${c.draft === "approve"}">Approve</button>` +
      `<button type="button" class="apBtn apToggle apToggleReject${c.draft === "reject" ? " is-on" : ""}" data-choice="reject" aria-pressed="${c.draft === "reject"}">Reject</button>` +
      `<button type="button" class="apIconBtn apBatchNote${c.note ? " has-note" : ""}" title="${c.note ? "Edit note" : "Add note"}" aria-label="Note">${NOTE_ICON}</button>`
    : !c.viewOnly && (c.decide || c.openOnly)
    ? `<button type="button" class="apBtn apApprove apDecide" data-approve="true">${esc(c.approveLabel || "Approve")}</button>` +
      (c.approveOnly ? "" : '<button type="button" class="apBtn apReject apDecide" data-approve="false">Reject</button>')
    : "";
  return `
  <div class="apCard${c.href ? " apClickable" : ""}" style="--kind:${KIND_COLORS[kind]}" data-id="${esc(c.id)}">
    <div class="apCardRow">
      <div class="apMain"><div class="apName">${esc(c.title)}</div>${meta ? `<div class="apMeta">${meta}</div>` : ""}</div>
      ${fieldsHtml(c, columns) || "<div></div>"}
      <div class="apSide">${link}${photos}${noteBtn}${buttons}</div>
    </div>
  </div>`;
}

function openPhotos(ctx: MountCtx, c: ApprovalCard): void {
  const items = (c.photos || [])
    .map((p) => {
      const isImage = /\.(png|jpe?g|gif|webp|bmp|heic)(\?|$)/i.test(p.name || p.url);
      const url = classicUrl(p.url);
      return `<a href="${esc(url)}" target="_blank" rel="noopener">${isImage ? `<img src="${esc(url)}" alt="${esc(p.name)}" loading="lazy">` : ""}<span>${esc(p.name || "File")}</span></a>`;
    })
    .join("");
  overlay(
    ctx,
    `<div class="apDialogHead">Photos: ${esc(c.title)}</div>
     <div class="apDialogBody">${items ? `<div class="apPhotos">${items}</div>` : '<div class="apEmpty">No photos were uploaded for this job.</div>'}</div>
     <div class="apDialogFoot"><button type="button" class="apBtn apBtnGhost apCancel">Close</button></div>`,
    true,
  );
}

function openNote(ctx: MountCtx, c: ApprovalCard, card: HTMLElement): void {
  const { root, close } = overlay(ctx, `
    <div class="apDialogHead">Note: ${esc(c.title)}</div>
    <div class="apDialogSub">Saved on the approval without approving or rejecting it.</div>
    <div class="apDialogBody">
      <textarea class="apNotes" rows="4">${esc(c.note || "")}</textarea>
      <div class="apError"></div>
    </div>
    <div class="apDialogFoot">
      <button type="button" class="apBtn apBtnGhost apCancel">Cancel</button>
      <button type="button" class="apBtn apBtnNavy apConfirm">Save note</button>
    </div>`);
  const notes = root.querySelector<HTMLTextAreaElement>(".apNotes")!;
  const confirm = root.querySelector<HTMLButtonElement>(".apConfirm")!;
  const error = root.querySelector<HTMLElement>(".apError")!;
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    try {
      await post(c.saveNote!, { notes: notes.value.trim() });
      c.note = notes.value.trim();
      const btn = card.querySelector<HTMLElement>(".apNoteBtn");
      if (btn) btn.textContent = c.note ? "Edit note" : "Add note";
      close();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      confirm.disabled = false;
    }
  });
  notes.focus();
}

/** Who may take the row: loaded when the dialog opens, so the page itself stays light. */
async function loadCandidates(c: ApprovalCard): Promise<Array<{ id: string; name: string }>> {
  const key = c.reassign!.params.key || "";
  const res = await fetch(`${c.reassign!.url}?action=reassignCandidates&key=${encodeURIComponent(key)}`, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  const data = await res.json().catch(() => ({}) as any);
  if (!res.ok || data.ok === false) throw new Error(data.error || `failed (${res.status})`);
  return data.candidates || [];
}

function openReassign(ctx: MountCtx, c: ApprovalCard, card: HTMLElement): void {
  const { root, close } = overlay(ctx, `
    <div class="apDialogHead">Reassign: ${esc(c.title)}</div>
    <div class="apDialogSub">Pending with ${esc(c.pendingWith || "nobody")}. The new approver is notified.</div>
    <div class="apDialogBody">
      <label class="apNotesLabel">New approver</label>
      <select class="apSelect" disabled><option value="">Loading…</option></select>
      <div class="apError"></div>
    </div>
    <div class="apDialogFoot">
      <button type="button" class="apBtn apBtnGhost apCancel">Cancel</button>
      <button type="button" class="apBtn apBtnNavy apConfirm" disabled>Reassign</button>
    </div>`);
  const select = root.querySelector<HTMLSelectElement>(".apSelect")!;
  const confirm = root.querySelector<HTMLButtonElement>(".apConfirm")!;
  const error = root.querySelector<HTMLElement>(".apError")!;
  loadCandidates(c)
    .then((people) => {
      select.innerHTML =
        `<option value="">${people.length ? "Choose a person…" : "Nobody else can approve this item"}</option>` +
        people.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
      select.disabled = !people.length;
    })
    .catch((e) => {
      select.innerHTML = '<option value="">Could not load approvers</option>';
      error.textContent = e instanceof Error ? e.message : String(e);
    });
  select.addEventListener("change", () => (confirm.disabled = !select.value));
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    try {
      const res = await post(c.reassign!, { profileId: select.value });
      c.pendingWith = res.pendingWith || select.options[select.selectedIndex].text;
      const meta = card.querySelector(".apMeta");
      if (meta) {
        meta.innerHTML = meta.innerHTML.replace(/Pending with [^<]*/, `Pending with ${esc(c.pendingWith)}`);
        meta.querySelector(".apReassign")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          openReassign(ctx, c, card);
        });
      }
      close();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      confirm.disabled = false;
    }
  });
}

function openDecision(ctx: MountCtx, c: ApprovalCard, approve: boolean, card: HTMLElement, data: ApprovalPageData, done: () => void): void {
  openDecisionDialog(ctx, c, approve, data.signerName, data.decisionHint, async (res) => {
    const followUp = res && res.followUp ? await runFollowUp(res.followUp) : "";
    if (ctx.disposed) return;
    card.innerHTML = `<div class="apDone${approve ? "" : " apRejected"}">${approve ? "Approved" : "Rejected"} and signed: ${esc(c.title)}.${followUp ? " " + esc(followUp) : ""}</div>`;
    card.classList.remove("apClickable");
    delete card.dataset.href;
    window.setTimeout(() => {
      if (ctx.disposed) return;
      card.classList.add("apLeaving");
      window.setTimeout(() => {
        if (ctx.disposed) return;
        card.remove();
        done();
      }, 380);
    }, 1500);
  });
}

/**
 * The Approve / Reject dialog: note, "Sign as …", then one post of exactly this decision.
 * Cancel posts nothing.
 */
function openDecisionDialog(
  ctx: MountCtx,
  c: Pick<ApprovalCard, "title" | "decide" | "notes" | "note" | "asAdmin" | "pendingWith" | "approveLabel">,
  approve: boolean,
  signerName: string,
  decisionHint: ApprovalPageData["decisionHint"],
  onDecided: (res: any) => void | Promise<void>,
): void {
  const verb = approve ? (c.approveLabel || "Approve").toLowerCase() : "reject";
  const rule: NotesRule = (c.notes || { approve: "optional", decline: "required" })[approve ? "approve" : "decline"];
  const { root, close } = overlay(ctx, `
    <div class="apDialogHead">${approve ? esc(c.approveLabel || "Approve") : "Reject"}: ${esc(c.title)}</div>
    ${decisionHint ? `<div class="apDialogSub">${esc(approve ? decisionHint.approve : decisionHint.decline)}</div>` : ""}
    ${c.asAdmin ? `<div class="apDialogSub">This is assigned to ${esc(c.pendingWith || "someone else")}. You are deciding as a top-level admin.</div>` : ""}
    <div class="apDialogBody">
      ${
        rule === "none"
          ? ""
          : `<label class="apNotesLabel" for="apNotesInput">Note <span>${rule === "required" ? "(required)" : "(optional)"}</span></label>
      <textarea id="apNotesInput" class="apNotes" rows="3">${esc(c.note || "")}</textarea>`
      }
      <label class="apSign"><input type="checkbox" class="apSignBox"> Sign${signerName ? ` as ${esc(signerName)}` : ""}</label>
      <div class="apError"></div>
    </div>
    <div class="apDialogFoot">
      <button type="button" class="apBtn apBtnGhost apCancel">Cancel</button>
      <button type="button" class="apBtn ${approve ? "apApprove" : "apReject"} apConfirm" disabled>Sign and ${esc(verb)}</button>
    </div>`);
  const notes = root.querySelector<HTMLTextAreaElement>(".apNotes");
  const sign = root.querySelector<HTMLInputElement>(".apSignBox")!;
  const confirm = root.querySelector<HTMLButtonElement>(".apConfirm")!;
  const error = root.querySelector<HTMLElement>(".apError")!;
  const sync = () => {
    confirm.disabled = !sign.checked || (rule === "required" && !(notes && notes.value.trim()));
  };
  notes?.addEventListener("input", sync);
  sign.addEventListener("change", sync);
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    try {
      const res = await post(c.decide!, { approve: approve ? "true" : "false", notes: notes ? notes.value.trim() : "", signed: "true" });
      close();
      await onDecided(res);
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      sync();
    }
  });
  (notes || sign).focus();
}

function openBulk(ctx: MountCtx, data: ApprovalPageData, refresh: () => void): void {
  const bulk = data.bulk!;
  const { root, close } = overlay(ctx, `
    <div class="apDialogHead">${esc(bulk.label)}</div>
    <div class="apDialogSub">Every project waiting for your signature on this page is ${bulk.approve ? "approved" : "rejected"} and signed.</div>
    <div class="apDialogBody">
      <label class="apSign"><input type="checkbox" class="apSignBox"> Sign${data.signerName ? ` as ${esc(data.signerName)}` : ""}</label>
      <div class="apError"></div>
    </div>
    <div class="apDialogFoot">
      <button type="button" class="apBtn apBtnGhost apCancel">Cancel</button>
      <button type="button" class="apBtn apApprove apConfirm" disabled>${esc(bulk.label)}</button>
    </div>`);
  const sign = root.querySelector<HTMLInputElement>(".apSignBox")!;
  const confirm = root.querySelector<HTMLButtonElement>(".apConfirm")!;
  const error = root.querySelector<HTMLElement>(".apError")!;
  sign.addEventListener("change", () => (confirm.disabled = !sign.checked));
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    const mine = data.cards.filter((c) => !c.asAdmin && c.decide);
    const failed: string[] = [];
    for (const c of mine) {
      try {
        await post(c.decide!, { approve: bulk.approve ? "true" : "false", notes: "", signed: "true" });
      } catch (e) {
        failed.push(`${c.title}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (failed.length) {
      // The rest are signed: Close reloads so the cards behind match.
      error.textContent = `${failed.length} of ${mine.length} did not sign. ${failed.slice(0, 3).join(" ")}`;
      root.querySelector(".apCancel")?.addEventListener("click", refresh);
      return;
    }
    close();
    refresh();
  });
}

export interface NavInfo {
  isAdmin: boolean;
  pages: Partial<Record<ApprovalKind, { url: string; visible: boolean }>>;
}

const NAV_CACHE = "fiq_approval_tabs";

/**
 * Which pills this user gets, from the Maestro (`approval` with no type: same rule as the classic
 * /b/homepage approvalNav, whose page list comes from the site menu and is empty on the GitSite
 * host). Cached for 10 minutes per session. `url` is unused in the SPA (tabs are SPA routes).
 */
export async function loadNav(): Promise<NavInfo | null> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(NAV_CACHE) || "null");
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return cached.data as NavInfo;
  } catch (e) {
    /* no cache */
  }
  try {
    const res = await fetch("/b/faciliqMaestro?action=approval", { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; data?: { isAdmin?: boolean; visible?: Record<string, boolean> } };
    // A non-tabs answer (login page parsed as JSON, error body) is no nav.
    if (!body || body.ok !== true || !body.data || !body.data.visible || typeof body.data.visible !== "object") return null;
    const pages: NavInfo["pages"] = {};
    for (const t of APPROVAL_TYPES) pages[t.kind] = { url: "", visible: !!body.data.visible[t.type] };
    const data: NavInfo = { isAdmin: !!body.data.isAdmin, pages };
    try {
      sessionStorage.setItem(NAV_CACHE, JSON.stringify({ ts: Date.now(), data }));
    } catch (e) {
      /* storage blocked */
    }
    return data;
  } catch (e) {
    return null;
  }
}

/** Cached per-type red dots (bs_notif_cache.pendingApprovals), when the classic nav has fetched them. */
export function pendingDots(): Record<string, boolean> {
  try {
    const cache = JSON.parse(sessionStorage.getItem("bs_notif_cache") || "{}");
    const p = cache.pendingApprovals;
    if (!p || typeof p !== "object") return {};
    const out: Record<string, boolean> = {};
    for (const k of Object.keys(p)) out[k] = !!(p[k] && p[k].hasRedDot);
    return out;
  } catch (e) {
    return {};
  }
}

export const CACHE_KEYS: Record<ApprovalKind, string> = {
  capex: "capexApproval",
  nextYear: "nextYearApproval",
  revenue: "revenueApproval",
  solar: "solarApproval",
  pca: "pcaApproval",
  insurance: "insuranceApproval",
  rm: "rmApproval",
  changeOrder: "changeOrderApproval",
  ir: "irApproval",
  invoice: "invoiceApproval",
  siteAudit: "saApproval",
  completion: "completionVerification",
  contractor: "contractorApproval",
};

export function clearBadge(cacheKey: string): void {
  try {
    const cache = JSON.parse(sessionStorage.getItem("bs_notif_cache") || "{}");
    if (cache.pendingApprovals) delete cache.pendingApprovals[cacheKey];
    // The header trusts the stored red dot (fiqB.pa.<type>) only when it is newer than the user's
    // own last decision on that type; until the builder's next run it checks live instead.
    cache.actedAt = cache.actedAt || {};
    cache.actedAt[cacheKey] = Date.now();
    sessionStorage.setItem("bs_notif_cache", JSON.stringify(cache));
  } catch (e) {
    /* sessionStorage blocked; the badge clears on its own TTL */
  }
}

/** Every card's button area gets the widest one's width, so the middle columns line up too. */
function alignSides(list: HTMLElement): void {
  const cards = list.querySelector<HTMLElement>(".apCards");
  if (!cards) return;
  cards.style.removeProperty("--apSideW");
  let widest = 0;
  cards.querySelectorAll<HTMLElement>(".apSide").forEach((side) => (widest = Math.max(widest, Math.ceil(side.scrollWidth))));
  if (widest) cards.style.setProperty("--apSideW", widest + "px");
}

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/**
 * Budgeted CapEx marks are kept in this browser until Submit all. Approval status cannot hold
 * them: rows arrive with it already set to Yes, so an untouched row looks approved. The note is
 * saved on the row itself.
 */
const MARKS_KEY = "fiq_budget_marks";

function readMarks(): Record<string, "approve" | "reject"> {
  try {
    return JSON.parse(localStorage.getItem(MARKS_KEY) || "{}") || {};
  } catch (e) {
    return {};
  }
}

function writeMark(id: string, mark: "approve" | "reject" | ""): void {
  try {
    const marks = readMarks();
    if (mark) marks[id] = mark;
    else delete marks[id];
    localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  } catch (e) {
    /* storage blocked: the mark lasts until the page is left */
  }
}

function flashSaved(card: HTMLElement): void {
  const status = card.querySelector<HTMLElement>(".apSaving");
  if (!status) return;
  status.textContent = "Saved";
  window.setTimeout(() => {
    if (status.textContent === "Saved") status.textContent = "";
  }, 1500);
}

/** Save a batch card's note on its row (unsigned), showing Saving… / Saved. */
async function saveBatch(c: ApprovalCard, card: HTMLElement, extra: Record<string, string>): Promise<void> {
  const status = card.querySelector<HTMLElement>(".apSaving");
  if (status) status.textContent = "Saving…";
  try {
    await post(c.saveDraft!, extra);
    if (status) status.textContent = "Saved";
    window.setTimeout(() => {
      if (status && status.textContent === "Saved") status.textContent = "";
    }, 1500);
  } catch (e) {
    if (status) status.textContent = "Not saved";
    throw e;
  }
}

function paintBatchCard(c: ApprovalCard, card: HTMLElement): void {
  card.querySelectorAll<HTMLButtonElement>(".apToggle").forEach((b) => {
    const on = b.dataset.choice === c.draft;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  const note = card.querySelector<HTMLElement>(".apBatchNote");
  if (note) {
    note.classList.toggle("has-note", !!c.note);
    note.title = c.note ? "Edit note" : "Add note";
  }
}

/**
 * The note dialog for a batch card. Saving stores the note on the row at once. Rejecting needs a
 * note: `rejecting` makes it required and its Save also marks the card rejected.
 */
function openBatchNote(ctx: MountCtx, c: ApprovalCard, card: HTMLElement, rejecting: boolean, onClose: (saved: boolean) => void): void {
  const required = rejecting || c.draft === "reject";
  const { root, close } = overlay(ctx, `
    <div class="apDialogHead">${rejecting ? "Reject" : "Note"}: ${esc(c.title)}</div>
    <div class="apDialogSub">${required ? "A note is required to reject. " : ""}It is saved on the approval right away and sent when you submit the budget.</div>
    <div class="apDialogBody">
      <textarea class="apNotes" rows="4">${esc(c.note || "")}</textarea>
      <div class="apError"></div>
    </div>
    <div class="apDialogFoot">
      <button type="button" class="apBtn apBtnGhost apCancel">Cancel</button>
      <button type="button" class="apBtn ${rejecting ? "apReject" : "apBtnNavy"} apConfirm">${rejecting ? "Save and reject" : "Save note"}</button>
    </div>`);
  const notes = root.querySelector<HTMLTextAreaElement>(".apNotes")!;
  const confirm = root.querySelector<HTMLButtonElement>(".apConfirm")!;
  const error = root.querySelector<HTMLElement>(".apError")!;
  let saved = false;
  const sync = () => (confirm.disabled = required && !notes.value.trim());
  notes.addEventListener("input", sync);
  sync();
  // Any way out without saving (Cancel, the backdrop) counts as not saved. GitSite: the overlay
  // lives in the mount host, so that is what is watched.
  const watched = root.parentNode || ctx.host;
  const observer = new MutationObserver(() => {
    if (!root.isConnected || root.parentNode !== watched) {
      observer.disconnect();
      if (!ctx.disposed) onClose(saved);
    }
  });
  observer.observe(watched, { childList: true });
  ctx.observers.push(observer);
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    const text = notes.value.trim();
    try {
      await saveBatch(c, card, { notes: text });
      c.note = text;
      if (rejecting) {
        c.draft = "reject";
        writeMark(c.id, "reject");
      }
      saved = true;
      paintBatchCard(c, card);
      close();
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      sync();
    }
  });
  notes.focus();
}

/** Approve / Reject marks and the note icon on one batch card. */
function wireBatchCard(ctx: MountCtx, c: ApprovalCard, card: HTMLElement, onChange: () => void): void {
  card.querySelectorAll<HTMLButtonElement>(".apToggle").forEach((b) =>
    b.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const choice = b.dataset.choice as "approve" | "reject";
      if (choice === "reject" && c.draft !== "reject") {
        // Rejecting asks for the note first; leaving without saving one leaves Reject unmarked.
        openBatchNote(ctx, c, card, true, () => onChange());
        return;
      }
      const next = c.draft === choice ? "" : choice;
      c.draft = next;
      writeMark(c.id, next);
      paintBatchCard(c, card);
      flashSaved(card);
      onChange();
    }),
  );
  card.querySelector(".apBatchNote")?.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    openBatchNote(ctx, c, card, false, () => onChange());
  });
}

/**
 * Submit all: how many are approved, rejected and unmarked (unmarked ones are not submitted, which
 * leaves the next approver an incomplete budget), the approved budget total, then a signed submit
 * that signs every marked card in turn.
 */
function openSubmitAll(ctx: MountCtx, data: ApprovalPageData, shown: ApprovalCard[], done: () => void): void {
  const approved = shown.filter((c) => c.draft === "approve");
  const rejected = shown.filter((c) => c.draft === "reject");
  const none = shown.filter((c) => !c.draft);
  const total = approved.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const marked = approved.length + rejected.length;
  const { root, close } = overlay(ctx, `
    <div class="apDialogHead">Submit the budget</div>
    <div class="apDialogBody">
      <div class="apBatchSummary">
        <div class="apBatchStat apStatApprove"><b>${approved.length}</b>Approved</div>
        <div class="apBatchStat apStatReject"><b>${rejected.length}</b>Rejected</div>
        <div class="apBatchStat apStatNone"><b>${none.length}</b>Not marked</div>
      </div>
      <p class="apBatchTotal">Approved budget: <b>${esc(money(total))}</b></p>
      ${
        none.length
          ? `<div class="apWarn">${none.length} project${none.length === 1 ? " is" : "s are"} not marked and will not be submitted. The next approver will receive an incomplete budget, which can cause problems for them and anyone after them.</div>`
          : ""
      }
      <label class="apSign"><input type="checkbox" class="apSignBox"> Sign${data.signerName ? ` as ${esc(data.signerName)}` : ""}</label>
      <div class="apError"></div>
    </div>
    <div class="apDialogFoot">
      <button type="button" class="apBtn apBtnGhost apCancel">Not yet</button>
      <button type="button" class="apBtn apBtnNavy apConfirm" disabled>Sign and submit ${marked}</button>
    </div>`);
  const sign = root.querySelector<HTMLInputElement>(".apSignBox")!;
  const confirm = root.querySelector<HTMLButtonElement>(".apConfirm")!;
  const error = root.querySelector<HTMLElement>(".apError")!;
  sign.addEventListener("change", () => (confirm.disabled = !sign.checked || !marked));
  let finished = false;
  confirm.addEventListener("click", async () => {
    // After a partial failure the button is Close; it must not submit the batch again.
    if (finished) {
      close();
      done();
      return;
    }
    error.textContent = "";
    confirm.disabled = true;
    const failed: string[] = [];
    let n = 0;
    for (const c of [...approved, ...rejected]) {
      n += 1;
      confirm.textContent = `Submitting ${n} of ${marked}…`;
      try {
        await post(c.decide!, { approve: c.draft === "approve" ? "true" : "false", notes: c.note || "", signed: "true" });
        writeMark(c.id, "");
      } catch (e) {
        failed.push(`${c.title}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (failed.length) {
      error.textContent = `${failed.length} of ${marked} did not submit. ${failed.slice(0, 3).join(" ")}`;
      confirm.textContent = "Close";
      confirm.disabled = false;
      finished = true;
      return;
    }
    close();
    done();
  });
}

/** Everything a person might search a card by: title, tags, who it is with, details, units. */
function searchText(c: ApprovalCard): string {
  return [c.title, ...c.meta, c.pendingWith || "", ...c.fields.map((f) => f.value), c.search || ""].join(" ").toLowerCase();
}

/** Every word typed must appear somewhere on the card. */
function matchesSearch(c: ApprovalCard, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = searchText(c);
  return words.every((w) => text.indexOf(w) !== -1);
}

/** Draw the whole page into `root` from the server's data. Returns a dispose function. */
export function mountApprovalPage(root: HTMLElement, data: ApprovalPageData, o: MountOptions = {}): () => void {
  const ctx: MountCtx = {
    host: o.host || root,
    disposed: false,
    open: (link, newTab) => {
      if (o.openHref) o.openHref(link, newTab);
      else if (newTab || !link.spa) window.open(link.href, "_blank", "noopener");
      else window.location.href = link.href;
    },
    reload: () => (o.reload ? o.reload() : window.location.reload()),
    observers: [],
  };
  // The kind on view wins.
  clearBadge(CACHE_KEYS[data.kind] || o.cacheKey || "");
  root.classList.add("approvalPage");
  root.innerHTML = `
    <h2 class="apTitle">${esc(data.title)}</h2>
    <p class="apIntro">${esc(data.intro)}</p>
    <div class="apBar"><div class="apScope" hidden></div><input type="search" class="apSearch" placeholder="Search by property, unit, or pending with" aria-label="Search approvals"><div class="apBulk"></div></div>
    <div class="apList"></div>`;
  const list = root.querySelector<HTMLElement>(".apList")!;
  const scope = root.querySelector<HTMLElement>(".apScope")!;
  const bulkEl = root.querySelector<HTMLElement>(".apBulk")!;

  let viewAll = false;
  let query = "";
  const search = root.querySelector<HTMLInputElement>(".apSearch")!;
  // Enter must not submit the page's form.
  search.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") ev.preventDefault();
    ev.stopPropagation();
  });
  search.addEventListener("input", () => {
    query = search.value.trim();
    renderCards();
  });
  const others = () => data.cards.filter((c) => c.asAdmin).length;

  const renderScope = () => {
    if (!data.isAdmin && !data.viewAllForEveryone) return;
    const mine = data.cards.length - others();
    scope.hidden = false;
    scope.innerHTML = `
      <button type="button" class="apScopeBtn${viewAll ? "" : " is-on"}" data-all="false">Mine (${mine})</button>
      <button type="button" class="apScopeBtn${viewAll ? " is-on" : ""}" data-all="true">View all (${data.cards.length})</button>`;
    scope.querySelectorAll<HTMLButtonElement>(".apScopeBtn").forEach((b) =>
      b.addEventListener("click", () => {
        viewAll = b.dataset.all === "true";
        renderScope();
        renderCards();
      }),
    );
  };

  const renderBulk = () => {
    const mine = data.cards.filter((c) => !c.asAdmin && c.decide).length;
    if (!data.bulk || !mine) {
      bulkEl.innerHTML = "";
      return;
    }
    bulkEl.innerHTML = `<button type="button" class="apBtn apApprove">${esc(data.bulk.label)} (${mine})</button>`;
    bulkEl.querySelector("button")!.addEventListener("click", () => openBulk(ctx, data, ctx.reload));
  };

  const renderCards = () => {
    const inScope = viewAll ? data.cards : data.cards.filter((c) => !c.asAdmin);
    const shown = inScope.filter((c) => matchesSearch(c, query));
    if (inScope.length && !shown.length) {
      list.innerHTML = `<div class="apEmpty">Nothing here matches “${esc(query)}”.</div>`;
      return;
    }
    if (!shown.length) {
      const empty = data.emptyText || "Nothing is waiting for your approval.";
      const hint = !viewAll && (data.isAdmin || data.viewAllForEveryone) && others() ? " Use View all to see every open approval." : "";
      list.innerHTML = `<div class="apEmpty">${esc(empty + hint)}</div>`;
      return;
    }
    const columns = pageColumns(shown);
    // Submit all covers the whole budget in view, whatever the search shows.
    const batchCards = data.batch ? inScope.filter((c) => c.saveDraft && !c.viewOnly) : [];
    const marks = readMarks();
    batchCards.forEach((c) => (c.draft = marks[c.id] || ""));
    list.innerHTML =
      `<div class="apCards">${shown.map((c) => cardHtml(c, data.kind, viewAll || data.isAdmin, columns)).join("")}</div>` +
      (batchCards.length ? '<div class="apBatchBar"><button type="button" class="apBtn apBtnNavy apSubmitAll"></button></div>' : "");
    alignSides(list);
    const submitAll = list.querySelector<HTMLButtonElement>(".apSubmitAll");
    const paintSubmit = () => {
      if (!submitAll) return;
      const marked = batchCards.filter((c) => c.draft).length;
      submitAll.textContent = `Submit all (${marked} of ${batchCards.length} marked)`;
    };
    paintSubmit();
    submitAll?.addEventListener("click", () => openSubmitAll(ctx, data, batchCards, ctx.reload));
    list.querySelectorAll<HTMLElement>(".apCard").forEach((card) => {
      const c = data.cards.find((x) => x.id === card.dataset.id);
      if (!c) return;
      const link = cardLink(data.kind, c.href);
      const decided = () => {
        data.cards = data.cards.filter((x) => x.id !== c.id);
        renderScope();
        renderBulk();
        if (!list.querySelector(".apCard")) renderCards();
        o.onDecided?.(c.id, data.cards.length);
      };
      card.querySelectorAll<HTMLButtonElement>(".apDecide").forEach((b) =>
        b.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (c.openOnly) {
            if (link) ctx.open(link, false);
            return;
          }
          openDecision(ctx, c, b.dataset.approve === "true", card, data, decided);
        }),
      );
      if (data.batch && c.saveDraft && !c.viewOnly) wireBatchCard(ctx, c, card, paintSubmit);
      card.querySelector(".apPhotosBtn")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openPhotos(ctx, c);
      });
      card.querySelector(".apNoteBtn")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openNote(ctx, c, card);
      });
      card.querySelector(".apReassign")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openReassign(ctx, c, card);
      });
      if (link) {
        card.addEventListener("click", (ev) => {
          if (!card.classList.contains("apClickable")) return;
          if ((ev.target as HTMLElement).closest("a, button, input, label, textarea, select")) return;
          ctx.open(link, ev.ctrlKey || ev.metaKey);
        });
      }
    });
  };

  renderScope();
  renderBulk();
  renderCards();

  return () => {
    ctx.disposed = true;
    ctx.observers.forEach((ob) => ob.disconnect());
    ctx.host.querySelectorAll(".apOverlay").forEach((el) => el.remove());
    root.innerHTML = "";
    root.classList.remove("approvalPage");
  };
}

/**
 * The same Approve / Reject dialog for one row of a record's Approval Signatures table (the classic
 * report's page script opens the Pending Approvals dialog too). `host` must sit inside
 * #ap-root[data-app="approvals"] so the dialog styles reach it.
 */
export function openRowDecision(
  host: HTMLElement,
  card: { title: string; decide: DecideTarget; asAdmin?: boolean; pendingWith?: string },
  approve: boolean,
  signerName: string,
  onDecided: (res: any) => void | Promise<void>,
): void {
  const ctx: MountCtx = { host, disposed: false, open: () => {}, reload: () => {}, observers: [] };
  openDecisionDialog(ctx, card as never, approve, signerName, undefined as never, onDecided);
}
