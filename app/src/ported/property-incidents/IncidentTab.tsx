/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { Pencil, Printer } from "lucide-preact";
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
import type { IncidentRow, IncidentTabPayload } from "./types";
import { COLUMNS, EMPTY_FILTERS, cellText, choices, csvColumns, filterIncidents, rowActions, sortIncidents, type IncidentFilters } from "./view";

/** The shared status pill (shared/statusBadge.ts); plain text when the status is unknown. */
function StatusCell({ status }: { status: string }) {
  const style = statusStyle("incident", status);
  if (!style) return <CellText value={status} />;
  return <span class="fqStatusBadge" style={statusBadgeStyle(style.tone)}>{style.label}</span>;
}

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Partial<Record<string, string>> = {
  ticketNumber: "220px",
  date: "150px",
  propertyName: "170px",
  propertyNumber: "170px",
  types: "220px",
  tenantName: "180px",
  description: "300px",
  status: "150px",
  pendingWith: "200px",
  dateCompleted: "150px",
  actions: "80px",
};

/** Edit, as the old list's pencil; a click does not open the row. No Delete: the platform refuses it from this tab (wdxg9fk0d2). */
function Actions({ row, viewOnly }: { row: IncidentRow; viewOnly: boolean }) {
  const can = rowActions(row, viewOnly);
  if (!can.edit) return <CellText value="" />;
  return (
    <div class="ir-actions" onClick={(event) => event.stopPropagation()}>
      <a class="ap-icon-btn" href={row.editUrl} title="Edit" aria-label={`Edit ${row.ticketNumber || "incident report"}`}>
        <Pencil {...ICON} />
      </a>
    </div>
  );
}

