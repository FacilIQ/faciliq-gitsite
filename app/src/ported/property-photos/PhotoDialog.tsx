/** @jsxImportSource preact */
// One photo full size, with its source, type, date and file, and a link to the
// record it was attached to. Same shape as the Action Items notes dialog.
import { useEffect, useRef } from "preact/hooks";
import { ExternalLink, X } from "lucide-preact";
import { KIND_LABEL } from "./view";
import type { PhotoRow } from "./types";

export function PhotoDialog({ row, onClose }: { row: PhotoRow; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // A drag that ends on the backdrop is not a click on it; close only when the press started there too.
  const backdropPressed = useRef(false);
  const titleId = "pp-dialog-title";

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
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

  return (
    <div
      class="pp-modal"
      onMouseDown={(event) => (backdropPressed.current = event.target === event.currentTarget)}
      onClick={(event) => backdropPressed.current && event.target === event.currentTarget && onClose()}
    >
      <div class="pp-modal__panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header class="pp-modal__head">
          <div>
            <h2 class="pp-modal__title" id={titleId}>
              {row.sourceLabel}
            </h2>
            <p class="pp-modal__sub">{row.fileName}</p>
          </div>
          <button type="button" class="pp-modal__x" aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={2} aria-hidden={true} />
          </button>
        </header>

        <div class="pp-modal__body">
          <img class="pp-modal__img" src={row.url} alt={row.fileName || row.sourceLabel} />
          <dl class="pp-meta">
            <div>
              <dt>Source type</dt>
              <dd>{KIND_LABEL[row.kind]}</dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{row.photoType || "Not classified"}</dd>
            </div>
            <div>
              <dt>Date attached</dt>
              <dd>{row.date}</dd>
            </div>
          </dl>
        </div>

        <footer class="pp-modal__foot">
          {row.sourceUrl ? (
            <a class="pp-btn pp-btn--primary" href={row.sourceUrl}>
              <ExternalLink size={16} strokeWidth={2} aria-hidden={true} />
              Open {KIND_LABEL[row.kind]}
            </a>
          ) : null}
          <button type="button" class="pp-btn" ref={closeRef} onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
