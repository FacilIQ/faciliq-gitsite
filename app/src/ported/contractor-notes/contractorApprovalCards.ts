import { withClassicSite } from '../../lib/classicSiteLinks'
// Contractor approval cards. One full-width card per waiting step:
// who the contractor is, which step, a Review packet button, and Approve / Reject. Either button
// opens a dialog with a note (required to reject, optional to approve) and a Sign tick; "Sign and
// approve" / "Sign and reject" POSTs to /b/contractorNotes (action=decide), which signs
// the row and writes the decision note in one commit, and refuses an unsigned decision. On success
// (the card says so and leaves). Used on Pending Approvals → Contractors and on the
// contractor's own Vendor/Contractor Info page.
//
// Ported from faciliq-relate-apps apps/merge-reports/vanilla/shared/contractorApprovalCards.ts,
// unchanged but for comments. Client-only module; it carries its own CSS so the
// contractor record does not need the Approvals page's stylesheet.

import {
  createRecipientPicker,
  ensureNotesStyles,
  NOTES_ENDPOINT,
  type PickerHandle,
} from "./contractorNotesClient";
import { decisionDialogReady } from "./contractorNotesModel";

export interface ContractorApprovalCard {
  sigId: string;
  /** The contractor record id: the decision note is written there. */
  contractorId: string;
  contractorName: string;
  packetUrl: string;
  kindLabel: string;
  step: number;
  steps: number;
  unitHeadName: string;
  /** A top-level admin acting for a unit head they are not on. */
  asAdmin: boolean;
}

export interface CardOptions {
  /** Shown (not blocking) in the Approve dialog, e.g. a missing signed code of conduct. */
  approveWarning?: string;
  /** Name shown on the Sign tick. */
  signerName: string;
  /** Hide the contractor name and packet button (the contractor's own page) and reload after a decision. */
  onRecord?: boolean;
  /** Shown when there is nothing to approve; omit to render nothing. */
  emptyText?: string;
  /** Called after a card leaves, with the decided row and how many cards are left. */
  onDecided?: (sigId: string, left: number) => void;
}

