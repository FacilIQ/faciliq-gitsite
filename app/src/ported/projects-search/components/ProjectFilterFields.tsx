/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import {
  excludedValues,
  readExcluded,
  rememberSelectedLabels,
  showPropertyTypeFilter,
  showPreviousOwnershipFilter,
  TEXT_FILTER_FIELDS,
  type ListFilterKey,
  type ProjectFilters,
} from "../lib/projectFilters";
import type { PersonOption } from "../lib/peopleFilter";
import type { UnitOption } from "../lib/unitFilter";
import type { ProjectTabId } from "../types";
import { CheckboxDropdown } from "./CheckboxDropdown";
import { SourceSegmented } from "./SourceSegmented";

export interface ProjectFilterFieldOptions {
  statusOptions: string[];
  typeOptions: string[];
  propertyOptions: string[];
  supervisorOptions: string[];
  priorityOptions: string[];
  assetOptions: string[];
  unitOptions: UnitOption[];
  peopleOptions: PersonOption[];
  ownershipOptions: string[];
  /** Property types on the user's properties. The dropdown shows only when there are two or more. */
  propertyTypeOptions?: string[];
  /** Previous Ownership values on the user's properties. The dropdown shows only when there is one. */
  previousOwnershipOptions?: string[];
  /** subStatusFilterOptions: empty hides the dropdown. */
  subStatusOptions?: string[];
  /** Property, ownership, unit, asset, supervisor, and users are still loading as one list. */
  optionsLoading?: boolean;
  /** Project rows are still arriving, so the supervisor list can still grow. */
  supervisorOptionsLoading?: boolean;
  /** The supervisor list opened. Names on projects the page has not loaded can still be missing from it. */
  onSupervisorsOpen?: () => void;
}

interface ProjectFilterFieldsProps extends ProjectFilterFieldOptions {
  idPrefix: string;
  source: ProjectTabId;
  onSourceChange: (source: ProjectTabId) => void;
  filters: ProjectFilters;
  onPatch: (partial: Partial<ProjectFilters>) => void;
  /** Expected date control; the mobile toolbar keeps its own picker. */
  dateRange?: ComponentChildren;
  /** Replaces the Source and Expected date controls in the Scope group. */
  scope?: ComponentChildren;
  /** Leaves out Unit, Users, Pending With and Assigned Contractor. A saved value for one still filters and shows a chip. */
  coreFieldsOnly?: boolean;
}

function FilterGroup({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <div class="ap-filter-group" role="group" aria-labelledby={id}>
      <h3 class="ap-filter-group__title" id={id}>
        {title}
      </h3>
      <div class="ap-filter-group__fields">{children}</div>
    </div>
  );
}

