/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { Printer, Search } from "lucide-preact";
import type { ActionItem, ColumnKey, Filters, GroupBy, Sort, SortKey } from "./types";
import { COLUMNS, DEFAULT_FILTERS, DEFAULT_GROUP_BY, DEFAULT_HIDDEN_COLUMNS, GROUP_BY_OPTIONS } from "./lib/filterOptions";
import {
  applyFilters,
  clearAll,
  distinct,
  filterChips,
  filtersToRemember,
  groupRows,
  restoreActionItemFilters,
  sortRows,
  summarize,
} from "./lib/actionItemsView";
import {
  NO_TABLE_PREFS,
  TablePrefsGate,
  useRememberedColumns,
  useRememberedFilters,
  type TablePrefsApi,
} from "../table-preact/report";
import { FilterPanel } from "./components/FilterPanel";
import { ColumnsMenu, ExportMenu, type ExportFormat } from "./components/Menus";
import { buildExportTable, download, exportFilename, toCsv, toXlsx } from "./lib/exportItems";
import { SummaryCards } from "./components/SummaryCards";
import { ItemsTable } from "./components/ItemsTable";
import { NotesDialog } from "./components/NotesDialog";
import { CLASSIC_ORIGIN } from "../../lib/classic";

const TITLE = "Action Items";
const SUBTITLE = "Every action item you can see, with time open and time to resolve.";
/** Table id for /b/tablePrefs. */
const TABLE_ID = "actionItems";
// Ticket # is always shown.
const TOGGLEABLE: ColumnKey[] = COLUMNS.map((column) => column.key).filter((key) => key !== "ticket");
const DEFAULT_VISIBLE = TOGGLEABLE.filter((key) => !DEFAULT_HIDDEN_COLUMNS.includes(key));

interface AppProps {
  items: ActionItem[];
  /** Assigned to options from the server; rows add anyone missing. */
  people: string[];
  /** Property options from the server; rows add anyone missing. */
  properties: string[];
  now: Date;
  prefs?: TablePrefsApi;
}

/** Reports › Action Items: one report page, opening with no filters, no grouping and the filters closed. */
export function App({ items, people, properties, now, prefs = NO_TABLE_PREFS }: AppProps) {
  const choices = useMemo(
    () => ({
      people: distinct(items, (item) => item.assignedTo, people),
      creators: distinct(items, (item) => item.createdBy),
      properties: distinct(items, (item) => item.property, properties),
    }),
    [items, people, properties],
  );
  const [filters, setFilters] = useState<Filters>(() =>
    prefs.rememberFilters ? restoreActionItemFilters(prefs.initial.filters, choices) : DEFAULT_FILTERS,
  );
  const remembered = useMemo(() => filtersToRemember(filters, now), [filters, now]);
  useRememberedFilters(prefs, remembered);
  const [panelOpen, setPanelOpen] = useState(false);
  const [groupBy, setGroupBy] = useState<GroupBy>(DEFAULT_GROUP_BY);
  const { visibleKeys, setVisibleKeys, reset: resetColumns } = useRememberedColumns(prefs, TOGGLEABLE, DEFAULT_VISIBLE);
  const hidden = useMemo(() => TOGGLEABLE.filter((key) => !visibleKeys.has(key)), [visibleKeys]);
  const setHidden = (next: ColumnKey[]) => setVisibleKeys(new Set(TOGGLEABLE.filter((key) => !next.includes(key))));
  const [sort, setSort] = useState<Sort>({ key: "ticket", dir: "asc" });
  const [notesFor, setNotesFor] = useState<ActionItem | null>(null);

  const patch = (partial: Partial<Filters>) => setFilters((current) => ({ ...current, ...partial }));

  const rows = useMemo(() => sortRows(applyFilters(items, filters, now), sort, now), [items, filters, now, sort]);
  // Clicking the sorted column flips its direction; another column starts ascending.
  const sortBy = (key: SortKey) =>
    setSort((current) => (current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  const summary = useMemo(() => summarize(rows, filters.agingHours, now), [rows, filters.agingHours, now]);
  const groups = useMemo(() => groupRows(rows, groupBy), [rows, groupBy]);
  const chips = filterChips(filters, now);

  const exportAs = (format: ExportFormat, includeLink: boolean) => {
    if (format === "pdf") {
      // The print styles keep the title, chips, stat boxes and table.
      window.print();
      return;
    }
    const table = buildExportTable({
      groups,
      groupBy,
      hidden,
      includeLink,
      // GitSite port: item urls are classic Relate paths, so the export Link column points at the classic site.
      origin: CLASSIC_ORIGIN,
      agingHours: filters.agingHours,
      now,
    });
    const name = exportFilename(TITLE, format, new Date());
    if (format === "csv") download(name, "﻿" + toCsv(table), "text/csv;charset=utf-8");
    else download(name, toXlsx(table), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  };

  return (
    <div class="air-page">
      <header class="air-header">
        <div class="air-header__row">
          <div class="air-header__titles">
            <h1 class="air-title">{TITLE}</h1>
            <p class="air-subtitle">{SUBTITLE}</p>
          </div>
          <div class="air-header__actions">
            <button type="button" class="air-btn" onClick={() => window.print()}>
              <Printer size={16} strokeWidth={2} aria-hidden={true} />
              Print
            </button>
          </div>
        </div>
      </header>

      <FilterPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        filters={filters}
        onPatch={patch}
        chips={chips}
        onClearAll={() => setFilters(clearAll(filters))}
        rememberFilters={prefs.rememberFilters}
        onRememberFiltersChange={(on) => prefs.setRememberFilters(on, remembered)}
        choices={choices}
        today={now}
        controls={
          <>
            <label class="air-search">
              <Search size={16} strokeWidth={2} aria-hidden={true} class="air-search__icon" />
              <input
                type="search"
                class="air-search__input"
                placeholder="Search items and notes"
                aria-label="Search items and notes"
                value={filters.search}
                onInput={(event) => patch({ search: (event.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <ColumnsMenu hidden={hidden} onChange={setHidden} onReset={resetColumns} />
            <ExportMenu rowCount={rows.length} onExport={exportAs} />
          </>
        }
      />

      <SummaryCards summary={summary} agingHours={filters.agingHours} />

      <div class="air-list-head">
        <h2 class="air-list-head__count">
          {rows.length} action {rows.length === 1 ? "item" : "items"}
        </h2>
        <div class="air-groupby">
          <span class="air-muted" id="air-groupby-label">
            Group by
          </span>
          <div class="air-segmented" role="radiogroup" aria-labelledby="air-groupby-label">
            {GROUP_BY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={groupBy === option.value}
                class={"air-segmented__option" + (groupBy === option.value ? " air-segmented__option--active" : "")}
                onClick={() => setGroupBy(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ItemsTable
        groups={groups}
        hidden={hidden}
        sort={sort}
        onSort={sortBy}
        agingHours={filters.agingHours}
        now={now}
        onViewNotes={setNotesFor}
      />

      {notesFor ? <NotesDialog item={notesFor} onClose={() => setNotesFor(null)} /> : null}
    </div>
  );
}

/** The report as mounted on the page: waits for this user's remembered columns and filters first. */
export function AppPage(props: Omit<AppProps, "prefs">) {
  return <TablePrefsGate tableId={TABLE_ID}>{(prefs) => <App {...props} prefs={prefs} />}</TablePrefsGate>;
}
