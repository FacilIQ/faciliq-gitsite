/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { MessageSquareText, Users, X } from "lucide-preact";
import { fetchProjectNotes, postProjectNote } from "../lib/fetchPayload";
import {
  absoluteUrl,
  fetchNoteRecipients,
  noteShareLink,
  recipientKey,
  shareNoteByEmail,
} from "../lib/noteRecipients";
import {
  formatNoteTime,
  formatRecipients,
  noteCountLabel,
  noteSearchText,
  sortNotesOldestFirst,
} from "../lib/projectNotes";
import type { NoteRecipient, ProjectNote, ProjectTableRow } from "../types";
import { NoteShareField } from "./NoteShareField";

// GitSite port: the original dev-only preview people are not copied (preview is always off).
const PREVIEW_PEOPLE: NoteRecipient[] = [];

/** The list only needs a scrollbar once the dialog is as tall as it is allowed to get. */
function noteListScrolls(list: HTMLElement): boolean {
  const dialog = list.closest(".ap-notes-dialog");
  if (!(dialog instanceof HTMLElement)) return false;
  const maxHeight = Number.parseFloat(getComputedStyle(dialog).maxHeight);
  if (!Number.isFinite(maxHeight)) return false;
  return dialog.getBoundingClientRect().height >= maxHeight - 1;
}

interface ProjectNotesDialogProps {
  project: ProjectTableRow;
  onClose: () => void;
  onPosted?: (count: number, searchText: string) => void;
}

