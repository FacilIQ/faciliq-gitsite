/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Ban, ChevronDown } from "lucide-preact";
import { filterCheckboxOptions, formatSelectedLabel, toggleExcluded, toggleIncluded } from "../lib/checkboxDropdown";

export type CheckboxOption =
  | string
  | {
      value: string;
      label: string;
      indent?: number;
    };

interface CheckboxDropdownProps {
  id: string;
  label: string;
  options: CheckboxOption[];
  selected: string[];
  /** Values a row must not have. A value is never in both lists. */
  excluded: string[];
  onChange: (selected: string[], excluded: string[]) => void;
  placeholder: string;
  emptyMessage: string;
  /** Options are built from rows that are still arriving, so an empty or short list is not final. */
  loading?: boolean;
  /** Called each time the list opens, for lists that need rows the page has not loaded yet. */
  onOpen?: () => void;
}

function normalizeOptions(options: CheckboxOption[]): Array<{ value: string; label: string; indent: number }> {
  return options.map((option) =>
    typeof option === "string"
      ? { value: option, label: option, indent: 0 }
      : { value: option.value, label: option.label, indent: option.indent ?? 0 },
  );
}

export function CheckboxDropdown({
  id,
  label,
  options,
  selected,
  excluded,
  onChange,
  placeholder,
  emptyMessage,
  loading = false,
  onOpen,
}: CheckboxDropdownProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) onOpen?.();
  }, [open]);
  const [query, setQuery] = useState("");
  const [panelStyle, setPanelStyle] = useState<{ top: string; left: string; width: string } | null>(
    null,
  );
  const normalized = useMemo(() => normalizeOptions(options), [options]);
  const visibleOptions = useMemo(
    () => filterCheckboxOptions(normalized, query),
    [normalized, query],
  );

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPanelStyle(null);
      return;
    }

    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      setPanelStyle({
        top: `${rect.bottom + 4}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const panelReady = Boolean(panelStyle);
  useEffect(() => {
    if (open && panelReady) searchRef.current?.focus();
  }, [open, panelReady]);

  useEffect(() => {
    if (!open) return;

    function isInsideDropdown(target: Node | null): boolean {
      if (!target) return false;
      return (
        triggerRef.current?.contains(target) === true ||
        panelRef.current?.contains(target) === true
      );
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!isInsideDropdown(event.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const panelId = `${id}-panel`;

  const panel =
    open && panelStyle ? (
      <div
        ref={panelRef}
        id={panelId}
        class="ap-checkbox-dropdown__panel ap-checkbox-dropdown__panel--portal"
        role="listbox"
        aria-multiselectable="true"
        aria-labelledby={`${id}-label`}
        style={{
          position: "fixed",
          top: panelStyle.top,
          left: panelStyle.left,
          width: panelStyle.width,
        }}
      >
        {normalized.length > 0 ? (
          <input
            ref={searchRef}
            id={`${id}-search`}
            class="ap-checkbox-dropdown__search"
            type="search"
            value={query}
            placeholder={`Filter ${label.toLowerCase()}…`}
            aria-label={`Filter ${label}`}
            autocomplete="off"
            onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
          />
        ) : null}
        {normalized.length === 0 ? (
          <p class="ap-checkbox-dropdown__empty" role="status">
            {loading ? "Loading…" : emptyMessage}
          </p>
        ) : visibleOptions.length === 0 ? (
          <p class="ap-checkbox-dropdown__empty">{loading ? "No matches yet. Still loading…" : "No matches"}</p>
        ) : (
          visibleOptions.map((option) => {
            const isExcluded = excluded.includes(option.value);
            return (
              <div
                key={option.value}
                class={"ap-checkbox-dropdown__option" + (isExcluded ? " ap-checkbox-dropdown__option--excluded" : "")}
                role="option"
                aria-selected={selected.includes(option.value) || isExcluded}
                style={option.indent > 0 ? { paddingLeft: `${10 + option.indent * 14}px` } : undefined}
              >
                <label class="ap-checkbox-dropdown__include">
                  <input
                    type="checkbox"
                    checked={selected.includes(option.value)}
                    onChange={() => {
                      const next = toggleIncluded({ selected, excluded }, option.value);
                      onChange(next.selected, next.excluded);
                    }}
                  />
                  <span>{option.label}</span>
                </label>
                <button
                  type="button"
                  class="ap-checkbox-dropdown__exclude"
                  aria-pressed={isExcluded}
                  aria-label={`${isExcluded ? "Stop excluding" : "Exclude"} ${option.label}`}
                  title={isExcluded ? "Excluded. Click to stop excluding" : "Exclude"}
                  onClick={() => {
                    const next = toggleExcluded({ selected, excluded }, option.value);
                    onChange(next.selected, next.excluded);
                  }}
                >
                  <Ban size={14} strokeWidth={2} aria-hidden={true} />
                  {isExcluded ? <span>Excluded</span> : null}
                </button>
              </div>
            );
          })
        )}
        {loading && normalized.length > 0 ? (
          <p class="ap-checkbox-dropdown__empty" role="status">
            Still loading more…
          </p>
        ) : null}
      </div>
    ) : null;

  return (
    <div class="ap-checkbox-dropdown">
      <label class="ap-filters-popover__label" id={`${id}-label`}>
        {label}
      </label>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        class={
          "ap-checkbox-dropdown__trigger" +
          (selected.length > 0 || excluded.length > 0 ? " ap-checkbox-dropdown__trigger--active" : "")
        }
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-labelledby={`${id}-label`}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        <span class="ap-checkbox-dropdown__value">
          {formatSelectedLabel({ selected, excluded }, placeholder, normalized)}
        </span>
        <ChevronDown size={16} strokeWidth={2} aria-hidden={true} />
      </button>

      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
