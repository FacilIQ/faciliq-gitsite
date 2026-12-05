import type { ProjectNote, ProjectSource } from "../types";

/** Matches the project's Internal Notes panel. Notes without a timestamp sink to the bottom. */
export function sortNotesNewestFirst(notes: ProjectNote[]): ProjectNote[] {
  return notes.slice().sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** Chat order for the notes dialog: oldest at the top, newest at the bottom. */
export function sortNotesOldestFirst(notes: ProjectNote[]): ProjectNote[] {
  return sortNotesNewestFirst(notes).reverse();
}

export type NoteSearchOverride = { count: number; searchText: string };

type NoteSearchRow = {
  id?: string;
  internalNoteCount?: number;
  internalNoteSearch?: string;
};

/**
 * A note sent from the dialog replaces that row's count and search text.
 * An unchanged override keeps the same row. An empty map keeps the same array.
 */
export function applyNoteSearchOverrides<T extends NoteSearchRow | null | undefined>(
  rows: T[],
  overrides: ReadonlyMap<string, NoteSearchOverride>,
): T[] {
  if (overrides.size === 0) return rows;
  return rows.map((row) => {
    if (row == null || !row.id) return row;
    const override = overrides.get(row.id);
    if (!override) return row;
    if (override.count === row.internalNoteCount && override.searchText === (row.internalNoteSearch ?? "")) {
      return row;
    }
    return { ...row, internalNoteCount: override.count, internalNoteSearch: override.searchText };
  });
}

/** Plain note text plus author, for the report search box. Share-to names are left out. */
export function noteSearchText(notes: Array<Pick<ProjectNote, "text" | "author">>): string {
  return notes
    .map((note) => {
      const text = note.text.trim();
      if (!text) return "";
      const author = note.author.trim();
      return author ? `${text} ${author}` : text;
    })
    .filter(Boolean)
    .join("\n");
}

export function formatNoteTime(createdAt: number | null, timeZone?: string): string {
  if (createdAt == null || !isFinite(createdAt)) return "";
  return new Date(createdAt).toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

/**
 * People in the Recipients field, separated by "; ".
 * Names are "Last, First", and older notes join those with commas too, so a comma-only
 * list is read as pairs: "Admin, Test, Staff, Pat" is Admin, Test and Staff, Pat.
 */
export function formatRecipients(recipients: string): string {
  const trimmed = recipients.trim();
  if (!trimmed) return "";
  if (trimmed.includes(";")) {
    return trimmed
      .split(";")
      .map((name) => name.trim())
      .filter(Boolean)
      .join("; ");
  }
  const parts = trimmed
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const people: string[] = [];
  for (let index = 0; index < parts.length; index += 2) {
    const rest = parts[index + 1];
    people.push(rest ? `${parts[index]}, ${rest}` : parts[index]);
  }
  return people.join("; ");
}

export function noteCountLabel(count: number): string {
  return count === 1 ? "1 note" : `${count} notes`;
}

export function projectNotesUrl(input: { propertyId: string; entryId: string; source: ProjectSource }, endpoint = "/b/projectsSearch"): string {
  const joiner = endpoint.includes("?") ? "&" : "?";
  const query = [
    ["action", "projectNotes"],
    ["propertyId", input.propertyId],
    ["entryId", input.entryId],
    ["source", input.source],
  ]
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  return `${endpoint}${joiner}${query}`;
}

export function parseCreatedProjectNote(payload: unknown): ProjectNote {
  if (!payload || typeof payload !== "object") throw new Error("Invalid notes payload.");
  const error = (payload as { error?: unknown }).error;
  if (typeof error === "string" && error.trim()) throw new Error(error.trim());
  const notes = parseProjectNotes({ notes: [(payload as { note?: unknown }).note], error: null });
  const created = notes[0];
  if (!created) throw new Error("The note was not saved.");
  return created;
}

export function parseProjectNotes(payload: unknown): ProjectNote[] {
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { notes?: unknown }).notes)) {
    throw new Error("Invalid notes payload.");
  }
  const error = (payload as { error?: unknown }).error;
  if (typeof error === "string" && error.trim()) throw new Error(error.trim());
  return (payload as { notes: unknown[] }).notes.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const note = item as {
      id?: unknown;
      text?: unknown;
      author?: unknown;
      createdAt?: unknown;
      recipients?: unknown;
      viewUrl?: unknown;
    };
    if (typeof note.text !== "string" || !note.text.trim()) return [];
    return [
      {
        id: typeof note.id === "string" ? note.id : "",
        text: note.text,
        author: typeof note.author === "string" ? note.author : "",
        createdAt: typeof note.createdAt === "number" && isFinite(note.createdAt) ? note.createdAt : null,
        recipients: typeof note.recipients === "string" ? note.recipients.trim() : "",
        viewUrl: typeof note.viewUrl === "string" && note.viewUrl ? note.viewUrl : null,
      },
    ];
  });
}
