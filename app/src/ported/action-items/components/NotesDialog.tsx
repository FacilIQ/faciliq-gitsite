/** @jsxImportSource preact */
// Internal notes popup for one action item: every note, View All (the item's page, where the
// Internal Notes section lives), and Close.
import { useEffect, useRef } from "preact/hooks";
import { ExternalLink, X } from "lucide-preact";
import type { ActionItem } from "../types";
import { formatDateTime } from "../lib/actionItemsView";
import { itemLink } from "../lib/spaLinks";
import { BASENAME } from "../../../lib/base";

interface NotesDialogProps {
  item: ActionItem;
  onClose: () => void;
}

export function NotesDialog({ item, onClose }: NotesDialogProps) {
  // GitSite port: "View All" opens the entry in a new tab (SPA route when the ids are known, else the classic page).
  const link = itemLink(item.url);
  const viewAll = link ? (link.spa ? BASENAME + link.href : link.href) : "";
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // A text selection dragged out of the panel ends with a click on the backdrop; close only when the press started there too.
  const backdropPressed = useRef(false);
  const titleId = "air-notes-title";

  useEffect(() => {
    // Focus moves into the dialog, and back to the View Notes button on close.
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      // Keep Tab inside the dialog while it is open.
      if (event.key === "Tab" && panelRef.current) {
        const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus?.();
    };
  }, []);

  const count = item.notes.length;

  return (
    <div
      class="air-modal"
      onMouseDown={(event) => (backdropPressed.current = event.target === event.currentTarget)}
      onClick={(event) => backdropPressed.current && event.target === event.currentTarget && onClose()}
    >
      <div class="air-modal__panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header class="air-modal__head">
          <div>
            <h2 class="air-modal__title" id={titleId}>
              Internal notes · {item.ticket}
            </h2>
            <p class="air-modal__sub">
              {count} {count === 1 ? "note" : "notes"}
              {item.title ? ` · ${item.title}` : ""}
            </p>
          </div>
          <button type="button" class="air-modal__x" aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={2} />
          </button>
        </header>

        <div class="air-modal__body">
          {count === 0 ? (
            <p class="air-modal__empty">No internal notes yet.</p>
          ) : (
            <ol class="air-notes">
              {item.notes.map((note, index) => (
                <li key={`${note.createdAt}-${index}`} class="air-note">
                  <div class="air-note__meta">
                    <span class="air-note__author">{note.author || "Unknown"}</span>
                    <span>{formatDateTime(note.createdAt)}</span>
                  </div>
                  <p class="air-note__text">{note.text}</p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <footer class="air-modal__foot">
          {viewAll ? (
            <a class="air-btn air-btn--primary" href={viewAll} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} strokeWidth={2} aria-hidden={true} />
              View All
            </a>
          ) : (
            <button type="button" class="air-btn air-btn--primary" disabled title="This item has no page">
              View All
            </button>
          )}
          <button type="button" class="air-btn" ref={closeRef} onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
