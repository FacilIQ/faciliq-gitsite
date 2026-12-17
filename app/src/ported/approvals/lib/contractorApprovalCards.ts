// Contractor approval cards, vendored from faciliq-relate-apps
// apps/merge-reports/vanilla/shared/contractorApprovalCards.ts plus the page script
// approvals-contractors/static/script.ts. One full-width card per waiting step: who the contractor
// is, which step, a Review packet button, and Approve / Reject. Either button opens a dialog with a
// note (required to reject, optional to approve) and a Sign tick; "Sign and approve" / "Sign and
// reject" POSTs to /b/contractorNotes (action=decide), which signs the row and writes the decision
// note in one commit, and refuses an unsigned decision. On success the card says so and leaves.
//
// GitSite port changes (the decide POST and the recipients GET are unchanged):
// - CSS lives in ../styles.css (scoped); the dialog is appended to the mount host, not document.body.
// - The packet link and the card click open the classic page in a new tab (contractor records
//   have no SPA route).
// - mountContractorApprovalPage builds the header / search / scope shell the server used to write
//   and returns a dispose function. The on-record mode (the contractor's own page) is not used here.

import {
  createRecipientPicker,
  decisionDialogReady,
  esc,
  NOTES_ENDPOINT,
  type PickerHandle,
} from "./contractorNotes";
import { clearBadge } from "./approvalCards";
import { classicLink, type ResolvedLink } from "./spaLinks";
import { contractorHref, contractorPath } from "../../../lib/contractorLinks";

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

export interface ContractorPageData {
  rows: ContractorApprovalCard[];
  signerName: string;
  isAdmin: boolean;
}

export interface CardOptions {
  /** Shown (not blocking) in the Approve dialog. */
  approveWarning?: string;
  /** Name shown on the Sign tick. */
  signerName: string;
  /** Shown when there is nothing to approve; omit to render nothing. */
  emptyText?: string;
  /** Called after a card leaves, with the decided row and how many cards are left. */
  onDecided?: (sigId: string, left: number) => void;
}

/** What one mount shares with its dialogs and timers. */
interface CardCtx {
  host: HTMLElement;
  disposed: boolean;
  open: (link: ResolvedLink, newTab: boolean) => void;
}

// CSS: ../styles.css (scoped under #ap-root[data-app="approvals"]).

const EYE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';