export function ProjectNotesDialog({ project, onClose, onPosted }: ProjectNotesDialogProps) {
  const embedded = project.internalNotes;
  const [notes, setNotes] = useState<ProjectNote[] | null>(
    embedded ? sortNotesOldestFirst(embedded) : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [scrolls, setScrolls] = useState(false);
  const [people, setPeople] = useState<NoteRecipient[] | null>(null);
  const [chosen, setChosen] = useState<NoteRecipient[]>([]);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const scrollingRef = useRef(false);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // GitSite port: no mock data here, so the dev-only preview path is off.
  const preview = false as boolean;
  const context = [project.propertyName, project.description]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" — ");
  const viewUrl = project.viewUrl?.trim();
  const count = notes?.length ?? project.internalNoteCount ?? 0;
  const canSend = notes != null && !sending && draft.trim().length > 0;

  function addRecipient(person: NoteRecipient) {
    const key = recipientKey(person);
    setChosen((current) =>
      current.some((other) => recipientKey(other) === key) ? current : [...current, person],
    );
  }

  function removeRecipient(person: NoteRecipient) {
    const key = recipientKey(person);
    setChosen((current) => current.filter((other) => recipientKey(other) !== key));
  }

  function shareWithAll(all: boolean) {
    if (!all || !people) {
      setChosen([]);
      return;
    }
    setChosen((current) => {
      const keys = new Set(current.map(recipientKey));
      return [...current, ...people.filter((person) => !keys.has(recipientKey(person)))];
    });
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (preview) {
      setPeople(PREVIEW_PEOPLE);
      return;
    }
    const controller = new AbortController();
    setPeopleError(null);
    fetchNoteRecipients(project.propertyId, project.id, controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setPeople(loaded);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setPeopleError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => controller.abort();
  }, [preview, project.id, project.propertyId]);

  useEffect(() => {
    if (embedded) return;
    const controller = new AbortController();
    fetchProjectNotes(
      { propertyId: project.propertyId, entryId: project.id, source: project.source },
      controller.signal,
    )
      .then((loaded) => {
        if (!controller.signal.aborted) setNotes(sortNotesOldestFirst(loaded));
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => controller.abort();
  }, [embedded, project.id, project.propertyId, project.source]);

  useEffect(() => {
    if (notes != null) inputRef.current?.focus();
  }, [notes]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (noteListScrolls(list)) scrollingRef.current = true;
    if (scrollingRef.current) {
      setScrolls(true);
      list.scrollTop = list.scrollHeight;
    }
  }, [notes]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !addedId) return;
    const pinUntil = performance.now() + 350;
    let frame = 0;
    const pin = () => {
      if (!scrollingRef.current && noteListScrolls(list)) {
        scrollingRef.current = true;
        setScrolls(true);
      }
      if (scrollingRef.current) list.scrollTop = list.scrollHeight;
      if (performance.now() < pinUntil) frame = requestAnimationFrame(pin);
    };
    frame = requestAnimationFrame(pin);
    return () => cancelAnimationFrame(frame);
  }, [addedId]);

  async function sendNote() {
    const text = draft.trim();
    if (!text || sending || notes == null) return;
    const shareWith = chosen;
    setSending(true);
    setSendError(null);
    const names = shareWith.map((person) => person.fullName);
    try {
      const saved: ProjectNote = preview
        ? { id: "", text, author: "You", createdAt: Date.now(), recipients: names.join("; ") }
        : await postProjectNote({
            propertyId: project.propertyId,
            entryId: project.id,
            source: project.source,
            text,
            recipients: names,
          });
      const created =
        saved.id && !notes.some((note) => note.id === saved.id)
          ? saved
          : { ...saved, id: `local-${Date.now()}-${notes.length}` };
      const next = sortNotesOldestFirst([...notes, created]);
      setNotes(next);
      setAddedId(created.id);
      setDraft("");
      onPosted?.(next.length, noteSearchText(next));

      const noteUrl = noteShareLink(viewUrl, saved.viewUrl);
      if (shareWith.length > 0 && !preview) {
        try {
          if (!noteUrl) throw new Error("The note has no link to share.");
          await shareNoteByEmail({
            project,
            noteText: text,
            author: saved.author,
            noteUrl: absoluteUrl(noteUrl, window.location.origin),
            people: shareWith,
          });
        } catch (caught) {
          const reason = caught instanceof Error ? caught.message : String(caught);
          setSendError(
            `The note was saved, but the email to ${names.join("; ")} did not send. ${reason}`,
          );
        }
      }
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  return createPortal(
    <div
      class="ap-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        class="ap-dialog ap-notes-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ap-notes-dialog-title"
      >
        <div class="ap-notes-dialog__header">
          <span class="ap-dialog__icon">
            <MessageSquareText size={16} strokeWidth={2} aria-hidden={true} />
          </span>
          <div class="ap-notes-dialog__heading">
            <h3 id="ap-notes-dialog-title" class="ap-dialog__title">
              Internal notes · {project.ticketNumber}
            </h3>
            {context ? (
              <p class="ap-dialog__text ap-notes-dialog__context" title={context}>
                {context}
              </p>
            ) : null}
          </div>
          <button type="button" class="ap-notes-dialog__close" aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={2} aria-hidden={true} />
          </button>
        </div>

        <p class="ap-notes-dialog__count">{noteCountLabel(count)}</p>

        <div class="ap-notes-dialog__stage">
          {error ? (
            <p class="ap-notes-dialog__status ap-notes-dialog__status--error">{error}</p>
          ) : notes == null ? (
            <p class="ap-notes-dialog__status">Loading...</p>
          ) : notes.length === 0 ? (
            <p class="ap-notes-dialog__status">No notes yet.</p>
          ) : (
            <ol
              class={"ap-notes-dialog__list" + (scrolls ? " ap-notes-dialog__list--scroll" : "")}
              ref={listRef}
            >
              {notes.map((note, index) => (
                <li
                  key={note.id || index}
                  class={
                    "ap-note" +
                    (addedId && note.id === addedId
                      ? notes.length === 1
                        ? " ap-note--reveal"
                        : " ap-note--added"
                      : "")
                  }
                >
                  <div class="ap-note__inner">
                    <div class="ap-note__meta">
                      <span class="ap-note__author">{note.author || "Unknown"}</span>
                      {note.createdAt != null ? (
                        <time
                          class="ap-note__time"
                          dateTime={new Date(note.createdAt).toISOString()}
                        >
                          {formatNoteTime(note.createdAt)}
                        </time>
                      ) : null}
                    </div>
                    <p class="ap-note__text">{note.text}</p>
                    {note.recipients ? (
                      <p
                        class="ap-note__shared"
                        title={`Shared with ${formatRecipients(note.recipients)}`}
                      >
                        <Users size={12} strokeWidth={2} aria-hidden={true} />
                        <span>Shared with {formatRecipients(note.recipients)}</span>
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <NoteShareField
          people={people}
          error={peopleError}
          chosen={chosen}
          onAdd={addRecipient}
          onRemove={removeRecipient}
          onShareAll={shareWithAll}
          supervisor={project.supervisor}
          disabled={notes == null || sending}
        />

        <form
          class="ap-notes-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void sendNote();
          }}
        >
          <textarea
            ref={inputRef}
            class="ap-notes-composer__input"
            rows={2}
            placeholder="Write an internal note"
            aria-label="Internal note"
            value={draft}
            disabled={notes == null || sending}
            onInput={(event) => setDraft((event.currentTarget as HTMLTextAreaElement).value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void sendNote();
              }
            }}
          />
          <button type="submit" class="ap-notes-composer__send" disabled={!canSend}>
            {sending ? "Sending..." : "Send"}
          </button>
        </form>
        {sendError ? <p class="ap-notes-composer__error">{sendError}</p> : null}
      </div>
    </div>,
    document.body,
  );
}
