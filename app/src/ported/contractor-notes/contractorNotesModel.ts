// Contractor notes (docs/contractor-notes.md): the pure half, shared by the Contractor Notes
// endpoint (server), the Contractor Notes merge report (server + client) and the decision dialog
// (client). No Relate globals, so it is unit tested without a login.

/** Which section a note belongs to. Internal is staff-only; vendor is Vendor Correspondence. */
export type NoteAudience = "internal" | "vendor";

/** Which side of the relationship wrote or receives a note. */
export type NoteSide = "org" | "contractor";

export interface Recipient {
  /** Org users: the Personal Info record id (allUsersTopDown). Contacts: the Contractor Contacts entry id. */
  id: string;
  name: string;
  email: string;
  /** Unit head titles (org) or the contact's title. Several titles are joined with "; ". */
  title: string;
  side: NoteSide;
  /** Unused since 2026-11-02 (no top-level-admin fallback); kept so older payloads still parse. */
  fallback?: boolean;
  /** Contractor side: the Vendor/Contractor Info primary contact. Locked on a rejection note. */
  primary?: boolean;
}

export interface RecipientGroup {
  /** The org's business name, or the contractor company name. */
  label: string;
  side: NoteSide;
  people: Recipient[];
  /** Org side only: true when the list is the top-level-admin fallback. */
  fallback?: boolean;
}

export interface RecipientGroups {
  org: RecipientGroup;
  contractor: RecipientGroup;
}

export const DECISION_LABEL: Record<string, string> = {
  approved: "Approved",
  // "Not Approved", as the vendor statuses say it.
  rejected: "Not Approved",
};

export function decisionLabel(decision: string | null | undefined): string {
  return (
    DECISION_LABEL[
      String(decision || "")
        .trim()
        .toLowerCase()
    ] || ""
  );
}

function clean(s: unknown): string {
  return String(s == null ? "" : s)
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * One row per person. An org user flagged on several profiles that tie to the same contractor
 * arrives once per profile; they are listed once with every applicable title. Keyed on id, then
 * on email for rows with no id (email-only contractor contacts).
 */
export function mergeRecipients(rows: Recipient[]): Recipient[] {
  const byKey = new Map<string, Recipient>();
  for (const row of rows) {
    const id = clean(row.id);
    const email = clean(row.email).toLowerCase();
    const key = id ? `id:${id}` : email ? `email:${email}` : "";
    if (!key) continue;
    const titles = clean(row.title)
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean);
    const have = byKey.get(key);
    if (!have) {
      byKey.set(key, {
        ...row,
        id,
        email: clean(row.email),
        name: clean(row.name) || clean(row.email),
        title: titles.join("; "),
      });
      continue;
    }
    const merged = have.title ? have.title.split("; ").filter(Boolean) : [];
    for (const t of titles) if (merged.indexOf(t) === -1) merged.push(t);
    have.title = merged.join("; ");
    if (!have.email && row.email) have.email = clean(row.email);
    if (!have.name && row.name) have.name = clean(row.name);
    if (have.fallback && !row.fallback) have.fallback = false;
    if (row.primary) have.primary = true;
  }
  // The primary contact first, then by name.
  return Array.from(byKey.values()).sort(
    (a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0) || a.name.localeCompare(b.name),
  );
}

/** The Notified column: unique names, "; " separated, in the order given. */
export function formatNotified(names: string[]): string {
  const out: string[] = [];
  for (const n of names) {
    const name = clean(n);
    if (name && out.indexOf(name) === -1) out.push(name);
  }
  return out.join("; ");
}

/** A person's display line in the picker: "Name — Title" when there is a title. */
export function recipientLine(r: Recipient): string {
  return r.title ? `${r.name} — ${r.title}` : r.name;
}

export const NOTE_MAX_LENGTH = 8000;
export const RECIPIENT_MAX = 50;

/** Trim and bound a note body. Returns the problem, or null when it can be stored. */
export function validateNoteText(text: string): { text: string; error: string | null } {
  const t = String(text || "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!t) return { text: t, error: "Write a note before sending." };
  if (t.length > NOTE_MAX_LENGTH) return { text: t, error: "That note is too long." };
  return { text: t, error: null };
}

/** Parse the picker's selected ids: "org:<id>" and "contractor:<id>". */
export function splitSelection(ids: string[]): { org: string[]; contractor: string[] } {
  const out = { org: [] as string[], contractor: [] as string[] };
  for (const raw of ids.slice(0, RECIPIENT_MAX)) {
    const s = clean(raw);
    if (s.indexOf("org:") === 0) out.org.push(s.slice(4));
    else if (s.indexOf("contractor:") === 0) out.contractor.push(s.slice(11));
  }
  return out;
}

/**
 * Who a rejection reaches when the approver picked none of the contractor's contacts (the Home 2.0
 * Pending widget, or a card with no picker): the primary contact, else every contact on file.
 */
export function defaultRejectionPeople(people: Recipient[]): Recipient[] {
  const primary = people.filter((p) => p.side === "contractor" && p.primary);
  return primary.length ? primary : people.filter((p) => p.side === "contractor");
}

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
}

/**
 * Whether the Approve / Reject dialog may submit, and whether to say "Pick at least one contractor
 * contact". With no picker the server sends a rejection to the primary contact, else every contact.
 */
export function decisionDialogReady(s: DecisionDialogState): { ready: boolean; needContractor: boolean } {
  const contractorPicked = s.picked.some((v) => v.indexOf("contractor:") === 0);
  const needContractor = !s.approve && s.hasPicker && !contractorPicked;
  const shareWithoutPeople = s.share && s.hasPicker && s.picked.length === 0;
  const ready =
    s.signed && (s.approve || !!s.note.trim()) && !shareWithoutPeople && !needContractor;
  return { ready, needContractor: needContractor && s.pickerLoaded };
}
