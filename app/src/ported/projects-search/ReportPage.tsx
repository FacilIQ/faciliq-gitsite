/** @jsxImportSource preact */
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { spaNavigate, spaProjectPath } from "./lib/spaLinks";
import { Highlighter, Search } from "lucide-preact";
import {
  fitTicketColumn,
  RememberFiltersToggle,
  printPage,
  setPrintShortcutGuard,
  VirtualDataTable,
  RowCache,
  sumColumn,
  usePrintMode,
  withColumnWidths,
} from "../table-preact";
import {
  ColumnVisibilityMenu,
  filterVisibleColumns,
  isToggleableColumnKey,
  orderedColumnKeys,
  type ToggleableColumnKey,
} from "./components/ColumnVisibilityMenu";
import {
  ColumnResetLink,
  NO_TABLE_PREFS,
  useRememberedFilters,
  type TablePrefsApi,
} from "../table-preact/report";
import { ExportMenu } from "./components/ExportMenu";
import { ProjectFilterPanel, type AppliedFilterChip } from "./components/ProjectFilterPanel";
import { ProjectFiltersPopover } from "./components/ProjectFiltersPopover";
import { ProjectMobileCard } from "./components/ProjectMobileCard";
import { ExpectedDateRangePicker } from "./components/ExpectedDateRangePicker";
import { ReportHeader } from "./components/ReportHeader";
import { ProjectNotesDialog } from "./components/ProjectNotesDialog";
import { sourceLabel } from "./components/SourceSegmented";
import { buildProjectsCsv, downloadCsv, exportFilename } from "./lib/exportProjects";
import { buildProjectColumns, PROJECT_COLUMN_WIDTHS } from "./lib/projectColumns";
import { applyNoteSearchOverrides } from "./lib/projectNotes";
import { formatDateRangeLabel } from "./lib/projectDate";
import { fullSetEnabled } from "./lib/fullSet";
import { usableFilterLabel } from "./lib/displayText";
import {
  applyProjectFilters,
  buildProjectFilterChips,
  collectKnownLabelsFromRows,
  countPanelProjectFilters,
  EMPTY_PROJECT_FILTERS,
  withoutHiddenPropertyTypes,
  subStatusFilterOptions,
  withoutHiddenPreviousOwnerships,
  withoutHiddenSubStatuses,
  listFilterIds,
  supervisorFilterOptions,
  withDiscoveredLabels,
  type ProjectFilters,
} from "./lib/projectFilters";
import { PRIORITY_OPTIONS, STATUS_OPTIONS, TYPE_OPTIONS } from "./lib/staticFilterOptions";
import { useFilterCatalog } from "./lib/useFilterCatalog";
import {
  hasReportStateInUrl,
  readFiltersFromUrl,
  readVisibleColumnsFromUrl,
  syncFiltersAndColumnsToUrl,
} from "./lib/projectUrlState";
import {
  cloneSnapshot,
  snapshotsEqual,
  type SavedReport,
  type SavedReportSnapshot,
} from "./lib/savedReports";
import type { SavedReportsApi } from "./lib/useSavedReports";
import { useMediaQuery } from "./lib/useMediaQuery";
import { applyRemembered, dropStaleFilters, type RememberedFilters } from "./lib/rememberedView";
import { PROJECT_PAGE_SIZE } from "./lib/projectPageParams";
import { sparseProjectRows } from "./lib/projectPages";
import {
  alignRowsToSlots,
  applyProjectView,
  serializeProjectView,
  sortTieGroups,
  type ProjectView,
} from "./lib/projectView";
import { useProjectPages, useTabDataset } from "./lib/useProjectPages";
import { HiddenMatchNote, SearchMatchContext, type SearchMatchState } from "./lib/searchMatch";
import type { Project, ProjectTableRow, ProjectTabId } from "./types";

export type ReportDoc = {
  id: string;
  kind: "preset" | "saved" | "new";
  name: string;
  description: string | null;
  snapshot: SavedReportSnapshot;
  saved: SavedReport | null;
};

const SEARCH_DEBOUNCE_MS = 300;

function ignoreRowRequest(): void {}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, value]);
  return debounced;
}

const HIGHLIGHT_STORAGE_KEY = "ap-search-highlight";

/** Whether to mark search matches in cells. On unless the user turned it off. */
function useHighlightSetting(): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(HIGHLIGHT_STORAGE_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const toggle = useCallback(() => {
    setOn((current) => {
      const next = !current;
      try {
        localStorage.setItem(HIGHLIGHT_STORAGE_KEY, next ? "on" : "off");
      } catch {
        // private mode: the choice lasts for this page only
      }
      return next;
    });
  }, []);
  return [on, toggle];
}

