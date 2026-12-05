/** @jsxImportSource preact */
import { PROJECT_TABS } from "../lib/projectTabs";
import type { ProjectTabId } from "../types";

interface SourceSegmentedProps {
  value: ProjectTabId;
  onChange: (value: ProjectTabId) => void;
}

const NEXT_KEYS = new Set(["ArrowRight", "ArrowDown"]);
const PREVIOUS_KEYS = new Set(["ArrowLeft", "ArrowUp"]);

export function SourceSegmented({ value, onChange }: SourceSegmentedProps) {
  function onKeyDown(event: KeyboardEvent) {
    const current = PROJECT_TABS.findIndex((tab) => tab.id === value);
    const last = PROJECT_TABS.length - 1;
    let next: number;
    if (NEXT_KEYS.has(event.key)) next = current >= last ? 0 : current + 1;
    else if (PREVIOUS_KEYS.has(event.key)) next = current <= 0 ? last : current - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    onChange(PROJECT_TABS[next].id);
    const group = event.currentTarget as HTMLElement;
    group.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div class="ap-source-field">
      <span class="ap-source-field__label" id="ap-source-field-label">
        Source
      </span>
      <div class="ap-segmented" role="radiogroup" aria-labelledby="ap-source-field-label" onKeyDown={onKeyDown}>
        {PROJECT_TABS.map((tab) => {
          const active = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              class={"ap-segmented__option" + (active ? " ap-segmented__option--active" : "")}
              onClick={() => onChange(tab.id)}
            >
              {tab.pillLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function sourceLabel(value: ProjectTabId): string {
  return PROJECT_TABS.find((tab) => tab.id === value)?.pillLabel ?? value;
}
