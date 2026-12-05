/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { ChevronDown } from "lucide-preact";
import { filterCheckboxDropdownOptions } from "../lib/checkboxDropdown";

interface CheckboxDropdownProps {
  id: string;
  label: string;
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  placeholder: string;
  emptyMessage: string;
}

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function formatSelectedLabel(selected: string[], placeholder: string): string {
  if (selected.length === 0) return placeholder;
  if (selected.length === 1) return selected[0];
  return `${selected.length} selected`;
}

export function CheckboxDropdown({
  id,
  label,
  options,
  selected,
  onChange,
  placeholder,
  emptyMessage,
}: CheckboxDropdownProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [panelStyle, setPanelStyle] = useState<{ top: string; left: string; width: string } | null>(
    null,
  );

  const visibleOptions = useMemo(
    () => filterCheckboxDropdownOptions(options, query),
    [options, query],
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
  const searchId = `${id}-search`;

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
        {options.length > 0 ? (
          <input
            ref={searchRef}
            id={searchId}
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
        {options.length === 0 ? (
          <p class="ap-checkbox-dropdown__empty">{emptyMessage}</p>
        ) : visibleOptions.length === 0 ? (
          <p class="ap-checkbox-dropdown__empty">No matches</p>
        ) : (
          visibleOptions.map((option) => (
            <label key={option} class="ap-checkbox-dropdown__option" role="option">
              <input
                type="checkbox"
                checked={selected.includes(option)}
                onChange={() => onChange(toggleValue(selected, option))}
              />
              <span>{option}</span>
            </label>
          ))
        )}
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
          (selected.length > 0 ? " ap-checkbox-dropdown__trigger--active" : "")
        }
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-labelledby={`${id}-label`}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        <span class="ap-checkbox-dropdown__value">{formatSelectedLabel(selected, placeholder)}</span>
        <ChevronDown size={16} strokeWidth={2} aria-hidden={true} />
      </button>

      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
