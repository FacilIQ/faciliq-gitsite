/*
 * GitSite port of faciliq-relate-apps apps/merge-reports/vanilla/shared/propertyProjects/PropertyProjects.tsx
 * as Config runs it (branch deploy/no-profile-repair-and-maintenance-config). Changes: the Expected
 * Date range's rows, row clicks and "+ Capex Project" go through props (PropertyProjectsActions), and the
 * rows may arrive with their notes and unit heads already read (initialEnrichment).
 */
/** @jsxImportSource preact */
import { statusStyle } from "../projects-search/shared/statusBadge";
import { statusBadgeStyle } from "../claims/lib/statusPill";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { MessageSquareText, Printer } from "lucide-preact";
import { FilterPanel, VirtualDataTable, fitTicketColumn, printPage, type TableColumn } from "../table-preact";
import {
  CellText,
  CheckboxDropdown,
  ColumnVisibilityMenu,
  DateRangePicker,
  ExportMenu,
  SearchField,
  TicketLink,
  buildCsv,
  downloadCsv,
  exportFilename,
  filterVisibleColumns,
  formatDateRangeLabel,
  NO_TABLE_PREFS,
  TablePrefsGate,
  useRememberedColumns,
  useRememberedFilters,
  type TablePrefsApi,
} from "../table-preact/report";
import { ProjectNotesDialog } from "../projects-search/components/ProjectNotesDialog";
import { subStatusFilterOptions } from "../projects-search/lib/projectFilters";
import type { Project, ProjectTableRow } from "../projects-search/types";
import type { Enrichment } from "./projectEnrichment";
import { createRangeLoader, type DateRange } from "./reload";
import type { PropertyProjectRow, PropertyProjectsPayload } from "./types";
import {
  DEFAULT_FILTERS,
  GROUPS,
  hiddenByDefault,
  MONEY_KEYS,
  cellText,
  csvColumns,
  filterProjects,
  groupLabel,
  moneyText,
  propertyColumns,
  restoreFilters,
  sortProjects,
  statusOptions,
  typeChoices,
  typeCounts,
  type PropertyFilters,
} from "./view";

/** Project status pill (shared/statusBadge.ts); plain text when the status is unknown. */
function StatusPill({ status }: { status: string }) {
  const style = statusStyle("project", status);
  if (!style) return <CellText value={status} />;
  return <span class="fqStatusBadge" style={statusBadgeStyle(style.tone)}>{style.label}</span>;
}

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Partial<Record<string, string>> = {
  ticketNumber: "150px",
  createdDate: "150px",
  type: "190px",
  createdBy: "170px",
  description: "280px",
  asset: "200px",
  status: "190px",
  subStatus: "180px",
  pendingWith: "200px",
  assignedContractor: "220px",
  budget: "130px",
  estimate: "130px",
  contractedAmount: "170px",
  expectedDate: "150px",
  finalCost: "130px",
  propertyName: "220px",
  propertyNumber: "120px",
  unit: "180px",
  supervisor: "180px",
  priority: "120px",
  internalNoteCount: "170px",
  completionDate: "150px",
  source: "110px",
};

const TITLE_WIDTH = "190px";

/** Internal Notes, as on the CapEx report: "View Notes (n)" opens the report's notes dialog. */
function NotesCell({ row, onOpen }: { row: PropertyProjectRow; onOpen: (row: PropertyProjectRow) => void }) {
  if (row.internalNoteCount == null) return <CellText value="" />;
  const count = row.internalNoteCount;
  return (
    <button
      type="button"
      class={"ap-notes-btn" + (count > 0 ? " ap-notes-btn--active" : "")}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(row);
      }}
    >
      {count > 0 ? <MessageSquareText size={14} strokeWidth={2} aria-hidden={true} /> : null}
      {count > 0 ? `View Notes (${count})` : "No notes"}
    </button>
  );
}

/**
 * Project type pills: any number on; none on means every type. Drawn twice, above the filter panel
 * and inside it, from the same state, so a click in one shows in the other.
 */
