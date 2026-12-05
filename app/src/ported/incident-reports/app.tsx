/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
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
import type { IncidentReportsPayload, IncidentRow } from "./types";
import { statusStyle } from "../projects-search/shared/statusBadge";
import { statusBadgeStyle } from "./lib/statusPill";
import { classicUrl, entryLink, openLink } from "./lib/spaLinks";
import type { ScopeParams } from "./lib/fetchReport";
import { RecordLinkCell } from "./RecordLinkCell";
import { INCIDENT_STATUSES, INCIDENT_TYPES } from "./lib/incidentTypes";
import {
  EMPTY_FILTERS,
  csvColumns,
  filterChips,
  filterIncidents,
  restoreIncidentFilters,
  sortIncidents,
  viewColumns,
  type IncidentFilters,
} from "./lib/incidentView";

/** The shared status pill (shared/statusBadge.ts); plain text when the status is unknown. */
function StatusCell({ status }: { status: string }) {
  const style = statusStyle("incident", status);
  if (!style) return <CellText value={status} />;
  return <span class="fqStatusBadge" style={statusBadgeStyle(style.tone)}>{style.label}</span>;
}

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Partial<Record<string, string>> = {
  ticketNumber: "130px",
  date: "160px",
  propertyName: "200px",
  propertyNumber: "150px",
  types: "200px",
  description: "280px",
  status: "130px",
  pendingApprovalFrom: "220px",
  completed: "220px",
  notifiedUsers: "220px",
  statusTimeline: "260px",
  pendingWith: "200px",
  pendingDate: "150px",
};

function FilterGroup({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <div class="ap-filter-group" role="group" aria-labelledby={id}>
      <h3 class="ap-filter-group__title" id={id}>
        {title}
      </h3>
      <div class="ap-filter-group__fields">{children}</div>
    </div>
  );
}

/** The incident report form's variable name on the property record (server reads `property.forms.incidentReport`). */
const INCIDENT_FORM = "incidentReport";

export interface AppProps {
  payload: IncidentReportsPayload;
  /** Router navigation for SPA paths. */
  navigate: (path: string) => void;
  /**
   * GitSite port: the classic page reloaded itself with `from`/`to`/`setlocation` in its query
   * string. Here the route keeps them in the SPA URL and refetches; "" clears one.
   */
  onScope: (params: Partial<ScopeParams>) => void;
  /** The SPA URL carries a date range or location. */
  hasScopeParams: boolean;
  prefs?: TablePrefsApi;
}