// Colors: FacilIQ palette. Approve/Reject are always Green 600 / Red 600 (700 on
// hover); Review packet is a quiet secondary button so it does not compete with them.
const CSS = `
.caCards { display: flex; flex-direction: column; gap: 14px; width: 100%; }
.caCard { box-sizing: border-box; width: 100%; border: 1px solid #C1C0BD; border-radius: 10px; background: #fff; padding: 16px 20px; box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04); transition: opacity 0.35s ease, transform 0.35s ease; }
.caCard.caLeaving { opacity: 0; transform: translateY(-6px); }
/* the row highlights on hover and a click anywhere on it opens the vendor's info page. */
.caCard.caClickable { cursor: pointer; transition: opacity 0.35s ease, transform 0.35s ease, background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease; }
.caCard.caClickable:hover { background: #E3F6FF; border-color: #59ADFA; box-shadow: 0 0 0 1px #59ADFA; }
.caCardRow { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
.caName { font-size: 16px; font-weight: 700; color: #1B2F4E; }
.caMeta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 4px; font-size: 13px; color: #4a5b6c; }
.caMeta .caDot { color: #a0acb8; }
.caKind { display: inline-block; padding: 1px 8px; border: 1px solid #C9E4FD; border-radius: 999px; background: #EFF6FE; color: #0664BA; font-size: 12px; font-weight: 600; }
.caAdminTag { display: inline-block; padding: 1px 8px; border: 1px solid #C9E4FD; border-radius: 999px; background: #EFF6FE; color: #0664BA; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.caSide { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.caPacket { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border: 1px solid #C9E4FD; border-radius: 6px; background: #EFF6FE; color: #0664BA; font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; }
.caPacket:hover, .caPacket:focus { background: #C9E4FD; color: #033D72; text-decoration: none; }
.caPacket svg { width: 16px; height: 16px; }
.caBtn { min-width: 104px; padding: 8px 18px; border: 0; border-radius: 6px; color: #fff; font: inherit; font-size: 14px; font-weight: 600; background-image: none; box-shadow: none; text-shadow: none; cursor: pointer; }
.caApprove { background: #16A34A; }
.caReject { background: #DC2626; }
.caApprove:hover:not(:disabled) { background: #15803D; }
.caReject:hover:not(:disabled) { background: #B91C1C; }
.caBtn:disabled { background: #C1C0BD; cursor: not-allowed; }
.caBtnGhost { min-width: 0; background: #fff; color: #1B2F4E; border: 1px solid #C1C0BD; }
.caDone { font-size: 14px; font-weight: 600; color: #22C55E; }
.caDone.caRejected { color: #EF4444; }
.caEmpty { box-sizing: border-box; width: 100%; padding: 14px 16px; border: 1px dashed #C1C0BD; border-radius: 10px; background: #fff; color: #4a5b6c; font-size: 13px; }
.caOverlay { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(15, 23, 42, 0.45); }
.caDialog { box-sizing: border-box; width: 100%; max-width: 480px; border-radius: 10px; background: #fff; box-shadow: 0 12px 40px rgba(15, 23, 42, 0.3); font-size: 14px; color: #1B2F4E; }
.caDialogHead { padding: 16px 20px 0; font-size: 17px; font-weight: 700; }
.caDialogSub { padding: 4px 20px 0; font-size: 13px; color: #4a5b6c; }
.caDialogBody { padding: 14px 20px 4px; }
.caNotesLabel { display: block; margin: 0 0 4px; font-size: 12px; font-weight: 600; color: #4a5b6c; }
.caNotesLabel span { font-weight: normal; }
.caNotes { display: block; width: 100%; box-sizing: border-box; min-height: 72px; padding: 8px 10px; border: 1px solid #C1C0BD; border-radius: 6px; font: inherit; font-size: 13px; resize: vertical; }
.caSign { display: inline-flex; align-items: center; gap: 8px; margin: 12px 0 0; font-size: 13px; font-weight: 600; color: #1B2F4E; cursor: pointer; }
.caSign input { margin: 0; width: 16px; height: 16px; }
.caError { margin-top: 8px; font-size: 13px; color: #DC2626; }
.caWarn { margin-top: 8px; padding: 8px 10px; font-size: 13px; color: #C2410C; background: #FFF7ED; border-radius: 6px; }
.caError:empty { display: none; }
.caNoteDest { margin: 10px 0 0; }
.caNoteGroup { padding: 12px; border: 1px solid #E4E8ED; border-radius: 8px; background: #F2F4F7; }
.caShareNeed { margin: 6px 0 0; font-size: 12px; color: #DC2626; }
.caShareNeed[hidden] { display: none; }
.caNoteDefault { margin: 8px 0 0; font-size: 12px; color: #4a5b6c; }
.caNoteDest[hidden] { display: none; }
.caSendVendor { display: flex; align-items: center; gap: 8px; margin: 0; padding: 8px 12px; border: 1px solid #C1C0BD; border-radius: 6px; background: #fff; font-size: 13px; font-weight: 600; color: #4a5b6c; cursor: pointer; }
.caSendVendor svg { width: 16px; height: 16px; flex: none; color: #4a5b6c; }
.caSendVendor .caShareLabel { flex: none; }
.caShareTags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; flex: none; min-width: 0; }
.caShareSearch { flex: 1; min-width: 100px; border: 0; outline: none; padding: 2px 0; font: inherit; font-size: 13px; font-weight: normal; background: transparent; }
.caShareLabel { cursor: pointer; }
.caTag { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; line-height: 18px; }
.caTagOrg { background: #EFF6FE; color: #0664BA; border: 1px solid #C9E4FD; }
.caTagContractor { background: #FFF7ED; color: #9A3412; border: 1px solid #FED7AA; }
.caTag button { border: 0; background: none; padding: 0; margin: 0; font: inherit; font-size: 13px; line-height: 1; color: inherit; cursor: pointer; }
.caSendVendor input[type=checkbox] { margin: 0 0 0 auto; width: 16px; height: 16px; flex: none; }
.caSendVendor:has(input:disabled) { cursor: default; }
.caNoteDestHint { margin: 4px 0 0 24px; font-size: 12px; color: #4a5b6c; }
.caPickerSlot { margin-top: 10px; }
.caPickerSlot[hidden] { display: none; }
.caDialogFoot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 20px 18px; }
`;

const EYE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';

