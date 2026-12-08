/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { Printer } from "lucide-preact";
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
  toggleColumnKey,
} from "../table-preact/report";
import { statusStyle } from "../projects-search/shared/statusBadge";
import { statusBadgeStyle } from "../claims/lib/statusPill";
import type { PropertyProjectRow, PropertyProjectsPayload } from "./types";
import {
  DEFAULT_FILTERS,
  GROUPS,
  HIDDEN_BY_DEFAULT,
  MONEY_KEYS,
  cellText,
  csvColumns,
  filterProjects,
  groupLabel,
  moneyText,
  propertyColumns,
  sortProjects,
  statusOptions,
  typeChoices,
  type PropertyFilters,
} from "./view";

/*
 * GitSite port of faciliq-relate-apps apps/merge-reports/vanilla/shared/propertyProjects
 * PropertyProjects.tsx: a property's Capex Details or R&M Details tab. Changes from the classic
 * page: the Expected Date range is a prop the route keeps (classic reloaded the page with
 * ?from=&to=), rows open the SPA project page (classic: window.location to the Relate edit page),
 * and "+ Capex Project" opens the SPA new-project page, which has the asset picker (classic: a
 * SweetAlert asset dialog posting to /b/propertyAssets).
 */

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
  pendingWith: "200px",
  assignedContractor: "220px",
  budget: "130px",
  estimate: "130px",
  contractedAmount: "170px",
  expectedDate: "150px",
  finalCost: "130px",
};

/**
 * Project type pills: any number on; none on means every type. Drawn twice, above the filter panel
 * and inside it, from the same state, so a click in one shows in the other.
 */
function TypePills({ id, options, selected, onChange }: { id: string; options: string[]; selected: string[]; onChange: (types: string[]) => void }) {
  return (
    <div class="ap-filter-field">
      <span class="ap-filters-popover__label" id={id}>
        Project type
      </span>
      <div class="pp-type-pills" role="group" aria-labelledby={id}>
        {options.map((type) => {
          const on = selected.includes(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              class={"pp-type-pill" + (on ? " pp-type-pill--on" : "")}
              onClick={() => onChange(on ? selected.filter((t) => t !== type) : [...selected, type])}
            >
              {type}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface PropertyProjectsProps {
  payload: PropertyProjectsPayload;
  /** A new Expected Date range: the route reloads the rows for it. */
  onRange: (from: string, to: string) => void;
  /** Open a row (an SPA path in viewUrl). */
  onOpen: (path: string) => void;
  /** "+ Capex Project" / "+ R&M Project". */
  onCreate: () => void;
}

/** Capex Details or R&M Details on a property, in the CapEx project report's table. */
export function PropertyProjects({ payload, onRange, onOpen, onCreate }: PropertyProjectsProps) {
  const { rows, source, from, to, viewOnly, error } = payload;
  const pageColumns = useMemo(() => propertyColumns(source), [source]);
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
        width: widths[column.key],
        minWidth: widths[column.key],
        ...(MONEY_KEYS.has(column.key)
          ? { sum: (row: PropertyProjectRow) => row[column.key as "estimate"], formatTotal: (total: number) => moneyText(total) }
          : {}),
        render: (row: PropertyProjectRow) =>
          column.key === "ticketNumber" ? <TicketLink text={row.ticketNumber} href={row.viewUrl} />
            : column.key === "status" ? <StatusPill status={row.status} />
            : <CellText value={cellText(row, column.key)} />,
      })),
    [pageColumns, widths],
  );
  const toggleable = useMemo(() => pageColumns.slice(1).map((column) => column.key as string), [pageColumns]);

  const [filters, setFilters] = useState<PropertyFilters>(DEFAULT_FILTERS);
  const [search, setSearch] = useState("");
  // Closed by default; the Project type pills above it stay in view.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(() => new Set(toggleable.filter((key) => !HIDDEN_BY_DEFAULT.has(key))));
  // Opens sorted by status, from "Proposed not submitted" to "Completed, closed".
  const [sortKey, setSortKey] = useState<string | null>("status");
  const [sortDir, setSortDir] = useState(1);
  const [range, setRange] = useState({ from, to });

  const filtered = useMemo(() => filterProjects(rows, filters, search, pageColumns), [rows, filters, search, pageColumns]);
  const columns = useMemo(() => filterVisibleColumns(tableColumns, toggleable, visibleKeys), [tableColumns, toggleable, visibleKeys]);
  // The org's full picklists (not only what is in range), plus any value stored on a row.
  const typeOptions = useMemo(() => typeChoices(payload.typeOptions, rows), [payload.typeOptions, rows]);
  const statusChoices = useMemo(() => statusOptions(payload.statusOptions, rows), [payload.statusOptions, rows]);
  const year = new Date().getFullYear();
  const setTypes = (types: string[]) => setFilters((f) => ({ ...f, types }));
  const title = source === "capex" ? "Capex Details" : "R&M Details";

  const chips = [
    { id: "date", label: `Expected Date: ${formatDateRangeLabel(from, to)}`, onRemove: () => onRange(`${year}-01-01`, `${year}-12-31`) },
    ...(filters.group !== "all" ? [{ id: "group", label: `Projects: ${groupLabel(filters.group)}`, onRemove: () => setFilters((f) => ({ ...f, group: "all" as const })) }] : []),
    ...(filters.types.length ? [{ id: "types", label: `Project type: ${filters.types.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, types: [] })) }] : []),
    ...(filters.statuses.length ? [{ id: "statuses", label: `Status: ${filters.statuses.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, statuses: [] })) }] : []),
    ...(filters.excludedStatuses.length
      ? [{ id: "statuses-x", label: `Status: not ${filters.excludedStatuses.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, excludedStatuses: [] })) }]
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

      <TypePills id="pp-type-label-top" options={typeOptions} selected={filters.types} onChange={setTypes} />

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={chips}
        onClearAll={() => setFilters({ ...DEFAULT_FILTERS, group: "all" })}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder={source === "capex" ? "Search Capex projects" : "Search R&M projects"} />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={toggleable}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={(key) => setVisibleKeys((current) => toggleColumnKey(current, key))}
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
                  onChange={(next) => {
                    setRange(next);
                    if (next.from && next.to) onRange(next.from, next.to);
                  }}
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
              <TypePills id="pp-type-label" options={typeOptions} selected={filters.types} onChange={setTypes} />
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
            </div>
          </div>
        </div>
      </FilterPanel>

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
        emptyMessage="No projects match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "project" : "projects"}`}
        onRowClick={(row) => {
          if (row.viewUrl) onOpen(row.viewUrl);
        }}
      />
    </div>
  );
}