/** Incident Reports on a property, in the CapEx project report's table. */
export function IncidentTab({ payload, onRange, onCreate, onOpen }: {
  payload: IncidentTabPayload;
  /** A new Date of incident range (the SPA saves it and reads the rows again). */
  onRange: (from: string, to: string) => void;
  onCreate: () => void;
  onOpen: (row: IncidentRow) => void;
}) {
  const { rows, from, to, viewOnly, error } = payload;
  const reloadWithRange = onRange;
  // The ticket is never cut: it takes what its longest value needs, and Description gives way.
  const widths = useMemo<Partial<Record<string, string>>>(() => {
    const fit = fitTicketColumn(rows.map((row) => row.ticketNumber), { ticketPx: parseFloat(WIDTHS.ticketNumber!), descriptionPx: parseFloat(WIDTHS.description!) });
    return { ...WIDTHS, ticketNumber: fit.ticket, description: fit.description };
  }, [rows]);
  const tableColumns = useMemo<TableColumn<IncidentRow>[]>(
    () =>
      COLUMNS.map((column) => ({
        key: column.key as keyof IncidentRow & string,
        label: column.label,
        width: widths[column.key],
        minWidth: widths[column.key],
        sortable: column.key !== "actions",
        render: (row: IncidentRow) =>
          column.key === "ticketNumber" ? (
            <TicketLink text={row.ticketNumber} href={row.viewUrl} />
          ) : column.key === "actions" ? (
            <Actions row={row} viewOnly={viewOnly} />
          ) : column.key === "status" ? (
            <StatusCell status={row.status} />
          ) : (
            <CellText value={cellText(row, column.key)} />
          ),
      })),
    [viewOnly, widths],
  );
  const toggleable = useMemo(() => COLUMNS.slice(1).map((column) => column.key as string), []);

  const [filters, setFilters] = useState<IncidentFilters>(EMPTY_FILTERS);
  const [search, setSearch] = useState("");
  // Open by default (Capex Details and R&M Details now start closed; this tab was not asked to).
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(() => new Set(toggleable));
  // Newest incident first.
  const [sortKey, setSortKey] = useState<string | null>("date");
  const [sortDir, setSortDir] = useState(-1);
  const [range, setRange] = useState({ from, to });

  const filtered = useMemo(() => filterIncidents(rows, filters, search), [rows, filters, search]);
  const columns = useMemo(() => filterVisibleColumns(tableColumns, toggleable, visibleKeys), [tableColumns, toggleable, visibleKeys]);
  const typeChoices = useMemo(() => choices(rows.flatMap((row) => row.typeList)), [rows]);
  const statusChoices = useMemo(() => choices(rows.map((row) => row.status)), [rows]);
  const pendingChoices = useMemo(() => choices(rows.map((row) => row.pendingWith)), [rows]);
  const year = new Date().getFullYear();

  const listChip = (id: string, name: string, values: string[], not: boolean, clear: Partial<IncidentFilters>) =>
    values.length ? [{ id, label: `${name}: ${not ? "not " : ""}${values.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, ...clear })) }] : [];
  const chips = [
    { id: "date", label: `Date of incident: ${formatDateRangeLabel(from, to)}`, onRemove: () => reloadWithRange(`${year}-01-01`, `${year}-12-31`) },
    ...listChip("types", "Type of incident", filters.types, false, { types: [] }),
    ...listChip("types-x", "Type of incident", filters.excludedTypes, true, { excludedTypes: [] }),
    ...listChip("statuses", "Status", filters.statuses, false, { statuses: [] }),
    ...listChip("statuses-x", "Status", filters.excludedStatuses, true, { excludedStatuses: [] }),
    ...listChip("pending", "Pending with", filters.pendingWith, false, { pendingWith: [] }),
    ...listChip("pending-x", "Pending with", filters.excludedPendingWith, true, { excludedPendingWith: [] }),
  ];

  function toggleSort(key: string) {
    if (key === "actions") return;
    if (key === sortKey) setSortDir((dir) => -dir);
    else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  function exportList(includeLink: boolean) {
    const shown = sortKey ? sortIncidents(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: csvColumns(visibleKeys),
      link: includeLink ? { label: "Report link", url: (row) => row.viewUrl, origin: window.location.origin } : undefined,
    });
    downloadCsv(exportFilename("Incident Reports", "incident-reports"), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">Incident Reports</h1>
            </div>
          </div>
          <div class="ap-report-header__actions">
            {/* Print lived in the platform's title bar, which this tab hides (see styles.css). */}
            <button type="button" class="ap-toolbar-btn" onClick={printPage}>
              <Printer {...ICON} />
              Print
            </button>
            {viewOnly ? null : (
              // The platform's own button (Bootstrap btn-default), as the old page and Capex Details have it.
              <button type="button" class="btn btn-default customButton" onClick={onCreate}>
                <span class="boldPlus">+</span> IR
              </button>
            )}
          </div>
        </div>
      </header>

      {error ? (
        <div class="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Data load warning: {error}</div>
      ) : null}

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={chips}
        onClearAll={() => setFilters(EMPTY_FILTERS)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search incident reports" />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={toggleable}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={(key) => setVisibleKeys((current) => toggleColumnKey(current, key))}
            />
            <ExportMenu disabled={filtered.length === 0} title="Export the incident reports in this list" linkLabel="Report link" onExport={exportList} />
          </>
        }
      >
        <div class="ap-filter-groups">
          <div class="ap-filter-group" role="group" aria-labelledby="ir-group-scope">
            <h3 class="ap-filter-group__title" id="ir-group-scope">
              Scope
            </h3>
            <div class="ap-filter-group__fields">
              <div class="ap-filter-field">
                <span class="ap-filters-popover__label">Date of incident</span>
                <DateRangePicker
                  from={range.from}
                  to={range.to}
                  label="Date of incident"
                  onChange={(next) => {
                    setRange(next);
                    if (next.from && next.to) reloadWithRange(next.from, next.to);
                  }}
                />
              </div>
            </div>
          </div>
          <div class="ap-filter-group" role="group" aria-labelledby="ir-group-report">
            <h3 class="ap-filter-group__title" id="ir-group-report">
              Incident
            </h3>
            <div class="ap-filter-group__fields">
              <CheckboxDropdown
                id="ir-type"
                label="Type of incident"
                options={typeChoices}
                selected={filters.types}
                excluded={filters.excludedTypes}
                onChange={(types, excludedTypes) => setFilters((f) => ({ ...f, types, excludedTypes }))}
                placeholder="All types"
                emptyMessage="No types."
              />
              <CheckboxDropdown
                id="ir-status"
                label="Status"
                options={statusChoices}
                selected={filters.statuses}
                excluded={filters.excludedStatuses}
                onChange={(statuses, excludedStatuses) => setFilters((f) => ({ ...f, statuses, excludedStatuses }))}
                placeholder="All statuses"
                emptyMessage="No statuses."
              />
              <CheckboxDropdown
                id="ir-pending"
                label="Pending with"
                options={pendingChoices}
                selected={filters.pendingWith}
                excluded={filters.excludedPendingWith}
                onChange={(pendingWith, excludedPendingWith) => setFilters((f) => ({ ...f, pendingWith, excludedPendingWith }))}
                placeholder="Anyone"
                emptyMessage="No one is pending."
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
        controlledSort={{ sortKey: sortKey as keyof IncidentRow & string, sortDir, toggleSort }}
        sortRows={sortIncidents}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No incident reports match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "incident report" : "incident reports"}`}
        onRowClick={onOpen}
      />
    </div>
  );
}