function ensureStyles(): void {
  if (document.getElementById("contractorApprovalCardStyles")) return;
  const style = document.createElement("style");
  style.id = "contractorApprovalCardStyles";
  style.textContent = CSS;
  document.head.appendChild(style);
}

function esc(s: string): string {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function cardHtml(c: ContractorApprovalCard, o: CardOptions): string {
  const dot = '<span class="caDot">•</span>';
  const meta = [
    `<span class="caKind">${esc(c.kindLabel)}</span>`,
    `Step ${c.step} of ${c.steps}`,
    `Approving as ${esc(c.unitHeadName)}`,
    ...(c.asAdmin ? ['<span class="caAdminTag">Admin</span>'] : []),
  ].join(dot);
  const title = o.onRecord ? "Your approval" : esc(c.contractorName);
  const packet = o.onRecord
    ? ""
    : `<a class="caPacket" href="${esc(c.packetUrl)}" target="_blank">${EYE}Review packet</a>`;
  return `
  <div class="caCard${o.onRecord ? "" : " caClickable"}" data-sigid="${esc(c.sigId)}" data-contractorid="${esc(c.contractorId || "")}"${o.onRecord ? "" : ` data-href="${esc(c.packetUrl)}"`} data-name="${esc(o.onRecord ? "" : c.contractorName)}">
    <div class="caCardRow">
      <div><div class="caName">${title}</div><div class="caMeta">${meta}</div></div>
      <div class="caSide">
        ${packet}
        <button type="button" class="caBtn caApprove contractorDecide" data-approve="true">Approve</button>
        <button type="button" class="caBtn caReject contractorDecide" data-approve="false">Reject</button>
      </div>
    </div>
  </div>`;
}

function left(root: HTMLElement): number {
  return root.querySelectorAll(".caCard").length;
}

/** The decision dialog: note (required to reject), Sign, then Sign and approve / reject. */
function openDialog(card: HTMLElement, approve: boolean, root: HTMLElement, o: CardOptions): void {
  const verb = approve ? "approve" : "reject";
  const name = card.dataset.name || "";
  const overlay = document.createElement("div");
  overlay.className = "caOverlay";
  overlay.innerHTML = `
  <div class="caDialog" role="dialog" aria-modal="true" aria-labelledby="caDialogTitle">
    <div class="caDialogHead" id="caDialogTitle">${approve ? "Approve" : "Reject"}${name ? " " + esc(name) : " this contractor"}</div>
    <div class="caDialogSub">${approve ? "Approving passes the packet to the next step, or activates the contractor at the last one." : "Your note goes to the contractor so they can fix it and resubmit."}</div>
    <div class="caDialogBody">
      <div class="caNoteGroup">
      <label class="caNotesLabel" for="caNotesInput">Note <span>${approve ? "(optional)" : "(required)"}</span></label>
      <textarea id="caNotesInput" class="caNotes contractorDecisionNotes" rows="3"></textarea>
      <div class="caNoteDest"${card.dataset.contractorid ? "" : " hidden"}>
        <div class="caSendVendor"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><label class="caShareLabel" for="caShareBox">Share to</label><span class="caShareTags"></span><input type="search" class="caShareSearch" placeholder="Search people" aria-label="Search people"><input type="checkbox" id="caShareBox" class="caSendVendorBox" aria-label="Share to"${approve ? "" : " checked disabled"}></div>
        <div class="caPickerSlot"${approve ? " hidden" : ""}></div>
        <div class="caShareNeed" hidden>Pick at least one contractor contact.</div>
      </div>${
        !approve && !card.dataset.contractorid
          ? `<div class="caNoteDefault">Your note goes to the contractor's primary contact, or every contact when none is set.</div>`
          : ""
      }
      </div>
      <label class="caSign"><input type="checkbox" class="caSignBox"> Sign${o.signerName ? ` as ${esc(o.signerName)}` : ""}</label>
      ${approve && o.approveWarning ? `<div class="caWarn" role="note">${esc(o.approveWarning)}</div>` : ""}
      <div class="caError"></div>
    </div>
    <div class="caDialogFoot">
      <button type="button" class="caBtn caBtnGhost caCancel">Cancel</button>
      <button type="button" class="caBtn ${approve ? "caApprove" : "caReject"} caConfirm" disabled>Sign and ${verb}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  const notes = overlay.querySelector<HTMLTextAreaElement>(".caNotes")!;
  const sign = overlay.querySelector<HTMLInputElement>(".caSignBox")!;
  const confirm = overlay.querySelector<HTMLButtonElement>(".caConfirm")!;
  const error = overlay.querySelector<HTMLElement>(".caError")!;
  // The decision note's vendor picker is created lazily below; declared here so sync can see it.
  let picker: PickerHandle | null = null;
  const sendVendor = overlay.querySelector<HTMLInputElement>(".caSendVendorBox");
  const shareNeed = overlay.querySelector<HTMLElement>(".caShareNeed");
  let pickerLoaded = false;
  const tags = overlay.querySelector<HTMLElement>(".caShareTags");
  // The picked people, as tags beside "Share to". A locked person (the primary
  // contact on a rejection) has no remove button.
  const drawTags = () => {
    if (!tags) return;
    if (sendVendor && !sendVendor.checked) {
      tags.innerHTML = "";
      return;
    }
    const boxes = picker
      ? Array.from(picker.el.querySelectorAll<HTMLInputElement>("input[data-name]:checked"))
      : [];
    tags.innerHTML = boxes
      .map((b) => {
        const side = (b.value || "").indexOf("contractor:") === 0 ? "Contractor" : "Org";
        const remove = b.disabled
          ? ""
          : `<button type="button" class="caTagRemove" data-value="${esc(b.value)}" aria-label="Remove ${esc(b.dataset.name || "")}">&times;</button>`;
        return `<span class="caTag caTag${side}">${esc(b.dataset.name || "")}${remove}</span>`;
      })
      .join("");
  };
  // Typing in Share to searches the people; on an approval it also turns
  // sharing on.
  const shareSearch = overlay.querySelector<HTMLInputElement>(".caShareSearch");
  shareSearch?.addEventListener("keydown", (ev) => ev.stopPropagation());
  shareSearch?.addEventListener("input", () => {
    if (sendVendor && !sendVendor.checked) {
      sendVendor.checked = true;
      sendVendor.dispatchEvent(new Event("change"));
    }
    picker?.filter(shareSearch.value);
  });
  tags?.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".caTagRemove");
    if (!btn || !picker) return;
    // Inside the label: keep the click from toggling Share to.
    ev.preventDefault();
    ev.stopPropagation();
    const box = Array.from(picker.el.querySelectorAll<HTMLInputElement>("input[data-name]")).find(
      (i) => i.value === btn.dataset.value,
    );
    if (box && !box.disabled) box.checked = false;
    sync();
  });
  let pickerFailed = false;
  const sync = () => {
    drawTags();
    // A rejection always reaches the contractor: at least one of their contacts (the primary
    // contact is ticked and locked when there is one). With no picker (no contractor id on the
    // card, or the picker failed) the server sends it to the primary contact, else every contact.
    const state = decisionDialogReady({
      approve,
      signed: sign.checked,
      note: notes.value,
      share: !!sendVendor?.checked,
      picked: picker && !pickerFailed ? picker.selected() : [],
      hasPicker: !!picker && !pickerFailed,
      pickerLoaded,
    });
    if (shareNeed) shareNeed.hidden = !state.needContractor;
    confirm.disabled = !state.ready;
  };
  const close = () => overlay.remove();
  notes.addEventListener("input", sync);
  // Enter in the note must not submit the page's form.
  notes.addEventListener("keydown", (ev) => ev.stopPropagation());
  sign.addEventListener("change", sync);

  // The decision note: kept in Internal Notes, or sent as Vendor
  // Correspondence to the contacts and flagged org users the approver ticks.
  const contractorId = card.dataset.contractorid || "";
  const pickerSlot = overlay.querySelector<HTMLElement>(".caPickerSlot");
  const ensurePicker = () => {
    if (picker || !contractorId || !pickerSlot) return;
    ensureNotesStyles();
    picker = createRecipientPicker({
      contractorId,
      audience: "vendor",
      onChange: sync,
      lockPrimary: !approve,
      hideSearch: true,
    });
    pickerSlot.appendChild(picker.el);
    picker
      .load()
      .then(() => {
        pickerLoaded = true;
        sync();
      })
      .catch((e) => {
        pickerFailed = true;
        error.textContent =
          (e instanceof Error ? e.message : String(e)) +
          (approve ? "" : " The note will go to the contractor's primary contact, or every contact.");
        sync();
      });
  };
  sendVendor?.addEventListener("change", () => {
    if (!pickerSlot) return;
    pickerSlot.hidden = !sendVendor.checked;
    sync();
    if (sendVendor.checked) ensurePicker();
  });
  // Reject: Share to is on and fixed, and the picker opens at once.
  if (!approve && contractorId) ensurePicker();
  overlay.querySelector(".caCancel")!.addEventListener("click", close);
  // A text selection dragged out of the dialog ends with a click on the backdrop; close only when the press started there too.
  let pressedBackdrop = false;
  overlay.addEventListener("mousedown", (ev) => {
    pressedBackdrop = ev.target === overlay;
  });
  overlay.addEventListener("click", (ev) => {
    if (pressedBackdrop && ev.target === overlay) close();
  });
  // The decision and its note are one request: the server signs the row and writes the note
  // together, so a rejection is never signed without the contractor being told, and a note never
  // goes out for a decision that failed (PR #248 review).
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    try {
      const share = approve ? !!sendVendor?.checked : true;
      const body = new URLSearchParams({
        action: "decide",
        signature_id: card.dataset.sigid || "",
        approve: approve ? "true" : "false",
        signed: "true",
        notes: notes.value.trim(),
        audience: share ? "vendor" : "internal",
        recipients: JSON.stringify(share && picker && !pickerFailed ? picker.selected() : []),
      });
      const res = await fetch(NOTES_ENDPOINT, { method: "POST", body, credentials: "same-origin" });
      const data = await res.json().catch(() => ({}) as any);
      if (!res.ok || !data.ok)
        throw new Error(data.error || data.message || `failed (${res.status})`);
      const noteError = String(data.warning || "");
      close();
      card.innerHTML = `<div class="caDone${approve ? "" : " caRejected"}">${approve ? "Approved" : "Rejected"} and signed${name ? ": " + esc(name) : ""}.</div>${
        noteError
          ? `<div class="caError">${esc(noteError)}</div>`
          : ""
      }`;
      card.classList.remove("caClickable");
      delete card.dataset.href;
      if (o.onRecord) {
        window.setTimeout(() => location.reload(), 900);
        return;
      }
      window.setTimeout(() => {
        card.classList.add("caLeaving");
        window.setTimeout(() => {
          card.remove();
          const n = left(root);
          if (!n && o.emptyText)
            root.innerHTML = `<div id="noPendingContractorApprovals" class="caEmpty">${esc(o.emptyText)}</div>`;
          o.onDecided?.(card.dataset.sigid || "", n);
        }, 380);
      }, 1500);
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      sync();
    }
  });
  notes.focus();
}

