/** @jsxImportSource preact */
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Users, X } from "lucide-preact";
import { filterNoteRecipients, recipientKey } from "../lib/noteRecipients";
import type { NoteRecipient } from "../types";

const LISTBOX_ID = "ap-notes-share-options";
/** Must match `.ap-notes-share-field__input` min-width. */
const INPUT_MIN_WIDTH = 80;
/** Must match `.ap-notes-share-more` max-width. */
const MORE_TOOLTIP_MAX_WIDTH = 280;

interface NoteShareFieldProps {
  people: NoteRecipient[] | null;
  error: string | null;
  /** In the order they were picked; the dialog keeps them for as long as it stays open. */
  chosen: NoteRecipient[];
  onAdd: (person: NoteRecipient) => void;
  onRemove: (person: NoteRecipient) => void;
  onShareAll: (all: boolean) => void;
  supervisor: string;
  disabled: boolean;
}

export function NoteShareField({
  people,
  error,
  chosen,
  onAdd,
  onRemove,
  onShareAll,
  supervisor,
  disabled,
}: NoteShareFieldProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const allRef = useRef<HTMLInputElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(chosen.length);
  const hidden = chosen.slice(fits);
  const moreRef = useRef<HTMLSpanElement>(null);
  /** Left offset of the "+N" chip while it is hovered. */
  const [moreAt, setMoreAt] = useState<number | null>(null);
  const chosenKeys = new Set(chosen.map(recipientKey));
  const everyone =
    people != null &&
    people.length > 0 &&
    people.every((person) => chosenKeys.has(recipientKey(person)));
  const some = !everyone && chosen.length > 0;
  const options = people
    ? filterNoteRecipients(
        people.filter((person) => !chosenKeys.has(recipientKey(person))),
        query,
      )
    : [];
  const activeIndex = Math.min(active, Math.max(options.length - 1, 0));
  const who = supervisor.trim();
  const placeholder =
    chosen.length > 0
      ? ""
      : who
        ? `Project supervisor (${who}) by default`
        : "Project supervisor by default";

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = some;
  }, [some]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    const measure = measureRef.current;
    if (!field || !measure) return;
    const fit = () => {
      const chips = [...measure.children] as HTMLElement[];
      const more = chips.pop();
      const label = field.querySelector<HTMLElement>(".ap-notes-share-field__label");
      const style = getComputedStyle(field);
      const gap = Number.parseFloat(style.columnGap) || 0;
      const room =
        field.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight) -
        (label?.offsetWidth ?? 0) -
        INPUT_MIN_WIDTH -
        gap;
      const moreWidth = (more?.offsetWidth ?? 0) + gap;
      let used = 0;
      let count = 0;
      for (let index = 0; index < chips.length; index++) {
        const next = used + chips[index].offsetWidth + gap;
        const last = index === chips.length - 1;
        if (next + (last ? 0 : moreWidth) > room) break;
        used = next;
        count = index + 1;
      }
      setFits(count);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(field);
    return () => observer.disconnect();
  }, [chosen]);

  useEffect(() => {
    const item = listRef.current?.children[activeIndex];
    if (item instanceof HTMLElement) item.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function renderChip(person: NoteRecipient, live: boolean) {
    return (
      <span
        key={recipientKey(person)}
        class="ap-notes-share-chip"
        title={live ? person.email : undefined}
      >
        <span class="ap-notes-share-chip__name">{person.fullName}</span>
        <button
          type="button"
          class="ap-notes-share-chip__remove"
          aria-label={`Remove ${person.fullName}`}
          tabIndex={live ? undefined : -1}
          disabled={disabled || !live}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onRemove(person);
            inputRef.current?.focus();
          }}
        >
          <X size={12} strokeWidth={2.5} aria-hidden={true} />
        </button>
      </span>
    );
  }

  function pick(person: NoteRecipient) {
    onAdd(person);
    setQuery("");
    setActive(0);
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setOpen(true);
        setActive(options.length ? (activeIndex + 1) % options.length : 0);
        return;
      case "ArrowUp":
        event.preventDefault();
        setOpen(true);
        setActive(options.length ? (activeIndex - 1 + options.length) % options.length : 0);
        return;
      case "Enter":
        event.preventDefault();
        if (open && options[activeIndex]) pick(options[activeIndex]);
        return;
      case "Backspace":
        if (!query && chosen.length > 0) onRemove(chosen[chosen.length - 1]);
        return;
      case "Escape":
        if (!open) return;
        event.stopPropagation();
        setOpen(false);
        return;
      case "Tab":
        setOpen(false);
        return;
    }
  }

  return (
    <div class="ap-notes-share-row">
      <div class="ap-notes-share-row__field" ref={rootRef}>
        <div
          ref={fieldRef}
          class={
            "ap-notes-share-field" +
            (open ? " ap-notes-share-field--open" : "") +
            (disabled ? " ap-notes-share-field--disabled" : "")
          }
          onMouseDown={(event) => {
            if (disabled || event.target === inputRef.current) return;
            event.preventDefault();
            inputRef.current?.focus();
            setOpen(true);
          }}
        >
          <span class="ap-notes-share-field__label">
            <Users size={14} strokeWidth={2} aria-hidden={true} />
            Share to
          </span>
          {chosen.slice(0, fits).map((person) => renderChip(person, true))}
          {hidden.length > 0 ? (
            <span
              ref={moreRef}
              class="ap-notes-share-chip ap-notes-share-chip--more"
              aria-label={`Also sharing with ${hidden.map((person) => person.fullName).join("; ")}`}
              onMouseEnter={() => {
                const left = moreRef.current?.offsetLeft ?? 0;
                const room = (rootRef.current?.clientWidth ?? 0) - MORE_TOOLTIP_MAX_WIDTH;
                setMoreAt(Math.max(0, Math.min(left, room)));
              }}
              onMouseLeave={() => setMoreAt(null)}
            >
              +{hidden.length}
            </span>
          ) : null}
          <input
            ref={inputRef}
            class="ap-notes-share-field__input"
            type="text"
            role="combobox"
            aria-label="Share to"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={LISTBOX_ID}
            aria-activedescendant={
              open && options[activeIndex] ? `${LISTBOX_ID}-${activeIndex}` : undefined
            }
            autoComplete="off"
            placeholder={placeholder}
            value={query}
            disabled={disabled}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onInput={(event) => {
              setQuery((event.currentTarget as HTMLInputElement).value);
              setActive(0);
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        {moreAt != null && hidden.length > 0 ? (
          <div class="ap-notes-share-more" style={{ left: `${moreAt}px` }} role="tooltip">
            <p class="ap-notes-share-more__title">Also sharing with</p>
            <ul class="ap-notes-share-more__list">
              {hidden.map((person) => (
                <li key={recipientKey(person)}>
                  <span class="ap-notes-share-more__name">{person.fullName}</span>
                  {person.title ? (
                    <span class="ap-notes-share-more__detail">{person.title}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div class="ap-notes-share-measure" ref={measureRef} aria-hidden={true}>
          {chosen.map((person) => renderChip(person, false))}
          <span class="ap-notes-share-chip ap-notes-share-chip--more">+{chosen.length}</span>
        </div>

        {open ? (
          <div class="ap-notes-share-menu">
            {error ? (
              <p class="ap-notes-share-menu__status ap-notes-share-menu__status--error">{error}</p>
            ) : people == null ? (
              <p class="ap-notes-share-menu__status">Loading...</p>
            ) : people.length === 0 ? (
              <p class="ap-notes-share-menu__status">
                No one on this property's Management list has an email.
              </p>
            ) : options.length === 0 ? (
              <p class="ap-notes-share-menu__status">
                {query.trim() ? "No matches." : "Everyone on the Management list is already added."}
              </p>
            ) : (
              <ul id={LISTBOX_ID} class="ap-notes-share-menu__list" role="listbox" ref={listRef}>
                {options.map((person, index) => (
                  <li
                    key={recipientKey(person)}
                    id={`${LISTBOX_ID}-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    class={
                      "ap-notes-share-menu__option" +
                      (index === activeIndex ? " ap-notes-share-menu__option--active" : "")
                    }
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => pick(person)}
                  >
                    <span class="ap-notes-share-menu__name">{person.fullName}</span>
                    <span class="ap-notes-share-menu__detail">
                      {[person.title, person.email].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      <label
        class={
          "ap-notes-share-all" +
          (disabled || !people?.length ? " ap-notes-share-all--disabled" : "")
        }
        title={
          people?.length
            ? `Share with all ${people.length} people on the Management list`
            : undefined
        }
      >
        <input
          ref={allRef}
          type="checkbox"
          checked={everyone}
          disabled={disabled || !people?.length}
          onChange={() => {
            setOpen(false);
            onShareAll(!everyone);
          }}
        />
        Share all
      </label>
    </div>
  );
}
