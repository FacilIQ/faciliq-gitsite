/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { ChevronDown, ListFilter, X } from "lucide-preact";

export interface FilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

const BODY_ID = "ap-filter-panel-body";

interface FilterPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chips: FilterChip[];
  onClearAll: () => void;
  controls?: ComponentChildren;
  children?: ComponentChildren;
}

/** The reports filter bar: Filters, applied chips, Clear all, and the right-hand controls. */
export function FilterPanel({
  open,
  onOpenChange,
  chips,
  onClearAll,
  controls,
  children,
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
                {chip.label}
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
        </div>
      ) : null}
    </section>
  );
}
