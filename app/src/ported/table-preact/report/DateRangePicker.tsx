/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Calendar, ChevronDown } from "lucide-preact";
import {
  calendarYearRange,
  currentCalendarYear,
  formatDateRangeLabel,
} from "./dates";

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  /** Trigger text when no range is set, and the panel's accessible name. */
  label?: string;
  /**
   * Draws the trigger as plain text (no calendar icon or box), e.g. inside a filter chip.
   * The text shown on the trigger.
   */
  triggerText?: string;
}

export function DateRangePicker({ from, to, onChange, label = "Date", triggerText }: DateRangePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<{ top: string; left: string } | null>(null);
  const active = Boolean(from || to);
  const year = currentCalendarYear();

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPanelStyle(null);
      return;
    }

    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      setPanelStyle({
        top: `${rect.bottom + 4}px`,
        left: `${rect.left}px`,
      });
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

    function isInside(target: Node | null): boolean {
      if (!target) return false;
      return triggerRef.current?.contains(target) === true || panelRef.current?.contains(target) === true;
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!isInside(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const panel =
    open && panelStyle ? (
      <div
        ref={panelRef}
        class="ap-date-range__panel"
        role="dialog"
        aria-label={`${label} range`}
        style={{ top: panelStyle.top, left: panelStyle.left }}
      >
        <div class="ap-date-range__fields">
          <label class="ap-date-range__field">
            <span>From</span>
            <input
              type="date"
              value={from}
              onInput={(event) =>
                onChange({ from: (event.currentTarget as HTMLInputElement).value, to })
              }
            />
          </label>
          <label class="ap-date-range__field">
            <span>To</span>
            <input
              type="date"
              value={to}
              onInput={(event) =>
                onChange({ from, to: (event.currentTarget as HTMLInputElement).value })
              }
            />
          </label>
        </div>
        <div class="ap-date-range__presets">
          <button type="button" onClick={() => onChange(calendarYearRange(year - 1))}>
            Last year
          </button>
          <button type="button" onClick={() => onChange(calendarYearRange(year))}>
            Current year
          </button>
          <button type="button" onClick={() => onChange(calendarYearRange(year + 1))}>
            Next year
          </button>
          <button
            type="button"
            onClick={() => {
              onChange({ from: "", to: "" });
              setOpen(false);
            }}
          >
            Clear date
          </button>
        </div>
      </div>
    ) : null;

  return (
    <div class="ap-date-range">
      <button
        ref={triggerRef}
        type="button"
        class={
          triggerText != null
            ? "ap-date-range__text-trigger"
            : "ap-date-range__trigger" + (active ? " ap-date-range__trigger--active" : "")
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((current) => !current)}
      >
        {triggerText != null ? null : <Calendar size={16} strokeWidth={2} aria-hidden={true} />}
        <span class="ap-date-range__label">{triggerText ?? formatDateRangeLabel(from, to, label)}</span>
        <ChevronDown size={triggerText != null ? 14 : 16} strokeWidth={2} aria-hidden={true} />
      </button>
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
