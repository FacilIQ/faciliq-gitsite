/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { FilterPanel } from "../../table-preact";
import type { ProjectFilters } from "../lib/projectFilters";
import type { ProjectTabId } from "../types";
import { ProjectFilterFields, type ProjectFilterFieldOptions } from "./ProjectFilterFields";

export interface AppliedFilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

interface ProjectFilterPanelProps extends ProjectFilterFieldOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chips: AppliedFilterChip[];
  onClearAll: () => void;
  source: ProjectTabId;
  onSourceChange: (source: ProjectTabId) => void;
  filters: ProjectFilters;
  onChange: (filters: ProjectFilters) => void;
  dateRange: ComponentChildren;
  controls: ComponentChildren;
  rememberFilters?: boolean;
  onRememberFiltersChange?: (on: boolean) => void;
}

export function ProjectFilterPanel({
  open,
  onOpenChange,
  chips,
  onClearAll,
  source,
  onSourceChange,
  filters,
  onChange,
  dateRange,
  controls,
  rememberFilters,
  onRememberFiltersChange,
  ...options
}: ProjectFilterPanelProps) {
  return (
    <FilterPanel
      open={open}
      onOpenChange={onOpenChange}
      chips={chips}
      onClearAll={onClearAll}
      controls={controls}
      rememberFilters={rememberFilters}
      onRememberFiltersChange={onRememberFiltersChange}
    >
      <ProjectFilterFields
        idPrefix="project-filter-inline"
        source={source}
        onSourceChange={onSourceChange}
        filters={filters}
        onPatch={(partial) => onChange({ ...filters, ...partial })}
        dateRange={dateRange}
        {...options}
      />
    </FilterPanel>
  );
}
