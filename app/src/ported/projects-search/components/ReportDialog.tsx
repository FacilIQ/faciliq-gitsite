/** @jsxImportSource preact */
import type { JSX } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";

export interface ReportDialogConfig {
  icon: JSX.Element;
  title: string;
  description?: string | null;
  submitLabel: string;
  tone?: "primary" | "danger";
  /** Present for name prompts (Save as / Rename). */
  initialName?: string;
  /** Return an error message to keep the dialog open. */
  onSubmit: (name: string) => string | null | void | Promise<string | null | void>;
}

function keepFocusInside(event: KeyboardEvent, dialog: HTMLElement | null): void {
  if (!dialog) return;
  const focusable = Array.from(
    dialog.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])"),
  );
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !dialog.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

interface ReportDialogProps {
  config: ReportDialogConfig;
  onClose: () => void;
}

export function ReportDialog({ config, onClose }: ReportDialogProps) {
  const isNamePrompt = config.initialName !== undefined;
  const [name, setName] = useState(config.initialName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tone = config.tone ?? "primary";
  const dialogRef = useRef<HTMLFormElement>(null);
  // Read on first render, before the dialog's autofocus moves focus inside it.
  const openerRef = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);

  useEffect(() => {
    const opener = openerRef.current;
    const backdrop = dialogRef.current?.parentElement;
    const madeInert: HTMLElement[] = [];
    for (const child of Array.from(document.body.children)) {
      if (child === backdrop || !(child instanceof HTMLElement) || child.inert) continue;
      child.inert = true;
      madeInert.push(child);
    }
    return () => {
      for (const element of madeInert) element.inert = false;
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
      if (event.key === "Tab") keepFocusInside(event, dialogRef.current);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function submit() {
    if (isNamePrompt && !name.trim()) return;
    setBusy(true);
    setError(null);
    const result = await config.onSubmit(name.trim());
    setBusy(false);
    if (typeof result === "string" && result) {
      setError(result);
      return;
    }
    onClose();
  }

  return createPortal(
    <div
      class="ap-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form
        ref={dialogRef}
        class="ap-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ap-dialog-title"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <span class={"ap-dialog__icon" + (tone === "danger" ? " ap-dialog__icon--danger" : "")}>
          {config.icon}
        </span>
        <h3 id="ap-dialog-title" class="ap-dialog__title">
          {config.title}
        </h3>
        {config.description ? <p class="ap-dialog__text">{config.description}</p> : null}
        {isNamePrompt ? (
          <input
            autoFocus
            class="ap-dialog__input"
            placeholder="Report name"
            value={name}
            onInput={(event) => setName((event.currentTarget as HTMLInputElement).value)}
          />
        ) : null}
        {error ? <p class="ap-dialog__error">{error}</p> : null}
        <div class="ap-dialog__actions">
          <button type="button" class="ap-dialog__btn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            autoFocus={!isNamePrompt}
            class={"ap-dialog__btn ap-dialog__btn--" + tone}
            disabled={busy || (isNamePrompt && !name.trim())}
          >
            {config.submitLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
