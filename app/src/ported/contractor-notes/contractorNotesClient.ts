// Contractor notes, client half (docs/contractor-notes.md): the compose dialog with its grouped
// recipient picker, and the POST to /b/contractorNotes. Used by the Contractor Notes merge report
// (both sections) and by the vendor-packet decision dialog (shared/contractorApprovalCards.ts).
//
// The picker always separates the two sides: the org group is labelled with the org's business
// name, the contractor group with the company name; titles show after the name (product decision,
// 2026-10-30). Only ticked people are notified; everyone with access can read the note.

import {
  // recipientLine is unused here (the SPA build checks unused imports).
  type NoteAudience,
  type Recipient,
  type RecipientGroups,
} from "./contractorNotesModel";

export const NOTES_ENDPOINT = "/b/contractorNotes";

export interface NoteJson {
  id: string;
  audience: NoteAudience;
  text: string;
  author: string;
  authorSide: "org" | "contractor";
  createdAt: number | null;
  notified: string;
  decision: string;
}

// FacilIQ palette: Argentina Blue 50/500/700 for the internal (lock) accent, Orange 500 for the
// "visible to the contractor" caution, Green 600 / Red 600 for the decision labels.
export const NOTES_CSS = `
.cnOverlay { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(15, 23, 42, 0.45); }
.cnDialog { box-sizing: border-box; width: 100%; max-width: 560px; max-height: calc(100vh - 32px); display: flex; flex-direction: column; border-radius: 10px; background: #fff; box-shadow: 0 12px 40px rgba(15, 23, 42, 0.3); font-size: 14px; color: #1B2F4E; }
.cnDialogHead { padding: 16px 20px 0; font-size: 17px; font-weight: 700; }
.cnDialogBody { padding: 12px 20px 4px; overflow: auto; }
.cnDialogFoot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 20px 18px; }
.cnBanner { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; padding: 8px 12px; border-radius: 6px; font-size: 13px; font-weight: 600; }
.cnBannerInternal { background: #EFF6FE; border: 1px solid #59ADFA; color: #0664BA; }
.cnBannerVendor { background: #FFF7ED; border: 1px solid #F97316; color: #9A3412; }
.cnBanner svg { width: 15px; height: 15px; flex: none; }
.cnLabel { display: block; margin: 8px 0 4px; font-size: 12px; font-weight: 600; color: #4a5b6c; }
.cnLabel span { font-weight: normal; }
.cnText { display: block; width: 100%; box-sizing: border-box; min-height: 90px; padding: 8px 10px; border: 1px solid #C1C0BD; border-radius: 6px; font: inherit; font-size: 13px; resize: vertical; }
.cnHint { margin: 6px 0 0; font-size: 12px; color: #4a5b6c; }
.cnSearch { display: block; width: 100%; box-sizing: border-box; margin: 0 0 8px; padding: 6px 10px; border: 1px solid #C1C0BD; border-radius: 6px; font: inherit; font-size: 13px; }
.cnGroup { margin: 0 0 10px; border: 1px solid #C1C0BD; border-radius: 8px; overflow: hidden; }
.cnGroupHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 12px; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.cnGroupOrg .cnGroupHead { background: #EFF6FE; color: #0664BA; border-bottom: 1px solid #C9E4FD; }
.cnGroupContractor .cnGroupHead { background: #FFF7ED; color: #9A3412; border-bottom: 1px solid #FED7AA; }
.cnGroupAll { font-size: 11px; font-weight: 600; text-transform: none; letter-spacing: 0; cursor: pointer; }
.cnGroupAll input { margin: 0 4px 0 0; vertical-align: -1px; }
.cnPeople { max-height: 180px; overflow: auto; padding: 4px 0; }
.cnPerson { display: flex; align-items: flex-start; gap: 8px; padding: 5px 12px; font-size: 13px; cursor: pointer; }
.cnPerson:hover { background: #F2F1EE; }
.cnPerson input { margin: 3px 0 0; flex: none; }
.cnPerson.cnHidden { display: none; }
.cnPersonName { font-weight: 600; }
.cnPersonTitle { color: #4a5b6c; }
.cnPersonTitle::before { content: " — "; }
.cnEmpty { padding: 8px 12px; font-size: 12px; color: #4a5b6c; font-style: italic; }
.cnNobody { margin: 0; padding: 10px 12px; background: #FEFCE8; color: #713F12; font-size: 13px; font-style: normal; }
.cnPrimaryTag { display: inline-block; margin-left: 6px; padding: 0 7px; border-radius: 999px; background: #FFEDD5; color: #9A3412; font-size: 11px; font-weight: 700; vertical-align: 1px; }
.cnPerson input:disabled { cursor: not-allowed; }
.cnShareRow { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; margin: 0 0 8px; padding: 6px 12px; border: 1px solid #C1C0BD; border-radius: 6px; background: #fff; font-size: 13px; font-weight: 600; color: #4a5b6c; cursor: text; }
.cnShareRow svg { width: 16px; height: 16px; flex: none; }
.cnShareTags { display: contents; }
.cnTag { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; line-height: 18px; }
.cnTagOrg { background: #EFF6FE; color: #0664BA; border: 1px solid #C9E4FD; }
.cnTagContractor { background: #FFF7ED; color: #9A3412; border: 1px solid #FED7AA; }
.cnTag button { border: 0; background: none; padding: 0; margin: 0; font: inherit; font-size: 13px; line-height: 1; color: inherit; cursor: pointer; }
.cnShareSearch { flex: 1; min-width: 120px; border: 0; outline: none; padding: 2px 0; font: inherit; font-size: 13px; font-weight: normal; background: transparent; }
.cnPersonLocked { cursor: default; }
.cnFallback { margin: 0 0 8px; padding: 6px 10px; border-radius: 6px; background: #FEFCE8; border: 1px solid #EAB308; color: #713F12; font-size: 12px; }
.cnBtn { min-width: 96px; padding: 8px 18px; border: 0; border-radius: 6px; color: #fff; font: inherit; font-size: 14px; font-weight: 600; background-image: none; box-shadow: none; text-shadow: none; cursor: pointer; }
.cnSend { background: #0664BA; }
.cnSend:hover:not(:disabled) { background: #033D72; }
.cnBtn:disabled { background: #C1C0BD; cursor: not-allowed; }
.cnBtnGhost { min-width: 0; background: #fff; color: #1B2F4E; border: 1px solid #C1C0BD; }
.cnError { margin-top: 8px; font-size: 13px; color: #DC2626; }
.cnError:empty { display: none; }
`;

