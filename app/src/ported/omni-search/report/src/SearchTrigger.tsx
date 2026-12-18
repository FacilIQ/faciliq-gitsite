/** @jsxImportSource preact */
import { forwardRef } from "preact/compat";

interface SearchTriggerProps {
  onOpen: () => void;
}

export const SearchTrigger = forwardRef<HTMLButtonElement, SearchTriggerProps>(
  function SearchTrigger({ onOpen }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        class="fios-trigger"
        aria-label="Open search"
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        <span class="fios-trigger-icon" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none">
            <path
              d="M9 3.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z"
              stroke="currentColor"
              stroke-width="1.6"
            />
            <path
              d="M13.5 13.5 17 17"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <span class="fios-trigger-label">Search…</span>
        <kbd class="fios-trigger-kbd">/</kbd>
      </button>
    );
  },
);
