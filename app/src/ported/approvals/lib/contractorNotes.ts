// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/contractorNotesModel.ts and
// contractorNotesClient.ts: only what the contractor decision dialog uses (the recipient picker,
// its read-only GET, and the dialog's ready rule). The note composer and its POST are not part of
// the approvals pages and are left out. Styles live in ../styles.css (scoped).

/** Which section a note belongs to. Internal is staff-only; vendor is Vendor Correspondence. */
export type NoteAudience = "internal" | "vendor";

/** Which side of the relationship wrote or receives a note. */
export type NoteSide = "org" | "contractor";

export interface Recipient {
  id: string;
  name: string;
  email: string;
  /** Unit head titles (org) or the contact's title. */
  title: string;
  side: NoteSide;
  /** Unused; kept so older payloads still parse. */
  fallback?: boolean;
  /** Contractor side: the primary contact. Locked on a rejection note. */
  primary?: boolean;
}

export interface RecipientGroup {
  /** The org's business name, or the contractor company name. */
  label: string;
  side: NoteSide;
  people: Recipient[];
  fallback?: boolean;
}

export interface RecipientGroups {
  org: RecipientGroup;
  contractor: RecipientGroup;
}

export const NOTES_ENDPOINT = "/b/contractorNotes";

export interface DecisionDialogState {
  approve: boolean;
  signed: boolean;
  note: string;
  /** Share to is ticked. */
  share: boolean;
  /** The picker's selected ids ("org:<id>" / "contractor:<id>"). */
  picked: string[];
  /** A picker is showing (loading or loaded). False when the card has no contractor id or the picker failed. */
  hasPicker: boolean;
  pickerLoaded: boolean;
  /**
   * The loaded picker offers contractor contacts. False for a Records only contractor (never emailed):
   * a rejection then needs no contractor recipient. Omitted = true.
   */
  contractorAvailable?: boolean;
}

/**
 * Whether the Approve / Reject dialog may submit, and whether to say "Pick at least one contractor
 * contact". With no picker the server sends a rejection to the primary contact, else every contact.
 */
export function decisionDialogReady(s: DecisionDialogState): { ready: boolean; needContractor: boolean } {
  const contractorPicked = s.picked.some((v) => v.indexOf("contractor:") === 0);
  const noContractorSide = s.contractorAvailable === false;
  const needContractor = !s.approve && s.hasPicker && !noContractorSide && !contractorPicked;
  // A rejection always shares; with no contractor side it may reach nobody (the note is kept internally).
  const shareWithoutPeople = s.share && s.hasPicker && s.picked.length === 0 && !(noContractorSide && !s.approve);
  const ready =
    s.signed && (s.approve || !!s.note.trim()) && !shareWithoutPeople && !needContractor;
  return { ready, needContractor: needContractor && s.pickerLoaded };
}

export function esc(s: unknown): string {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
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

export interface PickerHandle {
  el: HTMLElement;
  /** Selected ids as "org:<id>" / "contractor:<id>". */
  selected(): string[];
  /** Fetch and draw the groups. Resolves once drawn; throws on a failed load. */
  load(): Promise<void>;
  /** Show only the people whose name or title contains q (ticked people always stay). */
  filter(q: string): void;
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