export const LOCK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
export const EYE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';

export function ensureNotesStyles(): void {
  if (document.getElementById("contractorNotesStyles")) return;
  const style = document.createElement("style");
  style.id = "contractorNotesStyles";
  style.textContent = NOTES_CSS;
  document.head.appendChild(style);
}

export function esc(s: unknown): string {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

export function bannerHtml(audience: NoteAudience): string {
  return audience === "internal"
    ? `<div class="cnBanner cnBannerInternal">${LOCK_SVG}<span>Not visible to the contractor</span></div>`
    : `<div class="cnBanner cnBannerVendor">${EYE_SVG}<span>Visible to the contractor</span></div>`;
}

export async function fetchRecipients(
  contractorId: string,
  audience: NoteAudience,
  endpoint = NOTES_ENDPOINT,
): Promise<RecipientGroups> {
  const url = `${endpoint}?action=recipients&contractorId=${encodeURIComponent(contractorId)}&audience=${audience}`;
  const res = await fetch(url, { credentials: "same-origin" });
  const data = await res.json().catch(() => ({}) as any);
  if (!res.ok || !data.ok)
    throw new Error(data.error || `Could not load recipients (${res.status}).`);
  return data.groups as RecipientGroups;
}

export async function postNote(
  input: {
    contractorId: string;
    audience: NoteAudience;
    text: string;
    recipients: string[];
    decision?: string;
  },
  endpoint = NOTES_ENDPOINT,
): Promise<{ note: NoteJson; notified: string[] }> {
  const body = new URLSearchParams({
    action: "create",
    contractorId: input.contractorId,
    audience: input.audience,
    text: input.text,
    recipients: JSON.stringify(input.recipients),
  });
  if (input.decision) body.set("decision", input.decision);
  const res = await fetch(endpoint, { method: "POST", body, credentials: "same-origin" });
  const data = await res.json().catch(() => ({}) as any);
  if (!res.ok || !data.ok) throw new Error(data.error || `The note was not saved (${res.status}).`);
  return { note: data.note as NoteJson, notified: (data.notified || []) as string[] };
}

export interface PickerHandle {
  el: HTMLElement;
  /** Selected ids as "org:<id>" / "contractor:<id>". */
  selected(): string[];
  /** Fetch and draw the groups. Resolves once drawn; throws on a failed load. */
  load(): Promise<void>;
  /** Show only the people whose name or title contains q (ticked people always stay). */
  filter(q: string): void;
}

export const SHARE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;

/** The picked people as tags; a locked person (disabled box) has no remove button. */
export function shareTagsHtml(pickerEl: HTMLElement, tagClass = "cnTag"): string {
  return Array.from(pickerEl.querySelectorAll<HTMLInputElement>("input[data-name]:checked"))
    .map((b) => {
      const side = (b.value || "").indexOf("contractor:") === 0 ? "Contractor" : "Org";
      const remove = b.disabled
        ? ""
        : `<button type="button" class="${tagClass}Remove" data-value="${esc(b.value)}" aria-label="Remove ${esc(b.dataset.name || "")}">&times;</button>`;
      return `<span class="${tagClass} ${tagClass}${side}">${esc(b.dataset.name || "")}${remove}</span>`;
    })
    .join("");
}

/** Untick the person a tag's remove button points at. True when something changed. */
export function removeSharedTag(pickerEl: HTMLElement, value: string): boolean {
  const box = Array.from(pickerEl.querySelectorAll<HTMLInputElement>("input[data-name]")).find(
    (i) => i.value === value,
  );
  if (!box || box.disabled || !box.checked) return false;
  box.checked = false;
  return true;
}

function groupHtml(
  g: { label: string; side: string; people: Recipient[] },
  name: string,
  lockPrimary: boolean,
  audience: NoteAudience,
): string {
  const people = g.people
    .map((p) => {
      // On a rejection the primary contact is always told: ticked and locked.
      const locked = lockPrimary && !!p.primary;
      return `
      <label class="cnPerson${locked ? " cnPersonLocked" : ""}" data-search="${esc((p.name + " " + p.title).toLowerCase())}">
        <input type="checkbox" name="${esc(name)}" value="${esc(g.side)}:${esc(p.id)}" data-name="${esc(p.name)}"${locked ? " checked disabled" : ""}>
        <span><span class="cnPersonName">${esc(p.name)}</span>${p.title ? `<span class="cnPersonTitle">${esc(p.title)}</span>` : ""}${p.primary ? `<span class="cnPrimaryTag">Primary contact</span>` : ""}</span>
      </label>`;
    })
    .join("");
  // Nobody flagged on the org side is a setup gap, said plainly; there is no fallback list.
  const empty =
    g.side === "org"
      ? `<div class="cnEmpty cnNobody">Nobody at ${esc(g.label)} is set up to receive ${audience === "vendor" ? "vendor correspondence" : "internal notes"} for this contractor yet.</div>`
      : `<div class="cnEmpty">No contacts on file for ${esc(g.label)}.</div>`;
  return `
  <div class="cnGroup cnGroup${g.side === "org" ? "Org" : "Contractor"}">
    <div class="cnGroupHead"><span>${esc(g.label)}</span>${g.people.length ? `<label class="cnGroupAll"><input type="checkbox" class="cnAll"> All</label>` : ""}</div>
    <div class="cnPeople">${people || empty}</div>
  </div>`;
}

/** The grouped recipient picker. Draws into its own element; call load() once it is in the page. */
export function createRecipientPicker(opts: {
  contractorId: string;
  audience: NoteAudience;
  endpoint?: string;
  onChange?: () => void;
  /** Tick and lock the contractor's primary contact (rejection notes). */
  lockPrimary?: boolean;
  /** The search lives in a Share to row instead (filter()). */
  hideSearch?: boolean;
}): PickerHandle {
  const el = document.createElement("div");
  el.className = "cnPicker";
  el.innerHTML = `<div class="cnEmpty">Loading people…</div>`;
  const name = "cnRecipient" + Math.round(Math.random() * 1e6);
  const handle: PickerHandle = {
    el,
    filter: (raw: string) => {
      const q = raw.trim().toLowerCase();
      el.querySelectorAll<HTMLElement>(".cnPerson").forEach((row) => {
        const hit =
          !q ||
          (row.dataset.search || "").indexOf(q) !== -1 ||
          row.querySelector<HTMLInputElement>("input")!.checked;
        row.classList.toggle("cnHidden", !hit);
      });
    },
    selected: () =>
      Array.from(el.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)).map(
        (i) => i.value,
      ),
    load: async () => {
      const groups = await fetchRecipients(opts.contractorId, opts.audience, opts.endpoint);
      const sides = opts.audience === "vendor" ? [groups.org, groups.contractor] : [groups.org];
      const total = sides.reduce((n, g) => n + g.people.length, 0);
      el.innerHTML =
        (total > 6 && !opts.hideSearch
          ? `<input type="search" class="cnSearch" placeholder="Search people" aria-label="Search people">`
          : "") + sides.map((g) => groupHtml(g, name, !!opts.lockPrimary, opts.audience)).join("");
      const search = el.querySelector<HTMLInputElement>(".cnSearch");
      search?.addEventListener("input", () => {
        const q = search.value.trim().toLowerCase();
        el.querySelectorAll<HTMLElement>(".cnPerson").forEach((row) => {
          const hit =
            !q ||
            (row.dataset.search || "").indexOf(q) !== -1 ||
            row.querySelector<HTMLInputElement>("input")!.checked;
          row.classList.toggle("cnHidden", !hit);
        });
      });
      el.querySelectorAll<HTMLInputElement>(".cnAll").forEach((all) =>
        all.addEventListener("change", () => {
          const group = all.closest(".cnGroup")!;
          group
            .querySelectorAll<HTMLInputElement>(`input[name="${name}"]:not(:disabled)`)
            .forEach((i) => (i.checked = all.checked));
          opts.onChange?.();
        }),
      );
      el.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach((i) =>
        i.addEventListener("change", () => opts.onChange?.()),
      );
    },
  };
  return handle;
}

