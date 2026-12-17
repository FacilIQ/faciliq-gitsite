/** @jsxImportSource preact */
import { useEffect, useRef } from "preact/hooks";
import { ChevronDown, Columns2 } from "lucide-preact";
import { ColumnResetLink } from "../../table-preact/report";
import type { TableColumn } from "../../table-preact";
import type { PropertyTableRow } from "../types";

export const TOGGLEABLE_COLUMN_KEYS = [
  "name",
  "propertyNumber",
  "propertyType",
  "address",
  "city",
  "propertyContact",
  "ownershipEntity",
  "acquisitionDate",
] as const satisfies readonly (keyof PropertyTableRow & string)[];

export type ToggleableColumnKey = (typeof TOGGLEABLE_COLUMN_KEYS)[number];

export const DEFAULT_VISIBLE_COLUMN_KEYS: ToggleableColumnKey[] = TOGGLEABLE_COLUMN_KEYS.filter(
  (key) => key !== "acquisitionDate" && key !== "propertyType",
);

interface ColumnVisibilityMenuProps {
  columns: TableColumn<PropertyTableRow>[];
  visibleKeys: Set<ToggleableColumnKey>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (key: ToggleableColumnKey) => void;
  /** Shows "Reset columns" at the foot of the menu. */
  onReset?: () => void;
}

export function filterVisibleColumns(
  columns: TableColumn<PropertyTableRow>[],
  visibleKeys: Set<ToggleableColumnKey>,
): TableColumn<PropertyTableRow>[] {
  return columns.filter(
    (column) =>
      column.key === "photoThumbnailUrl" ||
      visibleKeys.has(column.key as ToggleableColumnKey),
  );
}

export function ColumnVisibilityMenu({
  columns,
  visibleKeys,
  open,
  onOpenChange,
  onToggle,
  onReset,
}: ColumnVisibilityMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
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

  return (
    <div class="ap-columns-menu" ref={rootRef}>
      <button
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
      {open ? (
        <div class="ap-columns-menu__panel" role="menu">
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
          {onReset ? <ColumnResetLink onReset={onReset} /> : null}
        </div>
      ) : null}
    </div>
  );
}
