/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { ChevronDown, ListFilter, X } from "lucide-preact";

export interface FilterChip {
  id: string;
  label: string;
  onRemove: () => void;
  /** Shown in place of `label`, e.g. a control that edits this filter in place. `label` still names the remove button. */
  content?: ComponentChildren;
}

const BODY_ID = "ap-filter-panel-body";

interface FilterPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chips: FilterChip[];
  onClearAll: () => void;
  controls?: ComponentChildren;
  children?: ComponentChildren;
  /**
   * Shows the Remember my filters switch, as the last line of the open filter area, when
   * `onRememberFiltersChange` is given.
   */
  rememberFilters?: boolean;
  onRememberFiltersChange?: (on: boolean) => void;
}

/** The reports filter bar: Filters, applied chips, Clear all, and the right-hand controls. */
export function FilterPanel({
  open,
  onOpenChange,
  chips,
  onClearAll,
  controls,
  children,
  rememberFilters = false,
  onRememberFiltersChange,
}: FilterPanelProps) {
  return (
    <section class={"ap-filter-panel" + (open ? " ap-filter-panel--open" : "")} aria-label="Filters">
      <div class="ap-filter-panel__bar">
        <button
          type="button"
          class={
            "ap-filter-bar__filters-btn ap-filter-panel__toggle" +
            (chips.length > 0 || open ? " ap-filter-bar__filters-btn--active" : "")
          }
          aria-expanded={open}
          aria-controls={BODY_ID}
          onClick={() => onOpenChange(!open)}
        >
          <ListFilter size={16} strokeWidth={2} aria-hidden={true} />
          Filters
          {chips.length > 0 ? <span class="ap-filter-bar__filters-badge">{chips.length}</span> : null}
          <ChevronDown
            size={16}
            strokeWidth={2}
            aria-hidden={true}
            class="ap-filter-panel__chevron"
          />
        </button>

        <div class="ap-filter-panel__chips">
          {chips.length === 0 ? (
            <span class="ap-filter-panel__empty">No filters applied</span>
          ) : (
            chips.map((chip) => (
              <span key={chip.id} class="ap-filter-chip">
                {chip.content ?? chip.label}
                <button
                  type="button"
                  class="ap-filter-chip__remove"
                  aria-label={`Remove ${chip.label}`}
                  onClick={chip.onRemove}
                >
                  <X size={14} strokeWidth={2} />
                </button>
              </span>
            ))
          )}
          {chips.length > 0 ? (
            <button type="button" class="ap-filter-bar__clear" onClick={onClearAll}>
              Clear all
            </button>
          ) : null}
        </div>

        <div class="ap-filter-panel__controls">{controls}</div>
      </div>

      {open && children ? (
        <div id={BODY_ID} class="ap-filters-inline">
          {children}
          {onRememberFiltersChange ? (
            <div class="ap-filters-inline__footer">
              <RememberFiltersToggle checked={rememberFilters} onChange={onRememberFiltersChange} />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** "Remember my filters": off by default; when on, the applied filters return on the next visit. */
export function RememberFiltersToggle({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label class="ap-remember-filters">
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={(event) => onChange((event.currentTarget as HTMLInputElement).checked)}
      />
      <span>Remember my filters</span>
    </label>
  );
}
