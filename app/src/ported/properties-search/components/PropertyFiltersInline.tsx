/** @jsxImportSource preact */
import { CheckboxDropdown as IncludeExcludeDropdown } from "../../table-preact/report";
import { showPropertyTypeFilter, type HasContactFilter, type PropertyFilters } from "../lib/propertyFilters";
import { PROPERTY_TABS } from "../lib/propertyTabs";
import type { PropertyPageTab } from "../lib/propertyPageParams";
import { CheckboxDropdown } from "./CheckboxDropdown";

interface PropertyFiltersInlineProps {
  filters: PropertyFilters;
  category: PropertyPageTab;
  onCategoryChange: (category: PropertyPageTab) => void;
  cityOptions: string[];
  stateOptions: string[];
  ownershipOptions: string[];
  propertyTypeOptions: string[];
  /** The server's type list was cut short: keep the dropdown even with fewer than two types. */
  propertyTypesTruncated?: boolean;
  managementOptions: string[];
  onChange: (filters: PropertyFilters) => void;
}

const INPUT_CLASS = "ap-filters-popover__input";

export function PropertyFiltersInline({
  filters,
  category,
  onCategoryChange,
  cityOptions,
  stateOptions,
  ownershipOptions,
  propertyTypeOptions,
  propertyTypesTruncated = false,
  managementOptions,
  onChange,
}: PropertyFiltersInlineProps) {
  function patch(partial: Partial<PropertyFilters>) {
    onChange({ ...filters, ...partial });
  }

  const categories: { id: PropertyPageTab; label: string }[] = [
    { id: "all", label: "All" },
    ...PROPERTY_TABS.map((tab) => ({ id: tab.id, label: tab.pillLabel })),
  ];

  return (
    <>
      <div class="ap-filters-inline__category">
        <span class="ap-source-field__label" id="ap-property-category-label">
          Category
        </span>
        <div class="ap-segmented" role="radiogroup" aria-labelledby="ap-property-category-label">
          {categories.map((tab) => {
            const active = tab.id === category;
            return (
              <button
                key={tab.id}
                type="button"
                role="radio"
                aria-checked={active}
                class={"ap-segmented__option" + (active ? " ap-segmented__option--active" : "")}
                onClick={() => onCategoryChange(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
      <div class="ap-filters-inline__grid">
        <div class="ap-filters-popover__field">
          <label class="ap-filters-popover__label" for="property-filter-inline-number">
            Property #
          </label>
          <input
            id="property-filter-inline-number"
            type="text"
            class={INPUT_CLASS}
            placeholder="Search by property number..."
            value={filters.propertyNumber}
            onInput={(e) =>
              patch({ propertyNumber: (e.currentTarget as HTMLInputElement).value })
            }
          />
        </div>

        <div class="ap-filters-popover__field">
          <label class="ap-filters-popover__label" for="property-filter-inline-address">
            Address
          </label>
          <input
            id="property-filter-inline-address"
            type="text"
            class={INPUT_CLASS}
            placeholder="Search by address..."
            value={filters.address}
            onInput={(e) => patch({ address: (e.currentTarget as HTMLInputElement).value })}
          />
        </div>

        <div class="ap-filters-popover__field-slot">
          <CheckboxDropdown
            id="property-filter-inline-city"
            label="City"
            options={cityOptions}
            selected={filters.cities}
            onChange={(cities) => patch({ cities })}
            placeholder="All cities"
            emptyMessage="No cities in this tab."
          />
        </div>

        <div class="ap-filters-popover__field">
          <label class="ap-filters-popover__label" for="property-filter-inline-contact">
            Property Contact
          </label>
          <input
            id="property-filter-inline-contact"
            type="text"
            class={INPUT_CLASS}
            placeholder="Search by contact..."
            value={filters.propertyContact}
            onInput={(e) =>
              patch({ propertyContact: (e.currentTarget as HTMLInputElement).value })
            }
          />
        </div>

        <div class="ap-filters-popover__field-slot">
          <CheckboxDropdown
            id="property-filter-inline-state"
            label="State"
            options={stateOptions}
            selected={filters.states}
            onChange={(states) => patch({ states })}
            placeholder="All states"
            emptyMessage="No states in this tab."
          />
        </div>

        <div class="ap-filters-popover__field-slot">
          <CheckboxDropdown
            id="property-filter-inline-ownership"
            label="Ownership"
            options={ownershipOptions}
            selected={filters.ownershipEntities}
            onChange={(ownershipEntities) => patch({ ownershipEntities })}
            placeholder="All ownership"
            emptyMessage="No ownership in this tab."
          />
        </div>

        {showPropertyTypeFilter(propertyTypeOptions, filters, propertyTypesTruncated) && (
          <div class="ap-filters-popover__field-slot">
            <IncludeExcludeDropdown
              id="property-filter-inline-property-type"
              label="Property type"
              options={propertyTypeOptions}
              selected={filters.propertyTypes}
              excluded={filters.excludedPropertyTypes}
              onChange={(propertyTypes, excludedPropertyTypes) => patch({ propertyTypes, excludedPropertyTypes })}
              placeholder="All property types"
              emptyMessage="No property types in this tab."
            />
          </div>
        )}

        <div class="ap-filters-popover__field-slot">
          <CheckboxDropdown
            id="property-filter-inline-management"
            label="Management"
            options={managementOptions}
            selected={filters.managementNames}
            onChange={(managementNames) => patch({ managementNames })}
            placeholder="All management"
            emptyMessage="No management in this tab."
          />
        </div>

        <div class="ap-filters-popover__field">
          <span class="ap-filters-popover__label">Has Contact</span>
          <div class="ap-filters-popover__radios">
            {(
              [
                ["any", "Any"],
                ["with", "With contact"],
                ["without", "Without contact"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} class="ap-filters-popover__radio">
                <input
                  type="radio"
                  name="hasContactInline"
                  checked={filters.hasContact === value}
                  onChange={() => patch({ hasContact: value as HasContactFilter })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