export interface ComposeOptions {
  contractorId: string;
  audience: NoteAudience;
  /** The company name, for the dialog title. */
  contractorName: string;
  /** Who is writing: a contractor contact sees "Message <org>", staff see the section name. */
  viewerSide: "org" | "contractor";
  orgName: string;
  endpoint?: string;
  onSent: (note: NoteJson, notified: string[]) => void;
  /** Replying to a note: the title names its author, who is ticked once the picker loads. */
  replyTo?: { author: string };
}

/** Name match that ignores order, commas and case ("Smith, Pat" = "Pat Smith"). */
export function sameName(a: string, b: string): boolean {
  const key = (s: string) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .sort()
      .join(" ");
  return !!key(a) && key(a) === key(b);
}

/** The "+ Note" dialog: text, the grouped picker, Send. */
export function openNoteComposer(o: ComposeOptions): void {
  ensureNotesStyles();
  const internal = o.audience === "internal";
  const title = o.replyTo
    ? `Reply to ${o.replyTo.author}`
    : o.viewerSide === "contractor"
      ? `Message ${o.orgName}`
      : internal
        ? `Internal note about ${o.contractorName}`
        : `Message ${o.contractorName}`;
  const overlay = document.createElement("div");
  overlay.className = "cnOverlay";
  overlay.innerHTML = `
  <div class="cnDialog" role="dialog" aria-modal="true" aria-labelledby="cnDialogTitle">
    <div class="cnDialogHead" id="cnDialogTitle">${esc(title)}</div>
    <div class="cnDialogBody">
      ${o.viewerSide === "org" ? bannerHtml(o.audience) : ""}
      <label class="cnLabel" for="cnTextInput">Note</label>
      <textarea id="cnTextInput" class="cnText" rows="4"></textarea>
      <div class="cnShareRow">${SHARE_ICON}<span>Share to</span><span class="cnShareTags"></span><input type="search" class="cnShareSearch" placeholder="Search people" aria-label="Search people"></div>
      <label class="cnLabel"><span>${o.audience === "vendor" ? "Pick at least one person. Everyone with access can read the note; only the people you select are notified." : "Optional. Everyone with access can read the note; only the people you select are notified."}</span></label>
      <div class="cnPickerSlot"></div>
      <div class="cnError"></div>
    </div>
    <div class="cnDialogFoot">
      <button type="button" class="cnBtn cnBtnGhost cnCancel">Cancel</button>
      <button type="button" class="cnBtn cnSend" disabled>Send</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  const text = overlay.querySelector<HTMLTextAreaElement>(".cnText")!;
  const send = overlay.querySelector<HTMLButtonElement>(".cnSend")!;
  const error = overlay.querySelector<HTMLElement>(".cnError")!;
  const close = () => overlay.remove();
  // Correspondence is a message to someone: it needs at least one person ticked. An internal note
  // may be left unsent (a note to the file).
  let picker: PickerHandle | null = null;
  const shareTags = overlay.querySelector<HTMLElement>(".cnShareTags")!;
  const shareSearch = overlay.querySelector<HTMLInputElement>(".cnShareSearch")!;
  const sync = () => {
    if (picker) shareTags.innerHTML = shareTagsHtml(picker.el);
    const needsPeople = o.audience === "vendor";
    send.disabled =
      !text.value.trim() || (needsPeople && (!picker || picker.selected().length === 0));
  };
  picker = createRecipientPicker({
    contractorId: o.contractorId,
    audience: o.audience,
    endpoint: o.endpoint,
    onChange: sync,
    hideSearch: true,
  });
  overlay.querySelector(".cnPickerSlot")!.appendChild(picker.el);
  // Share to is the search box: typing filters the list below; the picked
  // people show as tags in front of it.
  shareSearch.addEventListener("input", () => picker?.filter(shareSearch.value));
  shareSearch.addEventListener("keydown", (ev) => ev.stopPropagation());
  overlay.querySelector(".cnShareRow")!.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".cnTagRemove");
    if (btn && picker) {
      if (removeSharedTag(picker.el, btn.dataset.value || "")) sync();
      return;
    }
    shareSearch.focus();
  });
  picker
    .load()
    .then(() => {
      // A reply goes back to the note's author when they can be notified.
      if (o.replyTo && picker) {
        picker.el
          .querySelectorAll<HTMLInputElement>("input[data-name]:not(:disabled)")
          .forEach((i) => {
            if (sameName(i.dataset.name || "", o.replyTo!.author)) i.checked = true;
          });
      }
      sync();
    })
    .catch((e) => {
      error.textContent = e instanceof Error ? e.message : String(e);
    });
  text.addEventListener("input", sync);
  text.addEventListener("keydown", (ev) => ev.stopPropagation());
  overlay.querySelector(".cnCancel")!.addEventListener("click", close);
  // A text selection dragged out of the dialog ends with a click on the backdrop; close only when the press started there too.
  let pressedBackdrop = false;
  overlay.addEventListener("mousedown", (ev) => {
    pressedBackdrop = ev.target === overlay;
  });
  overlay.addEventListener("click", (ev) => {
    if (pressedBackdrop && ev.target === overlay) close();
  });
  send.addEventListener("click", async () => {
    error.textContent = "";
    send.disabled = true;
    try {
      const result = await postNote(
        {
          contractorId: o.contractorId,
          audience: o.audience,
          text: text.value,
          recipients: picker.selected(),
        },
        o.endpoint,
      );
      close();
      o.onSent(result.note, result.notified);
    } catch (e) {
      error.textContent = e instanceof Error ? e.message : String(e);
      sync();
    }
  });
  text.focus();
}

export function formatNoteTime(createdAt: number | null): string {
  if (createdAt == null || !isFinite(createdAt)) return "";
  return new Date(createdAt).toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
  });
}
