/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import { ListFilter, X } from "lucide-preact";
import { EMPTY_PROJECT_FILTERS, type ProjectFilters } from "../lib/projectFilters";
import type { PersonOption } from "../lib/peopleFilter";
import type { UnitOption } from "../lib/unitFilter";
import type { ProjectTabId } from "../types";
import { ProjectFilterFields } from "./ProjectFilterFields";

interface ProjectFiltersPopoverProps {
  appliedSource: ProjectTabId;
  applied: ProjectFilters;
  statusOptions: string[];
  typeOptions: string[];
  propertyOptions: string[];
  supervisorOptions: string[];
  priorityOptions: string[];
  assetOptions: string[];
  unitOptions: UnitOption[];
  peopleOptions: PersonOption[];
  ownershipOptions: string[];
  propertyTypeOptions?: string[];
  previousOwnershipOptions?: string[];
  subStatusOptions?: string[];
  optionsLoading?: boolean;
  supervisorOptionsLoading?: boolean;
  onSupervisorsOpen?: () => void;
  activeFilterCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (filters: ProjectFilters, source: ProjectTabId) => void;
  /** Replaces the Source control in the Scope group. */
  scope?: ComponentChildren;
  coreFieldsOnly?: boolean;
  variant?: "desktop" | "mobile";
}

const TITLE_ID = "project-filters-title";

export function ProjectFiltersPopover({
  appliedSource,
  applied,
  statusOptions,
  typeOptions,
  propertyOptions,
  supervisorOptions,
  priorityOptions,
  assetOptions,
  unitOptions,
  peopleOptions,
  ownershipOptions,
  propertyTypeOptions,
  previousOwnershipOptions,
  subStatusOptions,
  optionsLoading = false,
  supervisorOptionsLoading = false,
  onSupervisorsOpen,
  activeFilterCount,
  open,
  onOpenChange,
  onApply,
  scope,
  coreFieldsOnly = false,
  variant = "desktop",
}: ProjectFiltersPopoverProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const backdropPointerDown = useRef(false);
  const [draft, setDraft] = useState<ProjectFilters>(applied);
  const [draftSource, setDraftSource] = useState<ProjectTabId>(appliedSource);
  const isMobile = variant === "mobile";

  useEffect(() => {
    if (!open) return;
    setDraft(applied);
    setDraftSource(appliedSource);
  }, [open, applied, appliedSource]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKeyDown);

    if (!isMobile) {
      const onPointerDown = (event: MouseEvent) => {
        if (!rootRef.current?.contains(event.target as Node)) {
          onOpenChange(false);
        }
      };
      document.addEventListener("mousedown", onPointerDown);
      return () => {
        document.removeEventListener("keydown", onKeyDown);
        document.removeEventListener("mousedown", onPointerDown);
      };
    }

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange, isMobile]);

  useEffect(() => {
    if (!open || !isMobile) return;

    const html = document.documentElement;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = html.style.overflow;
    document.body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      html.style.overflow = prevHtmlOverflow;
    };
  }, [open, isMobile]);

  function patch(partial: Partial<ProjectFilters>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function handleApply() {
    onApply(draft, draftSource);
    onOpenChange(false);
  }

  function onBackdropMouseDown(event: MouseEvent) {
    backdropPointerDown.current = event.target === event.currentTarget;
  }

  function onBackdropMouseUp(event: MouseEvent) {
    if (backdropPointerDown.current && event.target === event.currentTarget) {
      onOpenChange(false);
    }
    backdropPointerDown.current = false;
  }

  const triggerClass =
    isMobile
      ? "ap-mobile-toolbar__filters" + (activeFilterCount > 0 ? " ap-mobile-toolbar__filters--active" : "")
      : "ap-filter-bar__filters-btn" + (activeFilterCount > 0 ? " ap-filter-bar__filters-btn--active" : "");

  function renderPanel(panelClassName: string) {
    return (
      <div
        class={panelClassName}
        role="dialog"
        aria-modal={isMobile ? "true" : undefined}
        aria-labelledby={TITLE_ID}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div class="ap-filters-popover__header">
          <h2 id={TITLE_ID} class="ap-filters-popover__title">
            Filters
          </h2>
          <button
            type="button"
            class="ap-filters-popover__close"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div class="ap-filters-popover__body">
          <ProjectFilterFields
            idPrefix="project-filter"
            source={draftSource}
            onSourceChange={setDraftSource}
            filters={draft}
            onPatch={patch}
            scope={scope}
            coreFieldsOnly={coreFieldsOnly}
            statusOptions={statusOptions}
            typeOptions={typeOptions}
            propertyOptions={propertyOptions}
            supervisorOptions={supervisorOptions}
            priorityOptions={priorityOptions}
            assetOptions={assetOptions}
            unitOptions={unitOptions}
            peopleOptions={peopleOptions}
            ownershipOptions={ownershipOptions}
            propertyTypeOptions={propertyTypeOptions}
            previousOwnershipOptions={previousOwnershipOptions}
            subStatusOptions={subStatusOptions}
            optionsLoading={optionsLoading}
            supervisorOptionsLoading={supervisorOptionsLoading}
            onSupervisorsOpen={onSupervisorsOpen}
          />
        </div>

        <div class="ap-filters-popover__footer">
          <button
            type="button"
            class="ap-filters-popover__btn ap-filters-popover__btn--ghost"
            onClick={() => {
              setDraft(EMPTY_PROJECT_FILTERS);
              setDraftSource("all");
            }}
          >
            Reset
          </button>
          <div class="ap-filters-popover__footer-actions">
            <button
              type="button"
              class="ap-filters-popover__btn ap-filters-popover__btn--secondary"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              class="ap-filters-popover__btn ap-filters-popover__btn--primary"
              onClick={handleApply}
            >
              Apply filters
            </button>
          </div>
        </div>
      </div>
    );
  }

  const mobilePortal =
    open && isMobile
      ? createPortal(
          <div
            class="ap-filters-popover-portal"
            onMouseDown={onBackdropMouseDown}
            onMouseUp={onBackdropMouseUp}
          >
            {renderPanel("ap-filters-popover__panel ap-filters-popover__panel--mobile")}
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      class={"ap-filters-popover" + (isMobile ? " ap-filters-popover--mobile" : "")}
      ref={rootRef}
    >
      <button
        type="button"
        class={triggerClass}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => onOpenChange(!open)}
      >
        <ListFilter size={16} strokeWidth={2} aria-hidden={true} />
        Filters
        {activeFilterCount > 0 ? (
          <span
            class={
              isMobile ? "ap-mobile-toolbar__filters-badge" : "ap-filter-bar__filters-badge"
            }
          >
            {activeFilterCount}
          </span>
        ) : null}
      </button>

      {open && !isMobile ? renderPanel("ap-filters-popover__panel") : null}
      {mobilePortal}
    </div>
  );
}
