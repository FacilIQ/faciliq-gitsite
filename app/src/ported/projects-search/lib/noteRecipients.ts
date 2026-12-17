import type { NoteRecipient, ProjectTableRow } from "../types";

const NOTIFICATIONS_ENDPOINT = "/b/notifications";

/** One person can appear under several titles; the picker lists them once. */
export function recipientKey(person: NoteRecipient): string {
  return person.userId || person.email.toLowerCase();
}

/** The Management list the note's Share button uses. People without an email cannot be notified. */
export function parseNoteRecipients(payload: unknown): NoteRecipient[] {
  if (!Array.isArray(payload)) throw new Error("Could not load people to share with.");
  const seen = new Set<string>();
  const people: NoteRecipient[] = [];
  for (const item of payload) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { fullName?: unknown; email?: unknown; userId?: unknown; title?: unknown; canEmail?: unknown };
    const email = typeof raw.email === "string" ? raw.email.trim() : "";
    if (!email || raw.canEmail === false) continue;
    const person: NoteRecipient = {
      fullName: (typeof raw.fullName === "string" ? raw.fullName.trim() : "") || email,
      email,
      userId: typeof raw.userId === "string" ? raw.userId.trim() : "",
      title: typeof raw.title === "string" ? raw.title.trim() : "",
    };
    const key = recipientKey(person);
    if (seen.has(key)) continue;
    seen.add(key);
    people.push(person);
  }
  return people;
}

export function filterNoteRecipients(people: NoteRecipient[], query: string): NoteRecipient[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return people;
  return people.filter((person) =>
    [person.fullName, person.title, person.email].some((part) => part.toLowerCase().includes(needle)),
  );
}

/** The endpoint also lists the project's supervisor, who need not be on the property's Management list. */
export function recipientsUrl(propertyId: string, entryId: string): string {
  return (
    `${NOTIFICATIONS_ENDPOINT}?action=getManagementEmails&propertyId=${encodeURIComponent(propertyId)}` +
    (entryId ? `&entryId=${encodeURIComponent(entryId)}` : "")
  );
}

export async function fetchNoteRecipients(
  propertyId: string,
  entryId: string,
  signal?: AbortSignal,
): Promise<NoteRecipient[]> {
  const url = recipientsUrl(propertyId, entryId);
  const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" }, signal });
  const text = await response.text();
  if (!response.ok) throw new Error(`Could not load people to share with (${response.status}).`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim() || "[]");
  } catch {
    throw new Error("Could not load people to share with.");
  }
  return parseNoteRecipients(parsed);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Form body for `emailToViewNote`, the same email the note's Share button sends.
 * The endpoint runs `decodeURIComponent` on href, emails, userIds, noteContent and noteCreatedBy
 * after the servlet has already decoded them, so those are encoded once more here.
 * It pastes the record fields into the email HTML unescaped. recordNum and ticketNum also go in
 * the plain-text subject, where an entity would show literally, and are system-generated.
 */
export function shareNoteEmailBody(input: {
  project: ProjectTableRow;
  noteText: string;
  author: string;
  noteUrl: string;
  people: NoteRecipient[];
}): URLSearchParams {
  const { project } = input;
  const decodedTwice = (value: string) => encodeURIComponent(value);
  return new URLSearchParams({
    action: "emailToViewNote",
    href: decodedTwice(input.noteUrl),
    emails: decodedTwice(input.people.map((person) => person.email).join(" ")),
    userIds: decodedTwice(JSON.stringify(input.people.map((person) => person.userId).filter(Boolean))),
    unitId: project.propertyId,
    propertyId: project.propertyId,
    noteContent: decodedTwice(escapeHtml(input.noteText).replace(/\n/g, "<br>")),
    noteCreatedBy: decodedTwice(escapeHtml(input.author || "System User")),
    recType: "propertyProject",
    recordName: escapeHtml(project.propertyName),
    recordNum: project.propertyNumber,
    assetName: "",
    ticketNum: project.ticketNumber,
    ticketDesc: escapeHtml(project.description),
  });
}

/**
 * Where a shared note's View Note button goes: the project's Internal Notes section on the
 * property side (the project page scrolls to `#internalNotes`), or the note when the project has
 * no link.
 */
export function noteShareLink(projectUrl: string | null | undefined, noteUrl: string | null | undefined): string {
  if (projectUrl) return `${projectUrl.split("#")[0]}#internalNotes`;
  return noteUrl || "";
}

export function absoluteUrl(url: string, origin: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function shareNoteByEmail(input: Parameters<typeof shareNoteEmailBody>[0]): Promise<void> {
  const response = await fetch(NOTIFICATIONS_ENDPOINT, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: shareNoteEmailBody(input).toString(),
  });
  const text = (await response.text()).trim();
  if (!response.ok || text !== "Success") {
    throw new Error(`The share email did not send (${response.status}).`);
  }
}
