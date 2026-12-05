/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { ChevronDown, Columns2 } from "lucide-preact";
import type { TableColumn } from "../../table-preact";
import type { ProjectTableRow } from "../types";

export const TOGGLEABLE_COLUMN_KEYS = [
  "ticketNumber",
  "propertyName",
  "propertyNumber",
  "source",
  "description",
  "asset",
  "internalNoteCount",
  "status",
  "type",
  "priority",
  "supervisor",
  "assignedContractor",
  "expectedDate",
  "budget",
  "estimate",
  "contractedAmount",
  "finalCost",
  "pendingWith",
  "createdDate",
  "createdBy",
  "completionDate",
] as const satisfies readonly (keyof ProjectTableRow & string)[];

export type ToggleableColumnKey = (typeof TOGGLEABLE_COLUMN_KEYS)[number];

export const DEFAULT_VISIBLE_COLUMN_KEYS: ToggleableColumnKey[] = [
  "ticketNumber",
  "propertyName",
  "source",
  "description",
  "asset",
  "internalNoteCount",
  "status",
  "type",
  "supervisor",
  "expectedDate",
  "budget",
  "estimate",
  "contractedAmount",
  "finalCost",
];

interface ColumnVisibilityMenuProps {
  columns: TableColumn<ProjectTableRow>[];
  visibleKeys: Set<ToggleableColumnKey>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (key: ToggleableColumnKey) => void;
  /** Rendered above the column checkboxes. */
  leading?: ComponentChildren;
  /** Rendered below the column checkboxes. */
  trailing?: ComponentChildren;
}

interface PanelStyle {
  top?: string;
  bottom?: string;
  right: string;
  maxHeight: string;
}

export function filterVisibleColumns(
  columns: TableColumn<ProjectTableRow>[],
  visibleKeys: Set<ToggleableColumnKey>,
): TableColumn<ProjectTableRow>[] {
  return columns.filter((column) => visibleKeys.has(column.key as ToggleableColumnKey));
}

export function ColumnVisibilityMenu({
  columns,
  visibleKeys,
  open,
  onOpenChange,
  onToggle,
  leading,
  trailing,
}: ColumnVisibilityMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<PanelStyle | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPanelStyle(null);
      return;
    }

    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const gap = 6;
      const padding = 12;
      const spaceBelow = window.innerHeight - rect.bottom - gap - padding;
      const spaceAbove = rect.top - gap - padding;
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(160, openAbove ? spaceAbove : spaceBelow);

      setPanelStyle(
        openAbove
          ? {
              bottom: `${window.innerHeight - rect.top + gap}px`,
              right: `${window.innerWidth - rect.right}px`,
              maxHeight: `${maxHeight}px`,
            }
          : {
              top: `${rect.bottom + gap}px`,
              right: `${window.innerWidth - rect.right}px`,
              maxHeight: `${maxHeight}px`,
            },
      );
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
    if (!open) return;

    function isInsideMenu(target: Node | null): boolean {
      if (!target) return false;
      return (
        triggerRef.current?.contains(target) === true ||
        panelRef.current?.contains(target) === true
      );
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!isInsideMenu(event.target as Node)) {
        onOpenChange(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  const toggleableColumns = columns.filter((column) =>
    TOGGLEABLE_COLUMN_KEYS.includes(column.key as ToggleableColumnKey),
  );

  const panel =
    open && panelStyle ? (
      <div
        ref={panelRef}
        class="ap-columns-menu__panel ap-columns-menu__panel--portal"
        role="menu"
        style={{
          position: "fixed",
          top: panelStyle.top,
          bottom: panelStyle.bottom,
          right: panelStyle.right,
          maxHeight: panelStyle.maxHeight,
        }}
      >
        {leading}
        {toggleableColumns.map((column) => {
          const key = column.key as ToggleableColumnKey;
          const checked = visibleKeys.has(key);
          return (
            <label key={key} class="ap-columns-menu__option" role="menuitemcheckbox" aria-checked={checked}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(key)}
              />
              <span>{column.label}</span>
            </label>
          );
        })}
        {trailing}
      </div>
    ) : null;

  return (
    <div class="ap-columns-menu">
      <button
        ref={triggerRef}
        type="button"
        class="ap-toolbar-btn"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => onOpenChange(!open)}
      >
        <Columns2 size={16} strokeWidth={2} aria-hidden={true} />
        Columns
        <ChevronDown size={16} strokeWidth={2} aria-hidden={true} />
      </button>
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
