/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { ChevronDown, Columns2 } from "lucide-preact";
import type { TableColumn } from "../types";

interface ColumnVisibilityMenuProps<T extends Record<string, unknown>> {
  columns: TableColumn<T>[];
  /** Columns the menu lists, in this order. A column not named here is always shown. */
  toggleableKeys: readonly string[];
  visibleKeys: Set<string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (key: string) => void;
  /** Shows "Reset columns" at the foot of the menu. */
  onReset?: () => void;
}

interface PanelStyle {
  top?: string;
  bottom?: string;
  right: string;
  maxHeight: string;
}

/** Columns the table shows: every column that is not toggleable, plus the visible toggleable ones. */
export function filterVisibleColumns<T extends Record<string, unknown>>(
  columns: TableColumn<T>[],
  toggleableKeys: readonly string[],
  visibleKeys: Set<string>,
): TableColumn<T>[] {
  return columns.filter((column) => !toggleableKeys.includes(column.key) || visibleKeys.has(column.key));
}

/** Flip one key in a visible-column set, returning a new set. */
export function toggleColumnKey(visibleKeys: Set<string>, key: string): Set<string> {
  const next = new Set(visibleKeys);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

export function ColumnVisibilityMenu<T extends Record<string, unknown>>({
  columns,
  toggleableKeys,
  visibleKeys,
  open,
  onOpenChange,
  onToggle,
  onReset,
}: ColumnVisibilityMenuProps<T>) {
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

  const toggleableColumns = toggleableKeys
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is TableColumn<T> => column !== undefined);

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
        {toggleableColumns.map((column) => {
          const key = column.key;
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

/** "Reset columns": returns the table to its default columns. Shared with the app-local column menus. */
export function ColumnResetLink({ onReset }: { onReset: () => void }) {
  return (
    <button type="button" class="ap-columns-menu__reset" onClick={onReset}>
      Reset columns
    </button>
  );
}