function cardHtml(c: ContractorApprovalCard): string {
  const dot = '<span class="caDot">•</span>';
  const meta = [
    `<span class="caKind">${esc(c.kindLabel)}</span>`,
    `Step ${c.step} of ${c.steps}`,
    `Approving as ${esc(c.unitHeadName)}`,
    ...(c.asAdmin ? ['<span class="caAdminTag">Admin</span>'] : []),
  ].join(dot);
  const packetHref = classicLink(c.packetUrl)?.href || "";
  const packet = packetHref
    ? `<a class="caPacket" href="${esc(packetHref)}" target="_blank" rel="noopener">${EYE}Review packet</a>`
    : "";
  return `
  <div class="caCard${packetHref ? " caClickable" : ""}" data-sigid="${esc(c.sigId)}" data-contractorid="${esc(c.contractorId || "")}"${packetHref ? ` data-href="${esc(packetHref)}"` : ""} data-name="${esc(c.contractorName)}">
    <div class="caCardRow">
      <div><div class="caName">${esc(c.contractorName)}</div><div class="caMeta">${meta}</div></div>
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
function openDialog(ctx: CardCtx, card: HTMLElement, approve: boolean, root: HTMLElement, o: CardOptions): void {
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
  ctx.host.appendChild(overlay);
  const notes = overlay.querySelector<HTMLTextAreaElement>(".caNotes")!;
  const sign = overlay.querySelector<HTMLInputElement>(".caSignBox")!;
  const confirm = overlay.querySelector<HTMLButtonElement>(".caConfirm")!;
  const error = overlay.querySelector<HTMLElement>(".caError")!;
  // The decision note's vendor picker is created lazily below; declared here so sync can see it.
  let picker: PickerHandle | null = null;
  const currentPicker = (): PickerHandle | null => picker;
  const sendVendor = overlay.querySelector<HTMLInputElement>(".caSendVendorBox");
  const shareNeed = overlay.querySelector<HTMLElement>(".caShareNeed");
  let pickerLoaded = false;
  const tags = overlay.querySelector<HTMLElement>(".caShareTags");
  // The picked people, as tags beside "Share to". A locked person (the primary contact on a
  // rejection) has no remove button.
  const drawTags = () => {
    if (!tags) return;
    if (sendVendor && !sendVendor.checked) {
      tags.innerHTML = "";
      return;
    }
    const p = currentPicker();
    const boxes = p ? Array.from(p.el.querySelectorAll<HTMLInputElement>("input[data-name]:checked")) : [];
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
  // Typing in Share to searches the people; on an approval it also turns sharing on.
  const shareSearch = overlay.querySelector<HTMLInputElement>(".caShareSearch");
  shareSearch?.addEventListener("keydown", (ev) => ev.stopPropagation());
  shareSearch?.addEventListener("input", () => {
    if (sendVendor && !sendVendor.checked) {
      sendVendor.checked = true;
      sendVendor.dispatchEvent(new Event("change"));
    }
    currentPicker()?.filter(shareSearch.value);
  });
  tags?.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".caTagRemove");
    const p = currentPicker();
    if (!btn || !p) return;
    // Inside the label: keep the click from toggling Share to.
    ev.preventDefault();
    ev.stopPropagation();
    const box = Array.from(p.el.querySelectorAll<HTMLInputElement>("input[data-name]")).find(
      (i) => i.value === btn.dataset.value,
    );
    if (box && !box.disabled) box.checked = false;
    sync();
  });
  let pickerFailed = false;
  const sync = () => {
    drawTags();
    const p = currentPicker();
    // A rejection always reaches the contractor: at least one of their contacts (the primary
    // contact is ticked and locked when there is one). With no picker (no contractor id on the
    // card, or the picker failed) the server sends it to the primary contact, else every contact.
    const state = decisionDialogReady({
      approve,
      signed: sign.checked,
      note: notes.value,
      share: !!sendVendor?.checked,
      picked: p && !pickerFailed ? p.selected() : [],
      hasPicker: !!p && !pickerFailed,
      pickerLoaded,
      // Records only: the server offers no contractor contacts.
      contractorAvailable: !pickerLoaded || !picker || !!picker.el.querySelector('input[value^="contractor:"]'),
    });
    if (shareNeed) shareNeed.hidden = !state.needContractor;
    confirm.disabled = !state.ready;
  };
  const close = () => overlay.remove();
  notes.addEventListener("input", sync);
  // Enter in the note must not submit the page's form.
  notes.addEventListener("keydown", (ev) => ev.stopPropagation());
  sign.addEventListener("change", sync);

  // The decision note: kept in Internal Notes, or sent as Vendor Correspondence to the contacts and
  // flagged org users the approver ticks.
  const contractorId = card.dataset.contractorid || "";
  const pickerSlot = overlay.querySelector<HTMLElement>(".caPickerSlot");
  const ensurePicker = () => {
    if (picker || !contractorId || !pickerSlot) return;
    const created = createRecipientPicker({
      contractorId,
      audience: "vendor",
      onChange: sync,
      lockPrimary: !approve,
      hideSearch: true,
    });
    picker = created;
    pickerSlot.appendChild(created.el);
    created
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
  // goes out for a decision that failed.
  confirm.addEventListener("click", async () => {
    error.textContent = "";
    confirm.disabled = true;
    try {
      const p = currentPicker();
      const share = approve ? !!sendVendor?.checked : true;
      const body = new URLSearchParams({
        action: "decide",
        signature_id: card.dataset.sigid || "",
        approve: approve ? "true" : "false",
        signed: "true",
        notes: notes.value.trim(),
        audience: share ? "vendor" : "internal",
        recipients: JSON.stringify(share && p && !pickerFailed ? p.selected() : []),
      });
      const res = await fetch(NOTES_ENDPOINT, { method: "POST", body, credentials: "same-origin" });
      const data = await res.json().catch(() => ({}) as any);
      if (!res.ok || !data.ok)
        throw new Error(data.error || data.message || `failed (${res.status})`);
      const noteError = String(data.warning || "");
      close();
      if (ctx.disposed) return;
      card.innerHTML = `<div class="caDone${approve ? "" : " caRejected"}">${approve ? "Approved" : "Rejected"} and signed${name ? ": " + esc(name) : ""}.</div>${
        noteError
          ? `<div class="caError">${esc(noteError)}</div>`
          : ""
      }`;
      card.classList.remove("caClickable");
      delete card.dataset.href;
      window.setTimeout(() => {
        if (ctx.disposed) return;
        card.classList.add("caLeaving");
        window.setTimeout(() => {
          if (ctx.disposed) return;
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
function mountContractorApprovalCards(
  ctx: CardCtx,
  root: HTMLElement,
  cards: ContractorApprovalCard[],
  o: CardOptions,
): void {
  if (!cards.length) {
    root.innerHTML = o.emptyText
      ? `<div id="noPendingContractorApprovals" class="caEmpty">${esc(o.emptyText)}</div>`
      : "";
    return;
  }
  root.innerHTML = `<div class="caCards">${cards.map((c) => cardHtml(c)).join("")}</div>`;
  root.querySelectorAll<HTMLElement>(".caCard").forEach((card) => {
    card.querySelectorAll<HTMLButtonElement>(".contractorDecide").forEach((b) =>
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        openDialog(ctx, card, b.dataset.approve === "true", root, o);
      }),
    );
    // Anywhere else on the row opens the vendor in the SPA staff view (/contractors/<id>). Buttons and
    // links keep their own action.
    if (card.dataset.href) {
      card.addEventListener("click", (ev) => {
        const href = card.dataset.href; // cleared once the card is decided
        if (
          !href ||
          (ev.target as HTMLElement).closest("a, button, input, label, textarea, select")
        )
          return;
        // The contractor opens in the SPA staff view (by record id); else the classic page, new tab.
        const path = contractorPath(card.dataset.contractorid);
        if (path) ctx.open({ spa: true, path, href: contractorHref(card.dataset.contractorid) }, false);
        else ctx.open({ spa: false, href }, true);
      });
    }
  });
}

export interface ContractorMountOptions {
  /** Dialogs are appended here (inside #ap-root). Defaults to the root. */
  host?: HTMLElement;
  /** Opens a resolved link. Contractor links are always classic pages. */
  openHref?: (link: ResolvedLink, newTab: boolean) => void;
}

/**
 * The Contractor Approvals page (approvals-contractors): header, search, Mine / View all for
 * top-level admins, then the cards. Returns a dispose function.
 */
export function mountContractorApprovalPage(
  root: HTMLElement,
  data: ContractorPageData,
  m: ContractorMountOptions = {},
): () => void {
  const ctx: CardCtx = {
    host: m.host || root,
    disposed: false,
    open: (link, newTab) => {
      if (m.openHref) m.openHref(link, newTab);
      else window.open(link.href, "_blank", "noopener");
    },
  };
  // Drop this page's cached "has pending work" flag the moment it is opened.
  clearBadge("contractorApproval");

  root.innerHTML = `
<div class="contractorApprovals">
  <h2 class="caTitle">Contractor Approvals</h2>
  <p class="caIntro">Review each contractor's packet, then approve or reject it and sign.</p>
  <div class="caBar">
    <div class="caScope" hidden></div>
    <input type="search" class="caSearch" placeholder="Search by contractor, type, or pending with" aria-label="Search contractor approvals">
  </div>
  <div class="caList"></div>
</div>`;
  const list = root.querySelector<HTMLElement>(".caList")!;
  const toggle = root.querySelector<HTMLElement>(".caScope");
  const search = root.querySelector<HTMLInputElement>(".caSearch");

  let rows = (data.rows || []).slice();
  const others = () => rows.filter((r) => r.asAdmin).length;
  let viewAll = false;
  let query = "";

  // Every word typed must appear in the contractor's name, type, or the unit head it waits on.
  const matches = (r: ContractorApprovalCard) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const text = [r.contractorName, r.kindLabel, r.unitHeadName].join(" ").toLowerCase();
    return words.every((w) => text.indexOf(w) !== -1);
  };
  search?.addEventListener("keydown", (ev) => {
    // Enter must not submit the page's form.
    if (ev.key === "Enter") ev.preventDefault();
    ev.stopPropagation();
  });
  search?.addEventListener("input", () => {
    query = search.value.trim();
    render();
  });

  const render = () => {
    const inScope = viewAll ? rows : rows.filter((r) => !r.asAdmin);
    const shown = inScope.filter(matches);
    mountContractorApprovalCards(ctx, list, shown, {
      signerName: data.signerName,
      emptyText: inScope.length && !shown.length
        ? `Nothing here matches “${query}”.`
        : viewAll
        ? "No contractors are waiting for approval."
        : others()
          ? "No contractors are waiting for your approval. Use View all to see every open step."
          : "No contractors are waiting for your approval.",
      onDecided: (sigId) => {
        rows = rows.filter((r) => r.sigId !== sigId);
        renderToggle();
      },
    });
  };
  const renderToggle = () => {
    if (!toggle) return;
    if (!data.isAdmin) {
      toggle.hidden = true;
      return;
    }
    const mine = rows.filter((r) => !r.asAdmin).length;
    toggle.hidden = false;
    toggle.innerHTML = `
      <button type="button" class="caScopeBtn${viewAll ? "" : " is-on"}" data-all="false">Mine (${mine})</button>
      <button type="button" class="caScopeBtn${viewAll ? " is-on" : ""}" data-all="true">View all (${rows.length})</button>`;
    toggle.querySelectorAll<HTMLButtonElement>(".caScopeBtn").forEach((b) =>
      b.addEventListener("click", () => {
        viewAll = b.dataset.all === "true";
        renderToggle();
        render();
      }),
    );
  };
  renderToggle();
  render();

  return () => {
    ctx.disposed = true;
    ctx.host.querySelectorAll(".caOverlay").forEach((el) => el.remove());
    root.innerHTML = "";
  };
}
