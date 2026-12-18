/** @jsxImportSource preact */
import { SearchResultGroup, SearchResultItem } from "../../shared/contract";
import { ResultListItem } from "./ResultListItem";

interface ResultListProps {
  groups: SearchResultGroup[];
  loading: boolean;
  refreshing?: boolean;
  staleLoadingOverlay?: boolean;
  highlightIndex: number;
  flatResults: SearchResultItem[];
  onSelect: (item: SearchResultItem) => void;
  onHighlight: (index: number) => void;
}

export function ResultList({
  groups,
  loading,
  refreshing = false,
  staleLoadingOverlay = false,
  highlightIndex,
  flatResults,
  onSelect,
  onHighlight,
}: ResultListProps) {
  const pending = loading || refreshing;

  if (pending && !flatResults.length) {
    return <p class="fios-status">Searching…</p>;
  }

  if (!pending && !flatResults.length) {
    return <p class="fios-empty">No results found.</p>;
  }

  const staleLoading = staleLoadingOverlay && refreshing && flatResults.length > 0;

  let runningIndex = -1;

  return (
    <div
      class={`fios-results-wrap ${staleLoading ? "fios-results-stale-loading" : ""}`}
      aria-busy={staleLoading ? "true" : undefined}
    >
      <div class="fios-results">
        {groups.map((group) =>
          group.results.length ? (
            <section key={group.type} class="fios-result-group">
              <div class="fios-result-group-head">
                <span class="fios-section-label">{group.label}</span>
                <span class="fios-result-count">
                  {group.total}
                  {group.hasMore ? "+" : ""}
                </span>
              </div>
              <ul class="fios-list">
                {group.results.map((item) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const active = !staleLoading && idx === highlightIndex;
                  return (
                    <li key={item.id + item.type}>
                      <ResultListItem
                        item={item}
                        active={active}
                        onSelect={onSelect}
                        onHighlight={() => onHighlight(idx)}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null,
        )}
      </div>
      {staleLoading ? (
        <div class="fios-results-stale-overlay" aria-hidden="true">
          <span class="fios-results-stale-spinner" />
        </div>
      ) : null}
    </div>
  );
}