function projectCountLabel(total: number): string {
  return `${total.toLocaleString()} ${total === 1 ? "project" : "projects"}`;
}

function initialView(doc: ReportDoc, prefs: TablePrefsApi): SavedReportSnapshot {
  const base = cloneSnapshot(doc.snapshot);
  // The URL wins (a reload keeps unsaved edits); otherwise the user's remembered columns and filters.
  if (!hasReportStateInUrl()) return applyRemembered(base, prefs.initial);
  // Reload keeps unsaved edits: the URL carries filters/columns; source and sort come from the report.
  const fromUrl = readFiltersFromUrl(window.location.search, { defaultDates: false });
  const visible = readVisibleColumnsFromUrl();
  return {
    ...base,
    filters: {
      ...fromUrl,
      unitLabels: { ...base.filters.unitLabels },
      peopleLabels: { ...base.filters.peopleLabels },
    },
    columns: orderedColumnKeys(visible),
  };
}

function projectNoteSearchText(row: ProjectTableRow): string {
  return row.internalNoteSearch ?? "";
}

function buildCacheKey(tab: ProjectTabId, filters: ProjectFilters, rows: ProjectTableRow[]): string {
  const firstId = rows.length > 0 ? rows[0].id : "";
  const lastId = rows.length > 0 ? rows[rows.length - 1]?.id ?? "" : "";
  return JSON.stringify({ tab, filters, len: rows.length, firstId, lastId });
}

export interface ReportDataProps {
  projects?: Project[];
  error?: string | null;
  loading?: boolean;
  deferred?: boolean;
  initialComplete?: boolean;
}

interface ReportPageProps extends ReportDataProps {
  doc: ReportDoc;
  savedReports: SavedReportsApi;
  onBack: () => void;
  onSavedAs: (id: string) => void;
  onRemoved: () => void;
  /** This report's remembered columns and filters; a saved report gets none. */
  prefs?: TablePrefsApi;
}

