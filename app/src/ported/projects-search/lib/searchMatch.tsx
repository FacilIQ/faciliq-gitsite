/** @jsxImportSource preact */
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { ProjectTableRow } from "../types";

export interface SearchMatchState {
  /** The search the rows were filtered by. */
  query: string;
  /** Mark matched text in shown cells. The "Matched in" line does not depend on it. */
  highlight: boolean;
  /** Searchable columns, in table order. */
  columns: ReadonlyArray<{ key: string; label: string }>;
  /** Keys of the columns on screen. */
  visibleKeys: ReadonlySet<string>;
}

export const SearchMatchContext = createContext<SearchMatchState>({
  query: "",
  highlight: false,
  columns: [],
  visibleKeys: new Set(),
});

function includesQuery(value: unknown, q: string): boolean {
  return value != null && String(value).toLowerCase().includes(q);
}

/** Start/end pairs for every case-insensitive occurrence of `query` in `text`. */
export function matchRanges(text: string, query: string): Array<[number, number]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const lower = text.toLowerCase();
  // Some characters change length when lowercased; offsets would no longer line up.
  if (lower.length !== text.length) return [];
  const ranges: Array<[number, number]> = [];
  for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, at + q.length)) {
    ranges.push([at, at + q.length]);
  }
  return ranges;
}

/** The notes cell shows a count. A search matches the note text behind it. */
function columnSearchText(row: ProjectTableRow, key: string): unknown {
  if (key === "internalNoteCount") return row.internalNoteSearch;
  return (row as unknown as Record<string, unknown>)[key];
}

/** Hidden columns a row matched in, when no shown column matches. */
export function hiddenMatchLabels(row: ProjectTableRow, state: SearchMatchState): string[] {
  const q = state.query.trim().toLowerCase();
  if (!q) return [];
  const hidden: string[] = [];
  for (const column of state.columns) {
    if (!includesQuery(columnSearchText(row, column.key), q)) continue;
    if (state.visibleKeys.has(column.key)) return [];
    hidden.push(column.label);
  }
  return hidden;
}

/** Characters kept before a match when the start of the text is dropped. */
const SNIPPET_LEAD = 16;

/**
 * The text to show so the first match is not cut off by the cell's ellipsis. When the match
 * starts past `SNIPPET_LEAD`, the text starts at a word a little before it, behind "…".
 */
export function matchSnippet(text: string, query: string): { text: string; ranges: Array<[number, number]> } {
  const ranges = matchRanges(text, query);
  const first = ranges[0]?.[0] ?? 0;
  if (first <= SNIPPET_LEAD) return { text, ranges };
  const target = first - SNIPPET_LEAD;
  const space = text.indexOf(" ", target);
  const cut = space !== -1 && space < first ? space + 1 : target;
  const shift = cut - 1;
  return {
    text: "…" + text.slice(cut),
    ranges: ranges.map(([start, end]) => [start - shift, end - shift]),
  };
}

export function HighlightText({ text: full }: { text: string }) {
  const { query, highlight } = useContext(SearchMatchContext);
  if (!highlight) return <>{full}</>;
  const { text, ranges } = matchSnippet(full, query);
  if (ranges.length === 0) return <>{text}</>;
  const parts = [];
  let from = 0;
  for (const [start, end] of ranges) {
    if (start > from) parts.push(text.slice(from, start));
    parts.push(<mark class="ap-search-mark">{text.slice(start, end)}</mark>);
    from = end;
  }
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}

/** Dot on the notes button when highlighting is on and the row's notes match. */
export function NoteMatchDot({ row }: { row: ProjectTableRow }) {
  const { query, highlight } = useContext(SearchMatchContext);
  const q = query.trim().toLowerCase();
  if (!highlight || !q || !includesQuery(row.internalNoteSearch, q)) return null;
  return <span class="ap-notes-btn__match" title="Notes match the search" />;
}

/** "Matched in Description" under a row whose match is not on screen. */
export function HiddenMatchNote({
  row,
  visibleKeys,
}: {
  row: ProjectTableRow;
  visibleKeys?: ReadonlySet<string>;
}) {
  const state = useContext(SearchMatchContext);
  const labels = hiddenMatchLabels(row, visibleKeys ? { ...state, visibleKeys } : state);
  if (labels.length === 0) return null;
  const text = `Matched in ${labels.join(", ")}`;
  return (
    <span class="ap-match-note" title={text}>
      {text}
    </span>
  );
}
