/** @jsxImportSource preact */
// Bar + grouped fields, modelled on projects-search-preact ProjectFilterPanel.
import type { ComponentChildren } from "preact";
import { ChevronDown, ListFilter, X } from "lucide-preact";
import type { Filters } from "../types";
import { formatRange, resolveRange, type FilterChip } from "../lib/actionItemsView";
import { AGING_OPTIONS, CATEGORY_OPTIONS, DATE_BASIS_OPTIONS, RANGE_OPTIONS, STATUS_OPTIONS } from "../lib/filterOptions";
import { MultiSelect, SingleSelect } from "./Dropdown";
import { RememberFiltersToggle } from "../../table-preact";

export interface FilterChoices {
  people: string[];
  creators: string[];
  properties: string[];
}

interface FilterPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: Filters;
  onPatch: (patch: Partial<Filters>) => void;
  chips: FilterChip[];
  onClearAll: () => void;
  choices: FilterChoices;
  today: Date;
  controls: ComponentChildren;
  rememberFilters: boolean;
  onRememberFiltersChange: (on: boolean) => void;
}

const BODY_ID = "air-filter-body";

function Group({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <div class="air-filter-group" role="group" aria-label={title}>
      <h3 class="air-filter-group__title">{title}</h3>
      <div class="air-filter-group__fields">{children}</div>
    </div>
  );
}

function DateInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label class="air-date-field">
      <span>{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onInput={(event) => onChange((event.currentTarget as HTMLInputElement).value)}
      />
    </label>
  );
}

function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ComponentChildren }) {
  return (
    <label class="air-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange((event.currentTarget as HTMLInputElement).checked)} />
      {children}
    </label>
  );
}

export function FilterPanel({
  open,
  onOpenChange,
  filters,
  onPatch,
  chips,
  onClearAll,
  choices,
  today,
  controls,
  rememberFilters,
  onRememberFiltersChange,
}: FilterPanelProps) {
  const resolved = resolveRange(filters, today);
  return (
    <section class={"air-filter-panel" + (open ? " air-filter-panel--open" : "")} aria-label="Filters">
      <div class="air-filter-bar">
        <button
          type="button"
          class={"air-btn air-filter-bar__toggle" + (chips.length || open ? " air-btn--active" : "")}
          aria-expanded={open}
          aria-controls={BODY_ID}
          onClick={() => onOpenChange(!open)}
        >
          <ListFilter size={16} strokeWidth={2} aria-hidden={true} />
          Filters
          {chips.length ? <span class="air-badge">{chips.length}</span> : null}
          <ChevronDown size={16} strokeWidth={2} aria-hidden={true} class="air-filter-bar__chevron" />
        </button>

        <div class="air-filter-bar__chips">
          {chips.length === 0 ? <span class="air-filter-bar__empty">No filters applied</span> : null}
          {chips.map((chip) => (
            <span key={chip.id} class="air-chip">
              {chip.label}
              <button
                type="button"
                class="air-chip__remove"
                aria-label={`Remove ${chip.label}`}
                onClick={() => onPatch(chip.clear)}
              >
                <X size={14} strokeWidth={2} />
              </button>
            </span>
          ))}
          {chips.length ? (
            <button type="button" class="air-filter-bar__clear" onClick={onClearAll}>
              Clear all
            </button>
          ) : null}
        </div>

        <div class="air-filter-bar__controls">{controls}</div>
      </div>

      {open ? (
        <div id={BODY_ID} class="air-filters-inline">
          <div class="air-filter-groups">
            <Group title="Scope">
              <SingleSelect
                id="air-status"
                label="Status"
                options={STATUS_OPTIONS}
                value={filters.status}
                highlight={filters.status !== "all"}
                onChange={(status) => onPatch({ status })}
              />
              <SingleSelect
                id="air-date-basis"
                label="Date based on"
                options={DATE_BASIS_OPTIONS}
                value={filters.dateBasis}
                onChange={(dateBasis) => onPatch({ dateBasis })}
              />
              <div class="air-filter-field">
                <SingleSelect
                  id="air-range"
                  label="Date range"
                  options={RANGE_OPTIONS}
                  value={filters.range}
                  placeholder="Any date"
                  highlight={filters.range !== "all"}
                  onChange={(range) => onPatch({ range })}
                />
                {filters.range === "custom" ? (
                  <>
                    <DateInput label="From" value={filters.customFrom} max={filters.customTo || undefined} onChange={(customFrom) => onPatch({ customFrom })} />
                    <DateInput label="To" value={filters.customTo} min={filters.customFrom || undefined} onChange={(customTo) => onPatch({ customTo })} />
                  </>
                ) : filters.range !== "all" ? (
                  <p class="air-hint">{formatRange(resolved.from, resolved.to)}</p>
                ) : null}
              </div>
            </Group>

            <Group title="People">
              <MultiSelect
                id="air-assigned"
                label="Assigned to"
                options={choices.people}
                selected={filters.assignedTo}
                onChange={(assignedTo) => onPatch({ assignedTo })}
                placeholder="All employees"
              />
              <MultiSelect
                id="air-created-by"
                label="Created by"
                options={choices.creators}
                selected={filters.createdBy}
                onChange={(createdBy) => onPatch({ createdBy })}
                placeholder="All users"
              />
            </Group>

            <Group title="Location">
              <MultiSelect
                id="air-property"
                label="Property"
                options={choices.properties}
                selected={filters.property}
                onChange={(property) => onPatch({ property })}
                placeholder="All properties"
              />
            </Group>

            <Group title="Action item">
              <MultiSelect
                id="air-category"
                label="Category"
                options={CATEGORY_OPTIONS}
                selected={filters.category}
                onChange={(category) => onPatch({ category })}
                placeholder="All"
              />
              <div class="air-filter-field">
                <span class="air-field__label">Aging</span>
                <div class="air-aging">
                  <Checkbox checked={filters.agingOn} onChange={(agingOn) => onPatch({ agingOn })}>
                    Only open longer than
                  </Checkbox>
                  <SingleSelect
                    id="air-aging"
                    options={AGING_OPTIONS}
                    value={filters.agingHours}
                    onChange={(agingHours) => onPatch({ agingHours })}
                    compact
                    highlight={filters.agingOn}
                  />
                </div>
              </div>
            </Group>
          </div>
          <div class="air-filters-inline__footer">
            <RememberFiltersToggle checked={rememberFilters} onChange={onRememberFiltersChange} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