export function ReportPage({
  doc,
  savedReports,
  onBack,
  onSavedAs,
  onRemoved,
  prefs = NO_TABLE_PREFS,
  projects: initialProjects = [],
  error: initialError = null,
  loading: initialLoading = false,
  initialComplete = false,
}: ReportPageProps) {
  const isMobile = useMediaQuery("screen and (max-width: 767px)");
  const printing = usePrintMode();
  const [searchQuery, setSearchQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [view, setView] = useState<SavedReportSnapshot>(() => initialView(doc, prefs));
  const [notesProject, setNotesProject] = useState<ProjectTableRow | null>(null);
  const [noteOverrides, setNoteOverrides] = useState<Map<string, { count: number; searchText: string }>>(
    () => new Map(),
  );
  const closeNotes = useCallback(() => setNotesProject(null), []);
  const notePosted = useCallback((projectId: string, count: number, searchText: string) => {
    setNoteOverrides((current) => {
      const next = new Map(current);
      next.set(projectId, { count, searchText });
      return next;
    });
  }, []);
  const rowCache = useMemo(() => new RowCache<ProjectTableRow[]>(48), []);

  const activeTab = view.tab;
  const visibleColumnKeys = useMemo(() => new Set(view.columns), [view.columns]);
  const sortKey = view.sortKey as (keyof ProjectTableRow & string) | null;
  const sortDir = view.sortDir;
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), SEARCH_DEBOUNCE_MS);
  const serverPaging = !initialComplete;

  const dirty = !snapshotsEqual(doc.snapshot, view);

  function patchView(partial: Partial<SavedReportSnapshot>) {
    setView((current) => ({ ...current, ...partial }));
  }

  const filterCatalog = useFilterCatalog(initialComplete ? initialProjects : null);
  const catalog = filterCatalog.catalog;
  // A remembered, saved or URL Property type value is ignored while the dropdown is hidden.
  const appliedFilters = useMemo(
    () =>
      catalog
        ? withoutHiddenSubStatuses(
            withoutHiddenPreviousOwnerships(withoutHiddenPropertyTypes(view.filters, catalog.propertyTypes), catalog.previousOwnerships),
            catalog.subStatuses,
          )
        : view.filters,
    [catalog, view.filters],
  );
  const reportTitles = catalog?.reportTitles;
  const columns = useMemo(
    () => buildProjectColumns({ onViewNotes: setNotesProject, titles: reportTitles }),
    [reportTitles],
  );
  const visibleColumns = useMemo(
    () => filterVisibleColumns(columns, visibleColumnKeys),
    [columns, visibleColumnKeys],
  );
  const toggleableKeys = useMemo(
    () => columns.map((column) => column.key).filter(isToggleableColumnKey),
    [columns],
  );

  // Remember my filters: every change is saved, Clear all included.
  const rememberedFilters = useMemo<RememberedFilters>(
    () => ({ tab: activeTab, filters: appliedFilters }),
    [activeTab, appliedFilters],
  );
  useRememberedFilters(prefs, rememberedFilters);

  // Search covers every column, so hiding one never changes which projects match. The note
  // column holds a count; notes are searched by their text instead.
  const searchKeys = useMemo(
    () => columns.map((column) => column.key).filter((key) => key !== "internalNoteCount"),
    [columns],
  );
  const hiddenSearchKeys = useMemo(
    () => searchKeys.filter((key) => !visibleColumns.some((column) => column.key === key)),
    [searchKeys, visibleColumns],
  );
  const tableSearchText = useCallback(
    (row: ProjectTableRow) =>
      [projectNoteSearchText(row), ...hiddenSearchKeys.map((key) => (row as unknown as Record<string, unknown>)[key] ?? "")].join("\n"),
    [hiddenSearchKeys],
  );

  const [highlightMatches, toggleHighlightMatches] = useHighlightSetting();
  const searchMatch = useMemo<SearchMatchState>(
    () => ({
      query: debouncedSearch,
      highlight: highlightMatches,
      columns: columns.map((column) => ({ key: column.key, label: column.label })),
      visibleKeys: new Set(visibleColumns.map((column) => column.key)),
    }),
    [columns, debouncedSearch, highlightMatches, visibleColumns],
  );

  const projectView = useMemo<ProjectView>(
    () => ({
      source: activeTab,
      sortKey,
      sortDir,
      filters: appliedFilters,
      search: debouncedSearch,
      searchKeys,
    }),
    [activeTab, appliedFilters, debouncedSearch, searchKeys, sortDir, sortKey],
  );
  const projectViewKey = serializeProjectView(projectView);
  // Every project in the tab is one remote read each (about 31 s for 6,500 rows on a large org, minutes on
  // larger ones), so opening a report loads the server's first page only. The rest is read once
  // something needs it: totals, export, print, the supervisor list, or a search.
  const [fullSetRequested, setFullSetRequested] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    ({ kind: "export"; link: boolean } | { kind: "print" }) & { viewKey: string }
  | null>(null);
  // Server search reads every property's notes for each page, close to the cost of the whole tab
  // and paid again per term, so search waits for the tab and runs here. Field filters stay on the
  // server, where a filtered page costs a fraction of the tab.
  const searchWaits = serverPaging && projectView.search.length > 0;
  const dataset = useTabDataset({
    tab: activeTab,
    enabled: fullSetEnabled({ initialComplete, requested: fullSetRequested, searchWaits }),
    // Only the Invoice state filter reads paid/pending flags, and reading them writes blank invoices.
    withInvoices: appliedFilters.invoiceState != null,
  });
  const waitForDataset = searchWaits && !dataset.complete && !dataset.error;
  const retryDataset = dataset.retry;
  const datasetFailed = dataset.error != null;
  // After a failed load the same click starts it again.
  const requestFullSet = useCallback(() => {
    if (datasetFailed) retryDataset();
    setFullSetRequested(true);
  }, [datasetFailed, retryDataset]);

  // A note posted here counts toward search before the next full load brings it back.
  const tabScopedRows = useMemo(() => {
    const rows = initialComplete
      ? initialProjects.filter((project) => activeTab === "all" || project.source === activeTab)
      : dataset.rows;
    return applyNoteSearchOverrides(rows, noteOverrides);
  }, [activeTab, dataset.rows, initialComplete, initialProjects, noteOverrides]);

  const localViewRows = useMemo(
    () => (initialComplete || dataset.complete ? applyProjectView(tabScopedRows, projectView) : null),
    [dataset.complete, initialComplete, projectView, tabScopedRows],
  );
  // Views first opened after the whole tab is here never touch the server.
  const serverViews = useRef(new Set<string>());
  const pagesEnabled =
    serverPaging &&
    !waitForDataset &&
    !(searchWaits && localViewRows != null) &&
    (localViewRows == null || serverViews.current.has(projectViewKey));
  if (pagesEnabled) serverViews.current.add(projectViewKey);
  const pages = useProjectPages({ view: projectView, enabled: pagesEnabled });
  // The ticket is never cut: it takes what its longest loaded value needs, and Description gives way.
  const ticketWidths = useMemo(() => {
    const tickets = [...tabScopedRows, ...pages.slots].map((row) => row?.ticketNumber);
    const fit = fitTicketColumn(tickets, {
      ticketPx: parseFloat(PROJECT_COLUMN_WIDTHS.ticketNumber),
      descriptionPx: parseFloat(PROJECT_COLUMN_WIDTHS.description),
    });
    return { ticketNumber: fit.ticket, description: fit.description };
  }, [pages.slots, tabScopedRows]);
  // The first shown cell says where a row matched when the match is in a hidden column or a note.
  const tableColumns = useMemo(
    () =>
      withColumnWidths(visibleColumns, ticketWidths).map((column, index) =>
        index === 0
          ? {
              ...column,
              render: (row: ProjectTableRow, rowIndex: number) => (
                <>
                  {column.render ? column.render(row, rowIndex) : String(row[column.key] ?? "")}
                  <HiddenMatchNote row={row} />
                </>
              ),
            }
          : column,
      ),
    [ticketWidths, visibleColumns],
  );
  // A view already on screen switches to local rows only when every shown row keeps its place.
  // The result is kept per view, so a server page landing later cannot reshuffle it.
  const adopted = useRef(new Map<string, { source: ProjectTableRow[]; rows: ProjectTableRow[] }>());
  const localRows = useMemo(() => {
    if (!localViewRows) return null;
    if (!pagesEnabled) return localViewRows;
    const kept = adopted.current.get(projectViewKey);
    if (kept && kept.source === tabScopedRows) return kept.rows;
    const aligned = alignRowsToSlots(localViewRows, pages.slots, pages.total, sortTieGroups(projectView));
    if (aligned) adopted.current.set(projectViewKey, { source: tabScopedRows, rows: aligned });
    // A printout cannot show skeleton rows for slots the server pages have not filled.
    return aligned ?? (printing ? localViewRows : null);
  }, [localViewRows, pages.slots, pages.total, pagesEnabled, printing, projectView, projectViewKey, tabScopedRows]);
  const usePages = serverPaging && !waitForDataset && localRows == null;

  const error = (usePages ? pages.error : null) ?? dataset.error ?? initialError;
  const loading = initialComplete
    ? initialLoading
    : waitForDataset
      ? true
      : usePages
        ? pages.loading
        : serverPaging
          ? false
          : !dataset.complete;
  const fullSetLoading = !dataset.complete && !dataset.error && (fullSetRequested || searchWaits);
  const rowsArriving = !initialComplete && ((usePages && pages.fetching) || fullSetLoading);

  // Status, type, and priority are the form picklists. Property, ownership, unit, asset,
  // and user lists come from the property tree and user profiles. Supervisors start as
  // profile names, then add every name stored on a loaded project.
  // Names on projects the page has not loaded join the list once the full set is read.
  const supervisorsStillArriving = !initialComplete && !dataset.complete && !dataset.error && fullSetRequested;

  const filterOptions = useMemo(() => {
    const units = [...(catalog?.units ?? [])];
    const people = [...(catalog?.people ?? [])];
    const unitIds = new Set(units.map((unit) => unit.id));
    const peopleIds = new Set(people.map((person) => person.id));
    for (const id of listFilterIds(appliedFilters, "unitIds")) {
      const label = appliedFilters.unitLabels?.[id];
      if (label && !unitIds.has(id)) {
        units.unshift({ id, label, depth: 0 });
        unitIds.add(id);
      }
    }
    for (const id of listFilterIds(appliedFilters, "peopleIds")) {
      const label = appliedFilters.peopleLabels?.[id];
      if (label && !peopleIds.has(id)) {
        people.unshift({ id, label });
        peopleIds.add(id);
      }
    }
    return {
      statuses: STATUS_OPTIONS,
      types: TYPE_OPTIONS,
      priorities: PRIORITY_OPTIONS,
      properties: catalog?.properties ?? [],
      supervisors: supervisorFilterOptions(
        catalog?.supervisors ?? [],
        [...tabScopedRows, ...pages.slots],
        listFilterIds(appliedFilters, "supervisors"),
      ),
      assets: catalog?.assets ?? [],
      ownershipEntities: catalog?.ownershipEntities ?? [],
      propertyTypes: catalog?.propertyTypes ?? [],
      previousOwnerships: catalog?.previousOwnerships ?? [],
      subStatuses: subStatusFilterOptions(catalog?.subStatuses),
      units,
      people,
    };
  }, [appliedFilters, catalog, pages.slots, tabScopedRows]);

  const filteredRows = useMemo(() => {
    const cacheKey = buildCacheKey(activeTab, appliedFilters, tabScopedRows);
    return rowCache.get(cacheKey, () => applyProjectFilters(tabScopedRows, appliedFilters));
  }, [activeTab, appliedFilters, rowCache, tabScopedRows]);
  const datasetReady = initialComplete || dataset.complete;
  // Remembered values that no longer exist are dropped once the org's filter lists and the whole tab have loaded
  // (supervisor options include the supervisors on rows).
  const staleChecked = useRef(!prefs.rememberFilters);
  useEffect(() => {
    if (staleChecked.current || !catalog || !datasetReady) return;
    staleChecked.current = true;
    const next = dropStaleFilters(appliedFilters, {
      statuses: STATUS_OPTIONS,
      types: TYPE_OPTIONS,
      priorities: PRIORITY_OPTIONS,
      properties: catalog.properties,
      supervisors: supervisorFilterOptions(catalog.supervisors, tabScopedRows),
      assets: catalog.assets,
      ownershipEntities: catalog.ownershipEntities,
      propertyTypes: catalog.propertyTypes ?? [],
      previousOwnerships: catalog.previousOwnerships ?? [],
      subStatuses: subStatusFilterOptions(catalog.subStatuses),
      unitIds: catalog.units.map((unit) => unit.id),
      peopleIds: catalog.people.map((person) => person.id),
    });
    if (next) setView((current) => ({ ...current, filters: next }));
  }, [appliedFilters, catalog, datasetReady, tabScopedRows]);
  const virtualRowCount = usePages
    ? pages.total ?? pages.slots.length
    : localRows
      ? localRows.length
      : filteredRows.length;
  // Paged and local rows both arrive in the view's final order, so the table must not search or sort them.
  const tableRows = usePages
    ? (sparseProjectRows(pages.slots, virtualRowCount) as ProjectTableRow[])
    : localRows ?? filteredRows;
  const displayRows = useMemo(
    () => applyNoteSearchOverrides(tableRows, noteOverrides),
    [noteOverrides, tableRows],
  );
  // Paged rows are a partial list, so totals come from the whole tab put through the same view.
  const viewTotals = useMemo(() => {
    if (!localViewRows) return undefined;
    const totals = new Map<string, number>();
    for (const column of visibleColumns) {
      if (column.sum) totals.set(column.key, sumColumn(localViewRows, column.sum));
    }
    return totals;
  }, [localViewRows, visibleColumns]);

  // Labels come from every loaded row: the whole tab once it is read, else the pages on screen.
  const labelRows = useMemo(
    () => (tabScopedRows.length > 0 ? tabScopedRows : (pages.slots.filter(Boolean) as ProjectTableRow[])),
    [pages.slots, tabScopedRows],
  );
  const chipLabels = useMemo(() => {
    const units = new Map<string, string>();
    const people = new Map<string, string>();
    for (const unit of catalog?.units ?? []) {
      const name = usableFilterLabel(unit.id, unit.label);
      if (name) units.set(unit.id, name);
    }
    for (const person of catalog?.people ?? []) {
      const name = usableFilterLabel(person.id, person.label);
      if (name) people.set(person.id, name);
    }
    for (const row of labelRows) {
      for (const unit of row.unitPath ?? []) units.set(unit.id, unit.name);
      for (const person of row.people ?? []) {
        const title = person.title?.trim();
        people.set(person.id, title ? `${person.name} · ${title}` : person.name);
      }
    }
    return { units, people };
  }, [catalog, labelRows]);

  const filterChips = useMemo(
    () => buildProjectFilterChips(appliedFilters, chipLabels),
    [appliedFilters, chipLabels],
  );
  const sourceFiltered = activeTab !== "all";
  const panelFilterCount = countPanelProjectFilters(appliedFilters) + (sourceFiltered ? 1 : 0);

  const toggleSort = useCallback((key: keyof ProjectTableRow & string) => {
    setView((current) => {
      if (current.sortKey === key) {
        return { ...current, sortDir: -current.sortDir };
      }
      return { ...current, sortKey: key, sortDir: 1 };
    });
  }, []);

  const openProject = useCallback((row: ProjectTableRow) => {
    // GitSite port: open the record inside the SPA.
    const url = spaProjectPath(row);
    if (url) spaNavigate(url);
  }, []);

  const reportHasDates = Boolean(doc.snapshot.filters.expectedDateFrom || doc.snapshot.filters.expectedDateTo);
  useEffect(() => {
    syncFiltersAndColumnsToUrl(appliedFilters, visibleColumnKeys, { reportHasDates });
  }, [appliedFilters, reportHasDates, visibleColumnKeys]);

  const rememberLabels = savedReports.rememberLabels;
  const discoveredLabels = useMemo(() => {
    const fromRows = collectKnownLabelsFromRows(labelRows);
    for (const unit of catalog?.units ?? []) {
      const name = usableFilterLabel(unit.id, unit.label);
      if (name && !fromRows.units[unit.id]) fromRows.units[unit.id] = name;
    }
    for (const person of catalog?.people ?? []) {
      const name = usableFilterLabel(person.id, person.label);
      if (name && !fromRows.people[person.id]) fromRows.people[person.id] = name;
    }
    return fromRows;
  }, [catalog, labelRows]);
  useEffect(() => {
    if (labelRows.length === 0 && !catalog) return;
    const next = withDiscoveredLabels(appliedFilters, discoveredLabels);
    if (!next) return;
    setView((current) => ({ ...current, filters: next }));
    if (doc.kind === "saved") rememberLabels(doc.id, next);
  }, [appliedFilters, catalog, discoveredLabels, doc.id, doc.kind, labelRows.length, rememberLabels]);

  function toggleVisibleColumn(key: ToggleableColumnKey) {
    const next = new Set(view.columns);
    const hiding = next.has(key);
    if (hiding) {
      if (next.size <= 1) return;
      next.delete(key);
    } else {
      next.add(key);
    }
    setView((current) => ({
      ...current,
      columns: orderedColumnKeys(next),
      sortKey: hiding && current.sortKey === key ? null : current.sortKey,
      sortDir: hiding && current.sortKey === key ? 1 : current.sortDir,
    }));
    prefs.saveColumns(toggleableKeys, next);
  }

  /** Back to this report's default columns, and forget the remembered ones. */
  function resetColumns() {
    setView((current) => ({ ...current, columns: [...doc.snapshot.columns] }));
    prefs.resetColumns();
  }

  function exportReport(includeProjectLink: boolean) {
    const csv = buildProjectsCsv({
      rows: tabScopedRows,
      view: projectView,
      columns: visibleColumns,
      origin: window.location.origin,
      includeProjectLink,
    });
    downloadCsv(exportFilename(doc.name), csv);
  }

  const pendingViewKey = `${activeTab}|${projectViewKey}`;

  function requestExport(includeProjectLink: boolean) {
    if (pendingAction) return;
    if (datasetReady) {
      exportReport(includeProjectLink);
      return;
    }
    setPendingAction({ kind: "export", link: includeProjectLink, viewKey: pendingViewKey });
    requestFullSet();
  }

  function requestPrint() {
    if (pendingAction) return;
    if (datasetReady) {
      printPage();
      return;
    }
    setPendingAction({ kind: "print", viewKey: pendingViewKey });
    requestFullSet();
  }

  // Ctrl/Cmd+P would otherwise print the first page and blank rows for the rest.
  const printShortcut = useRef<() => boolean>(() => false);
  printShortcut.current = () => {
    if (datasetReady) return false;
    requestPrint();
    return true;
  };
  useEffect(() => {
    setPrintShortcutGuard(() => printShortcut.current());
    return () => setPrintShortcutGuard(null);
  }, []);

  // Export and Print wait for the full set, then run once it is here.
  useEffect(() => {
    if (!pendingAction) return;
    // A different tab or filter by the time the rows land is not what was asked for.
    if (dataset.error || pendingAction.viewKey !== pendingViewKey) {
      setPendingAction(null);
      return;
    }
    if (!datasetReady) return;
    setPendingAction(null);
    if (pendingAction.kind === "export") exportReport(pendingAction.link);
    else printPage();
  }, [dataset.error, datasetReady, pendingAction, pendingViewKey]);

  function renderSearchInput(className: string) {
    return (
      <div class={className}>
        <Search class="ap-search-field__icon" size={16} strokeWidth={2} aria-hidden={true} />
        <input
          type="text"
          placeholder="Search projects and notes"
          aria-label="Search projects"
          value={searchQuery}
          onInput={(e) => setSearchQuery((e.currentTarget as HTMLInputElement).value)}
          class="ap-search-field__input"
        />
        <button
          type="button"
          class={"ap-search-field__toggle" + (highlightMatches ? " ap-search-field__toggle--on" : "")}
          aria-pressed={highlightMatches}
          aria-label="Highlight matches"
          title={highlightMatches ? "Highlighting matches. Click to turn off." : "Highlight matches"}
          onClick={toggleHighlightMatches}
        >
          <Highlighter size={16} strokeWidth={2} aria-hidden={true} />
        </button>
      </div>
    );
  }

  const dateRangePicker = (
    <ExpectedDateRangePicker
      from={appliedFilters.expectedDateFrom}
      to={appliedFilters.expectedDateTo}
      onChange={({ from, to }) =>
        patchView({
          filters: { ...appliedFilters, expectedDateFrom: from, expectedDateTo: to },
        })
      }
    />
  );

  const printFilterLabels = [
    ...(sourceFiltered ? [`Source: ${sourceLabel(activeTab)}`] : []),
    ...filterChips.map((chip) => chip.label),
  ];
  const hasExpectedRange = Boolean(appliedFilters.expectedDateFrom || appliedFilters.expectedDateTo);

  const appliedChips: AppliedFilterChip[] = [
    ...(sourceFiltered
      ? [
          {
            id: "source",
            label: `Source: ${sourceLabel(activeTab)}`,
            onRemove: () => patchView({ tab: "all" }),
          },
        ]
      : []),
    ...(hasExpectedRange
      ? [
          {
            id: "expectedDate",
            label: `Expected: ${formatDateRangeLabel(appliedFilters.expectedDateFrom, appliedFilters.expectedDateTo)}`,
            onRemove: () =>
              patchView({ filters: { ...appliedFilters, expectedDateFrom: "", expectedDateTo: "" } }),
          },
        ]
      : []),
    ...filterChips.map((chip) => ({
      id: chip.id,
      label: chip.label,
      onRemove: () => patchView({ filters: chip.onRemove(appliedFilters) }),
    })),
  ];
  const printSummary = printing ? (
    <dl class="ap-print-meta">
      <div class="ap-print-meta__item">
        <dt>Filters</dt>
        <dd>{printFilterLabels.length > 0 ? printFilterLabels.join(" · ") : "None"}</dd>
      </div>
      {hasExpectedRange ? (
        <div class="ap-print-meta__item">
          <dt>Expected</dt>
          <dd>{formatDateRangeLabel(appliedFilters.expectedDateFrom, appliedFilters.expectedDateTo)}</dd>
        </div>
      ) : null}
      {searchQuery.trim() ? (
        <div class="ap-print-meta__item">
          <dt>Search</dt>
          <dd>“{searchQuery.trim()}”</dd>
        </div>
      ) : null}
      <div class="ap-print-meta__item">
        <dt>Printed</dt>
        <dd>{new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</dd>
      </div>
    </dl>
  ) : null;

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <ReportHeader
        doc={doc}
        view={view}
        dirty={dirty}
        printReady={datasetReady}
        onRequestPrint={requestPrint}
        printLoading={pendingAction?.kind === "print"}
        savedReports={savedReports}
        onBack={onBack}
        onReset={() => {
          setView(cloneSnapshot(doc.snapshot));
          prefs.resetColumns();
        }}
        onSavedAs={onSavedAs}
        onRemoved={onRemoved}
      />
      {printSummary}

      {error || filterCatalog.error ? (
        <div class="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error ? <div>Data load warning: {error}</div> : null}
          {filterCatalog.error ? <div>Filter lists didn't load: {filterCatalog.error}</div> : null}
        </div>
      ) : null}

      {isMobile ? (
        <div class="ap-mobile-toolbar">
          <div class="ap-mobile-toolbar__search-row">
            {renderSearchInput("ap-mobile-toolbar__search ap-search-field")}
            <ProjectFiltersPopover
              variant="mobile"
              appliedSource={activeTab}
              applied={appliedFilters}
              statusOptions={filterOptions.statuses}
              typeOptions={filterOptions.types}
              propertyOptions={filterOptions.properties}
              supervisorOptions={filterOptions.supervisors}
              priorityOptions={filterOptions.priorities}
              assetOptions={filterOptions.assets}
              unitOptions={filterOptions.units}
              peopleOptions={filterOptions.people}
              ownershipOptions={filterOptions.ownershipEntities}
              propertyTypeOptions={filterOptions.propertyTypes}
              previousOwnershipOptions={filterOptions.previousOwnerships}
              subStatusOptions={filterOptions.subStatuses}
              optionsLoading={filterCatalog.loading}
              supervisorOptionsLoading={supervisorsStillArriving}
              onSupervisorsOpen={requestFullSet}
              activeFilterCount={panelFilterCount}
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              onApply={(filters, tab) => patchView({ filters, tab })}
            />
            {dateRangePicker}
          </div>
          {doc.kind === "preset" ? (
            <RememberFiltersToggle
              checked={prefs.rememberFilters}
              onChange={(on) => prefs.setRememberFilters(on, rememberedFilters)}
            />
          ) : null}
        </div>
      ) : (
        <ProjectFilterPanel
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          chips={appliedChips}
          onClearAll={() => patchView({ filters: EMPTY_PROJECT_FILTERS, tab: "all" })}
          rememberFilters={prefs.rememberFilters}
          onRememberFiltersChange={doc.kind === "preset" ? (on) => prefs.setRememberFilters(on, rememberedFilters) : undefined}
          source={activeTab}
          onSourceChange={(tab) => patchView({ tab })}
          filters={appliedFilters}
          onChange={(filters) => patchView({ filters })}
          dateRange={dateRangePicker}
          statusOptions={filterOptions.statuses}
          typeOptions={filterOptions.types}
          propertyOptions={filterOptions.properties}
          supervisorOptions={filterOptions.supervisors}
          priorityOptions={filterOptions.priorities}
          assetOptions={filterOptions.assets}
          unitOptions={filterOptions.units}
          peopleOptions={filterOptions.people}
          ownershipOptions={filterOptions.ownershipEntities}
          propertyTypeOptions={filterOptions.propertyTypes}
          previousOwnershipOptions={filterOptions.previousOwnerships}
          subStatusOptions={filterOptions.subStatuses}
          optionsLoading={filterCatalog.loading}
          supervisorOptionsLoading={supervisorsStillArriving}
          onSupervisorsOpen={requestFullSet}
          controls={
            <>
              {renderSearchInput("ap-desktop-toolbar__search ap-search-field")}
              <ColumnVisibilityMenu
                columns={columns}
                visibleKeys={visibleColumnKeys}
                open={columnsMenuOpen}
                onOpenChange={setColumnsMenuOpen}
                onToggle={toggleVisibleColumn}
                trailing={doc.kind === "preset" ? <ColumnResetLink onReset={resetColumns} /> : undefined}
              />
              <ExportMenu
                disabled={pendingAction != null}
                title={
                  datasetReady
                    ? "Export the projects in this report"
                    : pendingAction != null
                      ? "Loading every project first"
                      : "Loads every project, then exports"
                }
                onExport={requestExport}
              />
            </>
          }
        />
      )}

      <SearchMatchContext.Provider value={searchMatch}>
        <VirtualDataTable
          rows={displayRows}
          columns={tableColumns}
          rowId="id"
          rowHeight={72}
          minVisibleRows={8}
          pageSize={PROJECT_PAGE_SIZE}
          loadDelayMs={0}
          loading={loading}
          rowCount={virtualRowCount}
          onNeedRows={serverPaging ? (usePages ? pages.needRows : ignoreRowRequest) : undefined}
          preserveRowSlots={true}
          viewKey={projectViewKey}
          searchPlaceholder="Search projects and notes"
          searchText={tableSearchText}
          emptyMessage="No projects match this report's filters or search."
          showSearchBar={false}
          searchDebounceMs={0}
          controlledSearch={{ query: debouncedSearch, onQueryChange: setSearchQuery }}
          controlledSort={{ sortKey, sortDir, toggleSort }}
          onRowClick={openProject}
          renderMobileCard={(row) => <ProjectMobileCard row={row} />}
          totalsReady={datasetReady}
          columnTotals={viewTotals}
          onRequestTotals={datasetReady ? undefined : requestFullSet}
          totalsLoading={fullSetLoading}
          countLabel={projectCountLabel}
          busy={rowsArriving}
        />
      </SearchMatchContext.Provider>

      {notesProject ? (
        <ProjectNotesDialog
          project={notesProject}
          onClose={closeNotes}
          onPosted={(count, searchText) => notePosted(notesProject.id, count, searchText)}
        />
      ) : null}
    </div>
  );
}