function TypePills({
  id,
  options,
  counts,
  selected,
  onChange,
}: {
  id: string;
  options: string[];
  counts: Record<string, number>;
  selected: string[];
  onChange: (types: string[]) => void;
}) {
  return (
    <div class="ap-filter-field">
      <span class="ap-filters-popover__label" id={id}>
        Project type
      </span>
      <div class="pp-type-pills" role="group" aria-labelledby={id}>
        {options.map((type) => {
          const on = selected.includes(type);
          const count = counts[type] ?? 0;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              aria-label={`${type}, ${count} ${count === 1 ? "project" : "projects"}`}
              class={"pp-type-pill" + (on ? " pp-type-pill--on" : "")}
              onClick={() => onChange(on ? selected.filter((t) => t !== type) : [...selected, type])}
            >
              {type}
              <span class="pp-type-pill__count">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Capex Details or R&M Details on a property, in the CapEx project report's table. */
/** Table id for /b/tablePrefs: one saved layout and filter set per tab. */
export function propertyTableId(source: PropertyProjectsPayload["source"]): string {
  return source === "capex" ? "capexDetails" : "rmDetails";
}

/** One range's rows, with their notes and unit heads (one report endpoint read gives both). */
export interface RangeRows {
  rows: PropertyProjectRow[];
  enrichment: Enrichment | null;
  error: string | null;
}

/** GitSite: what the classic page did with window.location and its create dialog. */
export interface PropertyProjectsActions {
  /** Reads a new Expected Date range (classic asked for its own page again with ?from=&to=). */
  onLoadRange: (range: DateRange) => Promise<RangeRows>;
  /** Open a row: its viewUrl is the SPA project page. */
  onOpen: (href: string) => void;
  /** "+ Capex Project" / "+ R&M Project": the SPA new-project page, which has the asset picker. */
  onCreate: () => void;
  /** The rows were read with the report endpoint already: notes and unit heads come with them. */
  initialEnrichment?: Enrichment | null;
}

export function PropertyProjects({ payload, prefs = NO_TABLE_PREFS, onLoadRange, onOpen, onCreate, initialEnrichment = null }: { payload: PropertyProjectsPayload; prefs?: TablePrefsApi } & PropertyProjectsActions) {
  const { source, from, to, viewOnly } = payload;
  // A new Expected Date range reloads only these rows (reload.ts), so the page and the other filters keep their place.
  // `loaded` changes only when a range's rows arrive.
  const [loaded, setLoaded] = useState(payload);
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  const [error, setError] = useState(payload.error ?? null);
  const [enrichment, setEnrichment] = useState<Enrichment | null>(initialEnrichment);
  const onLoadRangeRef = useRef(onLoadRange);
  onLoadRangeRef.current = onLoadRange;
  const [rows, setRows] = useState(payload.rows);
  const [notesProject, setNotesProject] = useState<Project | null>(null);
  const [reloading, setReloading] = useState(false);
  // True only on a render where the rows are swapped (a reload or the notes arriving): the table then keeps its scroll.
  const shownRows = useRef(rows);
  const keepTableScroll = rows !== shownRows.current;
  useLayoutEffect(() => {
    shownRows.current = rows;
  });
  const titles = useMemo(() => enrichment?.titles ?? [], [enrichment]);
  const pageColumns = useMemo(() => propertyColumns(source, titles), [source, titles]);
  const openNotes = (row: PropertyProjectRow) => {
    const project = enrichment?.byId.get(row.id);
    if (project) setNotesProject(project);
  };
  // The ticket is never cut: it takes what its longest value needs, and Description gives way.
  const widths = useMemo<Partial<Record<string, string>>>(() => {
    const fit = fitTicketColumn(rows.map((row) => row.ticketNumber), { ticketPx: parseFloat(WIDTHS.ticketNumber!), descriptionPx: parseFloat(WIDTHS.description!) });
    return { ...WIDTHS, ticketNumber: fit.ticket, description: fit.description };
  }, [rows]);
  const tableColumns = useMemo<TableColumn<PropertyProjectRow>[]>(
    () =>
      pageColumns.map((column) => ({
        key: column.key,
        label: column.label,
        width: widths[column.key] ?? (column.key.startsWith("title:") ? TITLE_WIDTH : undefined),
        minWidth: widths[column.key] ?? (column.key.startsWith("title:") ? TITLE_WIDTH : undefined),
        ...(MONEY_KEYS.has(column.key)
          ? { sum: (row: PropertyProjectRow) => row[column.key as "estimate"], formatTotal: (total: number) => moneyText(total) }
          : {}),
        render: (row: PropertyProjectRow) =>
          column.key === "ticketNumber" ? <TicketLink text={row.ticketNumber} href={row.viewUrl} />
            : column.key === "status" ? <StatusPill status={row.status} />
            : column.key === "internalNoteCount" ? <NotesCell row={row} onOpen={openNotes} />
            : <CellText value={cellText(row, column.key)} />,
      })),
    [pageColumns, widths, enrichment],
  );
  const toggleable = useMemo(() => pageColumns.slice(1).map((column) => column.key as string), [pageColumns]);

  // The org's full picklists (not only what is in range), plus any value stored on a row.
  const typeOptions = useMemo(() => typeChoices(payload.typeOptions, rows, payload.hiddenTypeOptions), [payload.typeOptions, payload.hiddenTypeOptions, rows]);
  // Every project in the date range, whatever the other filters.
  const counts = useMemo(() => typeCounts(typeOptions, rows), [typeOptions, rows]);
  const statusChoices = useMemo(() => statusOptions(payload.statusOptions, rows), [payload.statusOptions, rows]);
  const subStatusChoices = useMemo(() => subStatusFilterOptions(payload.subStatusOptions), [payload.subStatusOptions]);
  const [filters, setFilters] = useState<PropertyFilters>(() =>
    prefs.rememberFilters ? restoreFilters(prefs.initial.filters, typeOptions, statusChoices, subStatusChoices) : DEFAULT_FILTERS,
  );
  useRememberedFilters(prefs, filters);
  const [search, setSearch] = useState("");
  // Closed by default; the Project type pills above it stay in view.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const defaultColumns = useMemo(() => toggleable.filter((key) => !hiddenByDefault(key)), [toggleable]);
  const { visibleKeys, toggle: toggleColumn, reset: resetColumns } = useRememberedColumns(prefs, toggleable, defaultColumns);
  // Opens sorted by Ticket # ascending, as the CapEx and R&M reports do.
  const [sortKey, setSortKey] = useState<string | null>("ticketNumber");
  const [sortDir, setSortDir] = useState(1);
  const [range, setRange] = useState({ from, to });

  const filtered = useMemo(() => filterProjects(rows, filters, search, pageColumns), [rows, filters, search, pageColumns]);
  const columns = useMemo(() => filterVisibleColumns(tableColumns, toggleable, visibleKeys), [tableColumns, toggleable, visibleKeys]);
  const year = new Date().getFullYear();
  const setTypes = (types: string[]) => setFilters((f) => ({ ...f, types }));
  const title = source === "capex" ? "Capex Details" : "R&M Details";

  /** One request at a time (reload.ts createRangeLoader); its handlers read only refs and setters, so one loader serves every render. */
  const loadRange = useRef<((range: DateRange) => void) | null>(null);
  if (!loadRange.current) {
    loadRange.current = createRangeLoader((next) => onLoadRangeRef.current(next), {
      start: () => setReloading(true),
      apply: (next, fresh) => {
        // Notes and unit heads come with the rows here.
        setEnrichment(fresh.enrichment);
        setRows(fresh.rows);
        setLoaded((current) => ({ ...current, rows: fresh.rows, from: next.from, to: next.to }));
        setError(fresh.error ?? null);
      },
      fail: (e) => {
        // The rows did not change, so the range goes back to the one they show.
        setRange({ from: loadedRef.current.from, to: loadedRef.current.to });
        setError(e instanceof Error ? e.message : String(e));
      },
      idle: () => setReloading(false),
    });
  }
  const thisYear = { from: `${year}-01-01`, to: `${year}-12-31` };

  /**
   * One range for the chip and the panel picker; loads once both ends are set. Clear date (both ends
   * emptied at once) means this year, the server's default; emptying them one by one is still editing.
   */
  function applyRange(next: DateRange) {
    if (!next.from && !next.to && range.from && range.to) next = thisYear;
    setRange(next);
    if (next.from && next.to) loadRange.current!(next);
  }

  const rangeLabel = `Expected Date: ${formatDateRangeLabel(range.from, range.to)}`;
  const chips = [
    {
      id: "date",
      label: rangeLabel,
      // The visible range opens the same picker as the filter panel, from the same state.
      content: <DateRangePicker from={range.from} to={range.to} label="Expected Date" triggerText={rangeLabel} onChange={applyRange} />,
      onRemove: () => applyRange(thisYear),
    },
    ...(filters.group !== "all" ? [{ id: "group", label: `Projects: ${groupLabel(filters.group)}`, onRemove: () => setFilters((f) => ({ ...f, group: "all" as const })) }] : []),
    ...(filters.types.length ? [{ id: "types", label: `Project type: ${filters.types.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, types: [] })) }] : []),
    ...(filters.statuses.length ? [{ id: "statuses", label: `Status: ${filters.statuses.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, statuses: [] })) }] : []),
    ...(filters.excludedStatuses.length
      ? [{ id: "statuses-x", label: `Status: not ${filters.excludedStatuses.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, excludedStatuses: [] })) }]
      : []),
    ...(filters.subStatuses.length ? [{ id: "sub-statuses", label: `Sub status: ${filters.subStatuses.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, subStatuses: [] })) }] : []),
    ...(filters.excludedSubStatuses.length
      ? [{ id: "sub-statuses-x", label: `Sub status: not ${filters.excludedSubStatuses.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, excludedSubStatuses: [] })) }]
      : []),
  ];

  function toggleSort(key: string) {
    if (key === sortKey) setSortDir((dir) => -dir);
    else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  function exportList(includeLink: boolean) {
    const shown = sortKey ? sortProjects(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: csvColumns(pageColumns, visibleKeys),
      link: includeLink ? { label: "Project link", url: (row) => row.viewUrl, origin: window.location.origin } : undefined,
    });
    downloadCsv(exportFilename(title, "projects"), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h2 class="ap-page-title">{title}</h2>
            </div>
          </div>
          <div class="ap-report-header__actions">
                        <button type="button" class="ap-toolbar-btn" onClick={printPage}>
              <Printer {...ICON} />
              Print
            </button>
            {viewOnly ? null : (
              <button type="button" class="pp-add-btn" onClick={onCreate}>
                <b>+</b> {source === "capex" ? "Capex Project" : "R&M Project"}
              </button>
            )}
          </div>
        </div>
      </header>

      {error ? (
        <div class="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Data load warning: {error}</div>
      ) : null}

      <TypePills id="pp-type-label-top" options={typeOptions} counts={counts} selected={filters.types} onChange={setTypes} />

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={chips}
        onClearAll={() => setFilters({ ...DEFAULT_FILTERS, group: "all" })}
        rememberFilters={prefs.rememberFilters}
        onRememberFiltersChange={(on) => prefs.setRememberFilters(on, filters)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder={source === "capex" ? "Search Capex projects" : "Search R&M projects"} />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={toggleable}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={toggleColumn}
              onReset={resetColumns}
            />
            <ExportMenu disabled={filtered.length === 0} title="Export the projects in this list" linkLabel="Project link" onExport={exportList} />
          </>
        }
      >
        <div class="ap-filter-groups">
          <div class="ap-filter-group" role="group" aria-labelledby="pp-group-scope">
            <h3 class="ap-filter-group__title" id="pp-group-scope">
              Scope
            </h3>
            <div class="ap-filter-group__fields">
              <div class="ap-filter-field">
                <span class="ap-filters-popover__label">Expected Date</span>
                <DateRangePicker
                  from={range.from}
                  to={range.to}
                  label="Expected Date"
                  onChange={applyRange}
                />
              </div>
              <div class="ap-filter-field">
                <span class="ap-filters-popover__label" id="pp-group-label">
                  Projects
                </span>
                <div class="ap-segmented" role="radiogroup" aria-labelledby="pp-group-label">
                  {GROUPS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={filters.group === option.value}
                      class={"ap-segmented__option" + (filters.group === option.value ? " ap-segmented__option--active" : "")}
                      onClick={() => setFilters((f) => ({ ...f, group: option.value }))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div class="ap-filter-group" role="group" aria-labelledby="pp-group-type">
            <h3 class="ap-filter-group__title" id="pp-group-type">
              Project
            </h3>
            <div class="ap-filter-group__fields">
              <TypePills id="pp-type-label" options={typeOptions} counts={counts} selected={filters.types} onChange={setTypes} />
              <CheckboxDropdown
                id="pp-status"
                label="Status"
                options={statusChoices}
                selected={filters.statuses}
                excluded={filters.excludedStatuses}
                onChange={(statuses, excludedStatuses) => setFilters((f) => ({ ...f, statuses, excludedStatuses }))}
                placeholder="All statuses"
                emptyMessage="No statuses."
              />
              {subStatusChoices.length > 0 ? (
                <CheckboxDropdown
                  id="pp-sub-status"
                  label="Sub status"
                  options={subStatusChoices}
                  selected={filters.subStatuses}
                  excluded={filters.excludedSubStatuses}
                  onChange={(subStatuses, excludedSubStatuses) => setFilters((f) => ({ ...f, subStatuses, excludedSubStatuses }))}
                  placeholder="All sub statuses"
                  emptyMessage="No sub statuses."
                />
              ) : null}
            </div>
          </div>
        </div>
      </FilterPanel>

      <div class={"min-w-0" + (reloading ? " ap-table-reloading" : "")} aria-busy={reloading ? "true" : undefined}>
        <VirtualDataTable
          rows={filtered}
          columns={columns}
          rowId="id"
          rowHeight={72}
          minVisibleRows={6}
          loadDelayMs={0}
          showSearchBar={false}
          searchDebounceMs={0}
          controlledSearch={{ query: "", onQueryChange: setSearch }}
          controlledSort={{ sortKey: sortKey as keyof PropertyProjectRow & string, sortDir, toggleSort }}
          sortRows={sortProjects}
          viewKey={`${sortKey ?? ""}\0${sortDir}`}
          keepScrollOnRowsChange={keepTableScroll}
          busy={reloading}
          emptyMessage="No projects match these filters or search."
          countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "project" : "projects"}`}
          onRowClick={(row) => {
            // The old rows stay visible while a new range loads; they are not opened then.
            if (row.viewUrl && !reloading) onOpen(row.viewUrl);
          }}
        />
      </div>
      {notesProject ? (
        <ProjectNotesDialog
          project={notesProject as ProjectTableRow}
          onClose={() => setNotesProject(null)}
          onPosted={(count) =>
            setRows((current) => current.map((row) => (row.id === notesProject.id ? { ...row, internalNoteCount: count } : row)))
          }
        />
      ) : null}
    </div>
  );
}

/** The tab as mounted on the page: waits for this user's remembered columns and filters first. */
export function PropertyProjectsPage({ payload, ...actions }: { payload: PropertyProjectsPayload } & PropertyProjectsActions) {
  return (
    <TablePrefsGate tableId={propertyTableId(payload.source)}>
      {(prefs) => <PropertyProjects payload={payload} prefs={prefs} {...actions} />}
    </TablePrefsGate>
  );
}
