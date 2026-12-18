/** @jsxImportSource preact */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import {
  DEFAULT_SEARCH_TYPES,
  ENTITY_CHIPS,
  SearchEntityType,
  SearchResultGroup,
  SearchResultItem,
} from "../../shared/contract";
import { ResultList } from "./ResultList";
import { ResultListItem } from "./ResultListItem";
import { useSearch } from "./useSearch";
import { addRecent, readRecents } from "./recent";

interface SearchModalProps {
  endpoint: string;
  onClose: () => void;
  /** GitSite port: opens a result (an SPA route when there is one), instead of classic's location.assign. */
  onOpen: (item: SearchResultItem) => void;
}

export function SearchModal({ endpoint, onClose, onOpen }: SearchModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPointerDown = useRef(false);
  const [query, setQuery] = useState("");
  const [types, setTypes] = useState<SearchEntityType[]>(() => [...DEFAULT_SEARCH_TYPES]);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const recents = useMemo(() => readRecents(), []);

  const { groups, loading, refreshing, error, hasQuery } = useSearch({ endpoint, query, types });

  const staleLoadingOverlay = true; // classic's flag is on everywhere

  const flatResults = useMemo(() => {
    const items: SearchResultItem[] = [];
    groups.forEach((group: SearchResultGroup) => {
      group.results.forEach((item) => items.push(item));
    });
    return items;
  }, [groups]);

  const staleLoading = staleLoadingOverlay && refreshing && flatResults.length > 0;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = html.style.overflow;
    document.body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      html.style.overflow = prevHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    setHighlightIndex(flatResults.length ? 0 : -1);
  }, [flatResults]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (!flatResults.length || staleLoading) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightIndex((i) => (i + 1) % flatResults.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightIndex((i) => (i <= 0 ? flatResults.length - 1 : i - 1));
      } else if (event.key === "Enter" && highlightIndex >= 0) {
        event.preventDefault();
        navigateTo(flatResults[highlightIndex]);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [flatResults, highlightIndex, onClose, staleLoading]);

  function navigateTo(item: SearchResultItem) {
    addRecent(item);
    onClose();
    onOpen(item);
  }

  function toggleType(type: SearchEntityType) {
    setTypes((prev) => {
      if (prev.includes(type)) {
        const next = prev.filter((t) => t !== type);
        return next.length ? next : prev;
      }
      return [...prev, type];
    });
  }

  function onBackdropMouseDown(event: MouseEvent) {
    backdropPointerDown.current = event.target === event.currentTarget;
  }

  function onBackdropMouseUp(event: MouseEvent) {
    if (backdropPointerDown.current && event.target === event.currentTarget) {
      onClose();
    }
    backdropPointerDown.current = false;
  }

  // Relocate modal to document.body so nav pagelet overflow/z-index cannot clip the overlay.
  return createPortal(
    <div
      class="fios-overlay"
      onMouseDown={onBackdropMouseDown}
      onMouseUp={onBackdropMouseUp}
      data-fios-portal
    >
      <div
        ref={dialogRef}
        class="fios-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="FacilIQ search"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="fios-search-row">
          <input
            ref={inputRef}
            type="search"
            class="fios-search-input"
            placeholder="Search for properties, projects, and contractors..."
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            autoComplete="off"
            spellcheck={false}
          />
          <span class="fios-search-hint">Press / to search</span>
        </div>

        <div class="fios-chips-row">
          <span class="fios-section-label">Browse</span>
          <div class="fios-chips">
            {ENTITY_CHIPS.map((chip) => (
              <button
                key={chip.type}
                type="button"
                class={`fios-chip ${types.includes(chip.type) ? "fios-chip-active" : ""}`}
                onClick={() => toggleType(chip.type)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div class="fios-error" role="alert">
            {error}
          </div>
        ) : null}

        {hasQuery ? (
          <ResultList
            groups={groups}
            loading={loading}
            refreshing={refreshing}
            staleLoadingOverlay={staleLoadingOverlay}
            highlightIndex={highlightIndex}
            flatResults={flatResults}
            onSelect={navigateTo}
            onHighlight={setHighlightIndex}
          />
        ) : (
          <div class="fios-columns">
            <section class="fios-column">
              <div class="fios-column-head">
                <span class="fios-section-label">Recent</span>
              </div>
              {recents.length ? (
                <ul class="fios-list">
                  {recents.map((item) => (
                    <li key={item.id + item.type}>
                      <ResultListItem item={item} onSelect={navigateTo} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p class="fios-empty">Your recent searches will appear here.</p>
              )}
            </section>
          </div>
        )}

        <p class="fios-tip">
          Tip: Search by name, number, address, or description. Use ↑↓ to browse results and Enter
          to open.
        </p>
      </div>
    </div>,
    document.body,
  );
}
