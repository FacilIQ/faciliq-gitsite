/** @jsxImportSource preact */
// Dropdowns styled and behaving like projects-search-preact CheckboxDropdown:
// a 40px trigger with a chevron, a panel with typeahead and checkbox rows.
import type { ComponentChildren } from "preact";
import { useMemo, useRef, useState } from "preact/hooks";
import { Check, ChevronDown } from "lucide-preact";
import { useDismiss } from "../lib/useDismiss";

interface Option<T> {
  value: T;
  label: string;
}

/** "Chen, David; Lopez, Maria +2 more". */
export function selectedSummary(labels: string[], placeholder: string): string {
  if (labels.length === 0) return placeholder;
  const shown = labels.slice(0, 2).join("; ");
  return labels.length > 2 ? `${shown} +${labels.length - 2} more` : shown;
}

function useDropdown() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useDismiss(open, rootRef, () => setOpen(false));
  return { rootRef, open, setOpen };
}

function Trigger({
  id,
  open,
  active,
  onClick,
  children,
}: {
  id: string;
  open: boolean;
  active: boolean;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button
      type="button"
      id={id}
      class={"air-dd__trigger" + (active ? " air-dd__trigger--active" : "")}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={`${id}-panel`}
      onClick={onClick}
    >
      {children}
      <ChevronDown size={16} strokeWidth={2} aria-hidden={true} />
    </button>
  );
}

export function MultiSelect<T extends string>({
  id,
  label,
  options,
  selected,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  options: Array<Option<T> | T>;
  selected: T[];
  onChange: (selected: T[]) => void;
  placeholder: string;
}) {
  const { rootRef, open, setOpen } = useDropdown();
  const [query, setQuery] = useState("");
  const normalized = useMemo(
    () => options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)) as Array<Option<T>>,
    [options],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? normalized.filter((o) => o.label.toLowerCase().includes(needle)) : normalized;
  }, [normalized, query]);
  const labelOf = (value: T) => normalized.find((o) => o.value === value)?.label ?? value;
  const toggle = (value: T) =>
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);

  return (
    <div class="air-dd" ref={rootRef}>
      <label class="air-field__label" id={`${id}-label`} for={id}>
        {label}
      </label>
      <Trigger
        id={id}
        open={open}
        active={selected.length > 0}
        onClick={() => {
          setOpen(!open);
          setQuery("");
        }}
      >
        <span class="air-dd__value">{selectedSummary(selected.map(labelOf), placeholder)}</span>
      </Trigger>
      {open ? (
        <div
          class="air-dd__panel"
          id={`${id}-panel`}
          role="listbox"
          aria-multiselectable="true"
          aria-labelledby={`${id}-label`}
        >
          {normalized.length > 6 ? (
            <input
              class="air-dd__search"
              type="search"
              value={query}
              placeholder={`Filter ${label.toLowerCase()}…`}
              aria-label={`Filter ${label}`}
              autoFocus
              onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
            />
          ) : null}
          {visible.length === 0 ? <p class="air-dd__empty">No matches</p> : null}
          {visible.map((option) => (
            <label
              key={option.value}
              class="air-dd__option"
              role="option"
              aria-selected={selected.includes(option.value)}
            >
              <input type="checkbox" checked={selected.includes(option.value)} onChange={() => toggle(option.value)} />
              <span>{option.label}</span>
            </label>
          ))}
          {selected.length ? (
            <button type="button" class="air-dd__clear" onClick={() => onChange([])}>
              Clear selection
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function SingleSelect<T extends string | number>({
  id,
  label,
  options,
  value,
  onChange,
  compact = false,
  highlight = false,
  placeholder,
}: {
  id: string;
  /** Omit for an inline control that sits beside its own text. */
  label?: string;
  options: Array<Option<T>>;
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  /** Tint the trigger like an applied filter. */
  highlight?: boolean;
  /** Shown when `value` is not one of the options (a cleared filter). */
  placeholder?: string;
}) {
  const { rootRef, open, setOpen } = useDropdown();
  const current = options.find((o) => o.value === value)?.label ?? placeholder ?? String(value);

  return (
    <div class={"air-dd" + (compact ? " air-dd--compact" : "")} ref={rootRef}>
      {label ? (
        <label class="air-field__label" id={`${id}-label`} for={id}>
          {label}
        </label>
      ) : null}
      <Trigger id={id} open={open} active={highlight} onClick={() => setOpen(!open)}>
        <span class="air-dd__value">{current}</span>
      </Trigger>
      {open ? (
        <div class="air-dd__panel" id={`${id}-panel`} role="listbox" aria-label={label ?? current}>
          {options.map((option) => (
            <button
              key={String(option.value)}
              type="button"
              class="air-dd__option air-dd__option--single"
              role="option"
              aria-selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              {option.value === value ? <Check size={16} strokeWidth={2} aria-hidden={true} /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