/** One Incident Reports page (All, High Priority, Insurance Related or Pending Approvals) in the CapEx report's table. */
export function App({ payload, navigate, onScope, hasScopeParams, prefs = NO_TABLE_PREFS }: AppProps) {
  const { rows, view, title, units, unit, from, to, users, error } = payload;
  const pageColumns = useMemo(() => viewColumns(view), [view]);
  // The ticket is never cut: it takes what its longest value needs, and Description gives way.
  const widths = useMemo<Partial<Record<string, string>>>(() => {
    const fit = fitTicketColumn(rows.map((row) => row.ticketNumber), { ticketPx: parseFloat(WIDTHS.ticketNumber!), descriptionPx: parseFloat(WIDTHS.description!) });
    return { ...WIDTHS, ticketNumber: fit.ticket, description: fit.description };
  }, [rows]);
  const tableColumns = useMemo<TableColumn<IncidentRow>[]>(
    () =>
      pageColumns.map((column) => ({
        key: column.key,
        label: column.label,
        width: widths[column.key],
        minWidth: widths[column.key],
        render: (row: IncidentRow) =>
          column.key === "ticketNumber" ? (
            <RecordLinkCell text={row.ticketNumber} link={entryLink(row.viewUrl, INCIDENT_FORM)} navigate={navigate} />
          ) : column.key === "status" ? (
            <StatusCell status={row.status} />
          ) : (
            <CellText value={row[column.key] as string} />
          ),
      })),
    [pageColumns, widths, navigate],
  );
  const toggleable = useMemo(() => pageColumns.slice(1).map((column) => column.key as string), [pageColumns]);

  const ownershipOptions = useMemo(
    () => [...new Set(rows.map((row) => row.ownershipEntity).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  // Date and Location are in the URL and read on the server; only these client filters are remembered.
  const [filters, setFilters] = useState<IncidentFilters>(() =>
    prefs.rememberFilters ? restoreIncidentFilters(prefs.initial.filters, { users }) : EMPTY_FILTERS,
  );
  useRememberedFilters(prefs, filters);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const { visibleKeys, toggle: toggleColumn, reset: resetColumns } = useRememberedColumns(prefs, toggleable, toggleable);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);
  const [range, setRange] = useState({ from, to });

  const filtered = useMemo(() => filterIncidents(rows, filters, search, pageColumns), [rows, filters, search, pageColumns]);
  const columns = useMemo(() => filterVisibleColumns(tableColumns, toggleable, visibleKeys), [tableColumns, toggleable, visibleKeys]);
  const unitName = units.find((u) => u.id === unit)?.name ?? "";

  const chips = [
    { id: "date", label: `Date: ${formatDateRangeLabel(from, to)}`, onRemove: () => onScope({ from: "", to: "" }) },
    ...(unitName && units.length > 1
      ? [{ id: "unit", label: `Location: ${unitName}`, onRemove: () => onScope({ setlocation: "" }) }]
      : []),
    ...filterChips(filters).map((chip) => ({
      id: chip.id,
      label: chip.label,
      onRemove: () => setFilters((current) => ({ ...current, ...chip.clear })),
    })),
  ];

  function choice(include: keyof IncidentFilters, exclude: keyof IncidentFilters) {
    return {
      selected: filters[include],
      excluded: filters[exclude],
      onChange: (selected: string[], excluded: string[]) =>
        setFilters((current) => ({ ...current, [include]: selected, [exclude]: excluded })),
    };
  }

  function toggleSort(key: string) {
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
      columns: csvColumns(pageColumns, visibleKeys),
      link: includeLink ? { label: "Report link", url: (row) => classicUrl(row.viewUrl) } : undefined,
    });
    downloadCsv(exportFilename(title, "incident-reports"), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">{title}</h1>
            </div>
          </div>
          <div class="ap-report-header__actions">
            <button type="button" class="ap-toolbar-btn" onClick={printPage}>
              <Printer {...ICON} />
              Print
            </button>
          </div>
        </div>
      </header>

      {error ? (
        <div class="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Data load warning: {error}
        </div>
      ) : null}

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={chips}
        onClearAll={() => {
          setFilters(EMPTY_FILTERS);
          if (hasScopeParams) onScope({ from: "", to: "", setlocation: "" });
        }}
        rememberFilters={prefs.rememberFilters}
        onRememberFiltersChange={(on) => prefs.setRememberFilters(on, filters)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search incident reports" />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={toggleable}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={toggleColumn}
              onReset={resetColumns}
            />
            <ExportMenu
              disabled={filtered.length === 0}
              title="Export the incident reports in this list"
              linkLabel="Report link"
              onExport={exportList}
            />
          </>
        }
      >
        <div class="ap-filter-groups">
          <FilterGroup id="ir-group-scope" title="Scope">
            <div class="ap-filter-field">
              <span class="ap-filters-popover__label">Date of incident</span>
              <DateRangePicker
                from={range.from}
                to={range.to}
                label="Date of incident"
                onChange={(next) => {
                  setRange(next);
                  // Reload once both ends are set, or when the range is cleared.
                  if ((next.from && next.to) || (!next.from && !next.to)) onScope({ from: next.from, to: next.to });
                }}
              />
            </div>
            {units.length > 1 ? (
              <label class="ap-filter-field">
                <span class="ap-filters-popover__label">Location</span>
                <select
                  class="ap-filters-popover__input"
                  value={unit}
                  onChange={(event) => onScope({ setlocation: (event.currentTarget as HTMLSelectElement).value })}
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </FilterGroup>
          <FilterGroup id="ir-group-incident" title="Incident">
            <CheckboxDropdown
              id="ir-type"
              label="Type of incident"
              options={INCIDENT_TYPES.map((type) => ({ value: type.value, label: type.label }))}
              {...choice("types", "excludedTypes")}
              placeholder="All types"
              emptyMessage="No types."
            />
            <CheckboxDropdown
              id="ir-status"
              label="Status"
              options={[...INCIDENT_STATUSES]}
              {...choice("statuses", "excludedStatuses")}
              placeholder="All statuses"
              emptyMessage="No statuses."
            />
          </FilterGroup>
          <FilterGroup id="ir-group-people" title="People and ownership">
            <CheckboxDropdown
              id="ir-user"
              label="User"
              options={users}
              {...choice("users", "excludedUsers")}
              placeholder="All users"
              emptyMessage="No users."
            />
            <CheckboxDropdown
              id="ir-ownership"
              label="Ownership Entity"
              options={ownershipOptions}
              {...choice("ownership", "excludedOwnership")}
              placeholder="All ownership entities"
              emptyMessage="No ownership entities."
            />
          </FilterGroup>
        </div>
      </FilterPanel>

      <VirtualDataTable
        rows={filtered}
        columns={columns}
        rowId="id"
        rowHeight={72}
        minVisibleRows={8}
        loadDelayMs={0}
        showSearchBar={false}
        searchDebounceMs={0}
        controlledSearch={{ query: "", onQueryChange: setSearch }}
        controlledSort={{ sortKey: sortKey as keyof IncidentRow & string, sortDir, toggleSort }}
        sortRows={sortIncidents}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No incident reports match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "incident report" : "incident reports"}`}
        onRowClick={(row) => {
          const link = entryLink(row.viewUrl, INCIDENT_FORM);
          if (link) openLink(link, navigate);
        }}
      />
    </div>
  );
}

/** The page as mounted: waits for this user's remembered columns and filters for this list (the page's `_altId`). */
export function IncidentReportsPage(props: Omit<AppProps, "prefs">) {
  return <TablePrefsGate tableId={`incidentReports:${props.payload.view}`}>{(prefs) => <App {...props} prefs={prefs} />}</TablePrefsGate>;
}