/** Draw the cards into `root` and wire them. */
export function mountContractorApprovalCards(
  root: HTMLElement,
  cards: ContractorApprovalCard[],
  o: CardOptions,
): void {
  ensureStyles();
  if (!cards.length) {
    root.innerHTML = o.emptyText
      ? `<div id="noPendingContractorApprovals" class="caEmpty">${esc(o.emptyText)}</div>`
      : "";
    return;
  }
  root.innerHTML = `<div class="caCards">${cards.map((c) => cardHtml(c, o)).join("")}</div>`;
  root.querySelectorAll<HTMLElement>(".caCard").forEach((card) => {
    card.querySelectorAll<HTMLButtonElement>(".contractorDecide").forEach((b) =>
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        openDialog(card, b.dataset.approve === "true", root, o);
      }),
    );
    // Anywhere else on the row opens the vendor's info page (Ctrl/Cmd-click: new tab). Buttons and
    // links keep their own action.
    if (card.dataset.href) {
      card.addEventListener("click", (ev) => {
        const href = card.dataset.href; // cleared once the card is decided
        if (
          !href ||
          (ev.target as HTMLElement).closest("a, button, input, label, textarea, select")
        )
          return;
        if (ev.ctrlKey || ev.metaKey) window.open(href, "_blank");
        else window.location.href = withClassicSite(href);
      });
    }
  });
}

/** Read the JSON a report's server script wrote into a `<script type="application/json">`. */
export function readCardData<T>(id: string): T | null {
  const el = document.getElementById(id);
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "") as T;
  } catch (e) {
    return null;
  }
}
