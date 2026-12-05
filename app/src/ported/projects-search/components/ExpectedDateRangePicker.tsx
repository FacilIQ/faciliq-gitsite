/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Calendar, ChevronDown } from "lucide-preact";
import {
  calendarYearRange,
  currentCalendarYear,
  formatDateRangeLabel,
  settledDateRange,
} from "../lib/projectDate";

interface ExpectedDateRangePickerProps {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}

/** Typing a date passes through partial years; each applied range is a server request. */
const DATE_SETTLE_MS = 400;
const NOT_PARTIAL = { from: false, to: false };

export function ExpectedDateRangePicker({ from, to, onChange }: ExpectedDateRangePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<{ top: string; left: string } | null>(null);
  const [draft, setDraft] = useState({ from, to });
  const applied = useRef({ from, to });
  applied.current = { from, to };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  /** A date input reads "" while only some of its segments are filled in; that is not a cleared date. */
  const [partial, setPartial] = useState(NOT_PARTIAL);
  const timer = useRef<number | undefined>(undefined);
  const active = Boolean(from || to);
  const year = currentCalendarYear();

  useEffect(() => {
    setPartial(NOT_PARTIAL);
    setDraft({ from, to });
  }, [from, to]);

  function settledDraft() {
    if (partial.from || partial.to) return null;
    return settledDateRange(draft, applied.current);
  }

  useEffect(() => {
    const next = settledDraft();
    if (!next) return;
    timer.current = window.setTimeout(() => onChangeRef.current(next), DATE_SETTLE_MS);
    return () => window.clearTimeout(timer.current);
  }, [draft.from, draft.to, partial.from, partial.to]);

  function apply(range: { from: string; to: string }) {
    window.clearTimeout(timer.current);
    setPartial(NOT_PARTIAL);
    setDraft(range);
    onChange(range);
  }

  /** Closing applies a finished date at once and drops one that is still half typed. */
  function close() {
    setOpen(false);
    const next = settledDraft();
    if (next) {
      apply(next);
      return;
    }
    setPartial(NOT_PARTIAL);
    setDraft(applied.current);
  }
  const closeRef = useRef(close);
  closeRef.current = close;

  function editEnd(end: "from" | "to", input: HTMLInputElement) {
    const value = input.value;
    const incomplete = value === "" && input.validity.badInput;
    setPartial((current) => ({ ...current, [end]: incomplete }));
    setDraft((current) => ({ ...current, [end]: value }));
  }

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
      if (!isInside(event.target as Node)) closeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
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
        aria-label="Expected date range"
        style={{ top: panelStyle.top, left: panelStyle.left }}
      >
        <div class="ap-date-range__fields">
          <label class="ap-date-range__field">
            <span>From</span>
            <input
              type="date"
              value={draft.from}
              onInput={(event) => editEnd("from", event.currentTarget as HTMLInputElement)}
            />
          </label>
          <label class="ap-date-range__field">
            <span>To</span>
            <input
              type="date"
              value={draft.to}
              onInput={(event) => editEnd("to", event.currentTarget as HTMLInputElement)}
            />
          </label>
        </div>
        <div class="ap-date-range__presets">
          <button type="button" onClick={() => apply(calendarYearRange(year - 1))}>
            Last year
          </button>
          <button type="button" onClick={() => apply(calendarYearRange(year))}>
            Current year
          </button>
          <button type="button" onClick={() => apply(calendarYearRange(year + 1))}>
            Next year
          </button>
          <button
            type="button"
            onClick={() => {
              apply({ from: "", to: "" });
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
        class={"ap-date-range__trigger" + (active ? " ap-date-range__trigger--active" : "")}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Calendar size={16} strokeWidth={2} aria-hidden={true} />
        <span class="ap-date-range__label">{formatDateRangeLabel(from, to)}</span>
        <ChevronDown size={16} strokeWidth={2} aria-hidden={true} />
      </button>
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