export function ProjectFilterFields({
  idPrefix,
  source,
  onSourceChange,
  filters,
  onPatch,
  dateRange,
  scope,
  coreFieldsOnly = false,
  statusOptions,
  typeOptions,
  propertyOptions,
  supervisorOptions,
  priorityOptions,
  assetOptions,
  unitOptions,
  peopleOptions,
  ownershipOptions,
  propertyTypeOptions = [],
  previousOwnershipOptions = [],
  subStatusOptions = [],
  optionsLoading = false,
  supervisorOptionsLoading = false,
  onSupervisorsOpen,
}: ProjectFilterFieldsProps) {
  function choice(key: ListFilterKey, extra?: (selected: string[], excluded: string[]) => Partial<ProjectFilters>) {
    return {
      selected: filters[key] ?? [],
      excluded: excludedValues(filters, key),
      onChange: (selected: string[], excluded: string[]) =>
        onPatch({
          [key]: selected,
          excluded: readExcluded({ ...filters.excluded, [key]: excluded }),
          ...extra?.(selected, excluded),
        }),
    };
  }

  const textByKey = new Map(TEXT_FILTER_FIELDS.map((field) => [field.key, field]));
  const textRows = [
    [textByKey.get("ticketNumber"), textByKey.get("description")],
    ...(coreFieldsOnly ? [] : [[textByKey.get("pendingWith"), textByKey.get("assignedContractor")]]),
  ].map((row) => row.filter((field) => field != null));

  return (
    <div class="ap-filter-groups">
      <FilterGroup id={`${idPrefix}-group-scope`} title="Scope">
        {scope ?? (
          <>
            <SourceSegmented value={source} onChange={onSourceChange} />
            {dateRange ? (
              <div class="ap-filter-field">
                <span class="ap-filters-popover__label">Expected date</span>
                {dateRange}
              </div>
            ) : null}
          </>
        )}
      </FilterGroup>

      <FilterGroup id={`${idPrefix}-group-location`} title="Location">
        <CheckboxDropdown
          id={`${idPrefix}-property`}
          label="Property"
          options={propertyOptions}
          {...choice("properties")}
          placeholder="All properties"
          emptyMessage="No properties."
          loading={optionsLoading}
        />
        <CheckboxDropdown
          id={`${idPrefix}-ownership`}
          label="Ownership"
          options={ownershipOptions}
          {...choice("ownershipEntities")}
          placeholder="All ownership"
          emptyMessage="No ownership."
          loading={optionsLoading}
        />
        {showPreviousOwnershipFilter(previousOwnershipOptions) ? (
          <CheckboxDropdown
            id={`${idPrefix}-previous-ownership`}
            label="Previous ownership"
            options={previousOwnershipOptions}
            {...choice("previousOwnerships")}
            placeholder="All previous ownership"
            emptyMessage="No previous ownership."
            loading={optionsLoading}
          />
        ) : null}
        {showPropertyTypeFilter(propertyTypeOptions) ? (
          <CheckboxDropdown
            id={`${idPrefix}-property-type`}
            label="Property type"
            options={propertyTypeOptions}
            {...choice("propertyTypes")}
            placeholder="All property types"
            emptyMessage="No property types."
            loading={optionsLoading}
          />
        ) : null}
        {coreFieldsOnly ? null : (
          <CheckboxDropdown
            id={`${idPrefix}-unit`}
            label="Unit"
            options={unitOptions.map((unit) => ({
              value: unit.id,
              label: unit.label,
              indent: unit.depth,
            }))}
            {...choice("unitIds", (selected, excluded) => ({
              unitLabels: rememberSelectedLabels([...selected, ...excluded], unitOptions, filters.unitLabels),
            }))}
            placeholder="All units"
            emptyMessage="No units."
            loading={optionsLoading}
          />
        )}
      </FilterGroup>

      <FilterGroup id={`${idPrefix}-group-people`} title="People">
        <CheckboxDropdown
          id={`${idPrefix}-supervisor`}
          label="Supervisor"
          options={supervisorOptions}
          {...choice("supervisors")}
          placeholder="All supervisors"
          emptyMessage="No supervisors."
          loading={optionsLoading || supervisorOptionsLoading}
          onOpen={onSupervisorsOpen}
        />
        {coreFieldsOnly ? null : (
          <CheckboxDropdown
            id={`${idPrefix}-people`}
            label="Users"
            options={peopleOptions.map((person) => ({ value: person.id, label: person.label }))}
            {...choice("peopleIds", (selected, excluded) => ({
              peopleLabels: rememberSelectedLabels([...selected, ...excluded], peopleOptions, filters.peopleLabels),
            }))}
            placeholder="All users"
            emptyMessage="No users."
            loading={optionsLoading}
          />
        )}
      </FilterGroup>

      <FilterGroup id={`${idPrefix}-group-project`} title="Project">
        <div class="ap-filter-pair">
          <CheckboxDropdown
            id={`${idPrefix}-status`}
            label="Status"
            options={statusOptions}
            {...choice("statuses")}
            placeholder="All statuses"
            emptyMessage="No statuses."
          />
          <CheckboxDropdown
            id={`${idPrefix}-type`}
            label="Type"
            options={typeOptions}
            {...choice("types")}
            placeholder="All types"
            emptyMessage="No types."
          />
        </div>
        {subStatusOptions.length > 0 ? (
          <CheckboxDropdown
            id={`${idPrefix}-sub-status`}
            label="Sub status"
            options={subStatusOptions}
            {...choice("subStatuses")}
            placeholder="All sub statuses"
            emptyMessage="No sub statuses."
          />
        ) : null}
        <div class="ap-filter-pair">
          <CheckboxDropdown
            id={`${idPrefix}-asset`}
            label="Asset"
            options={assetOptions}
            {...choice("assets")}
            placeholder="All assets"
            emptyMessage="No assets."
            loading={optionsLoading}
          />
          <CheckboxDropdown
            id={`${idPrefix}-priority`}
            label="Priority"
            options={priorityOptions}
            {...choice("priorities")}
            placeholder="All priorities"
            emptyMessage="No priorities."
          />
        </div>
        {textRows.map((pair) => (
          <div class="ap-filter-pair" key={pair[0]?.key}>
            {pair.map((field) => (
              <div class="ap-filter-field" key={field.key}>
                <label class="ap-filters-popover__label" for={`${idPrefix}-${field.key}`}>
                  {field.label}
                </label>
                <input
                  id={`${idPrefix}-${field.key}`}
                  class="ap-filters-popover__input"
                  type="text"
                  value={filters[field.key] ?? ""}
                  placeholder={field.placeholder}
                  onInput={(event) => {
                    const target = event.currentTarget;
                    if (target instanceof HTMLInputElement) onPatch({ [field.key]: target.value });
                  }}
                />
              </div>
            ))}
          </div>
        ))}
      </FilterGroup>
    </div>
  );
}
