/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { FilterPanel, VirtualDataTable, fitTicketColumn, withColumnWidths, type TableColumn } from "../table-preact";
import type { ComponentChildren } from "preact";
import {
  CellText,
  CheckboxDropdown,
  ColumnVisibilityMenu,
  DateRangePicker,
  formatDateRangeLabel,
  ExportMenu,
  SearchField,
  usableDisplayText,
  buildCsv,
  downloadCsv,
  exportFilename,
  filterVisibleColumns,
  toggleColumnKey,
} from "../table-preact/report";
import type { ContractorProjectRow } from "./types";
import { statusStyle } from "../projects-search/shared/statusBadge";
import { statusBadgeStyle } from "../incident-reports/lib/statusPill";
import { openRow } from "./lib/links";
import {
  COLUMNS,
  EMPTY_FILTERS,
  JOBS_VIEWS,
  distinctValues,
  invoiceList,
  type ProjectFilters,
  DEFAULT_VISIBLE_KEYS,
  TOGGLEABLE_KEYS,
  csvColumns,
  filterProjects,
  jobsViewLabel,
  moneyText,
  sortProjects,
  type JobsView,
} from "./lib/projectsView";

const WIDTHS: Partial<Record<string, string>> = {
  project: "220px",
  ticketNumber: "170px",
  status: "190px",
  asset: "160px",
  propertyName: "200px",
  propertyAddress: "240px",
  description: "280px",
  contractAmount: "180px",
  expectedCompletion: "200px",
  jobComplete: "230px",
  invoiceSent: "230px",
  invoiceNums: "140px",
  nextAction: "240px",
};

/** Agreed outside FacilIQ and recorded by the org (wdxg9fj2ny). */
function OutsideBadge() {
  return (
    <span
      title="This work was agreed outside FacilIQ."
      style={{ display: "inline-block", background: "#FAF5FF", border: "1px solid #A855F7", color: "#7E22CE", borderRadius: "999px", padding: "2px 10px", fontSize: "11px", fontWeight: 600, lineHeight: 1.4, whiteSpace: "nowrap" }}
    >
      Outside FacilIQ
    </span>
  );
}

/** Next action and Status: the contractor-side status pill (shared/statusBadge.ts); plain text when the status is unknown. */
function StatusPill({ row, text }: { row: ContractorProjectRow; text: string }) {
  const style = statusStyle("contractor", row.statusValue);
  if (!style) return <CellText value={text} />;
  return <span class="fqStatusBadge" style={statusBadgeStyle(style.tone)}>{style.label}</span>;
}

/** GitSite port of TicketLink: opens the contractor project page in the app (new tab on a modified click). */
function ClassicLink({ text, href }: { text: string; href: string }) {
  if (!href || !usableDisplayText(text)) return <CellText value={text} className="font-medium" />;
  const label = text.trim();
  return (
    <a
      class="font-medium ap-ticket-link ap-cell-ellipsis"
      href={href}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openRow(href);
      }}
    >
      {label}
    </a>
  );
}

const TABLE_COLUMNS: TableColumn<ContractorProjectRow>[] = COLUMNS.map((column) => ({
  key: column.key,
  label: column.label,
  width: WIDTHS[column.key],
  minWidth: WIDTHS[column.key],
  ...(column.key === "contractAmount"
    ? { sum: (row: ContractorProjectRow) => row.contractAmount, formatTotal: (total: number) => moneyText(total) }
    : {}),
  render: (row: ContractorProjectRow) => {
    if (column.key === "project") return <ClassicLink text={row.project || "(untitled)"} href={row.viewUrl} />;
    if (column.key === "contractAmount") return <CellText value={moneyText(row.contractAmount)} />;
    if (column.key === "nextAction") return <StatusPill row={row} text={row.nextAction} />;
    if (column.key === "status") return row.recordedOutside ? <span><StatusPill row={row} text={row.status} /> <OutsideBadge /></span> : <StatusPill row={row} text={row.status} />;
    if (column.key === "ticketNumber" && row.formerTicketNumbers) return <TicketWithFormer row={row} />;
    return <CellText value={row[column.key]} />;
  },
}));

/** The current number, with "Formerly <last>" under it and every former number in the tooltip. */
function TicketWithFormer({ row }: { row: ContractorProjectRow }) {
  const former = row.formerTicketNumbers.split(/\s+/).filter(Boolean);
  return (
    <span class="cp-ticket">
      <CellText value={row.ticketNumber} />
      <span class="cp-formerly" title={`Formerly: ${former.join(", ")}`}>Formerly {former[former.length - 1]}</span>
    </span>
  );
}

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

/** "$1,000" or "1000" as a number; blank or not a number is no limit. */
function readAmount(value: string): number | null {
  const amount = parseFloat(value.replace(/[$,\s]/g, ""));
  return isFinite(amount) ? amount : null;
}

interface AppProps {
  rows: ContractorProjectRow[];
  error?: string | null;
}

/** The contractor record's Projects tab, in the CapEx project report's table. */
export function App({ rows, error }: AppProps) {
  // The ticket is never cut: it takes what its longest value needs, and Description gives way.
  const tableColumns = useMemo(() => {
    const fit = fitTicketColumn(rows.map((row) => row.ticketNumber), { ticketPx: parseFloat(WIDTHS.ticketNumber!), descriptionPx: parseFloat(WIDTHS.description!) });
    return withColumnWidths(TABLE_COLUMNS, { ticketNumber: fit.ticket, description: fit.description });
  }, [rows]);
  const [view, setView] = useState<JobsView>("open");
  const [filters, setFilters] = useState<ProjectFilters>(EMPTY_FILTERS);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(() => new Set(DEFAULT_VISIBLE_KEYS));
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);

  const filtered = useMemo(() => filterProjects(rows, view, search, filters), [rows, view, search, filters]);
  const choices = useMemo(
    () => ({
      statuses: distinctValues(rows, (row) => row.status),
      invoiceNums: distinctValues(rows, invoiceList),
      properties: distinctValues(rows, (row) => row.propertyName),
      tickets: distinctValues(rows, (row) => row.ticketNumber),
    }),
    [rows],
  );
  const patch = (partial: Partial<ProjectFilters>) => setFilters((current) => ({ ...current, ...partial }));
  const list = (include: keyof ProjectFilters, exclude: keyof ProjectFilters) => ({
    selected: filters[include] as string[],
    excluded: filters[exclude] as string[],
    onChange: (selected: string[], excluded: string[]) => patch({ [include]: selected, [exclude]: excluded }),
  });
  const columns = useMemo(() => filterVisibleColumns(tableColumns, TOGGLEABLE_KEYS, visibleKeys), [tableColumns, visibleKeys]);
  const listChips: Array<[keyof ProjectFilters, string, boolean]> = [
    ["statuses", "Status", false],
    ["excludedStatuses", "Status", true],
    ["invoiceNums", "Invoice #", false],
    ["excludedInvoiceNums", "Invoice #", true],
    ["properties", "Property", false],
    ["excludedProperties", "Property", true],
    ["tickets", "Ticket #", false],
    ["excludedTickets", "Ticket #", true],
  ];
  const amountLabel =
    filters.amountMin != null && filters.amountMax != null
      ? `${moneyText(filters.amountMin)} – ${moneyText(filters.amountMax)}`
      : filters.amountMin != null
        ? `at least ${moneyText(filters.amountMin)}`
        : `at most ${moneyText(filters.amountMax)}`;
  const chips = [
    ...(view === "all" ? [] : [{ id: "jobs", label: `Jobs: ${jobsViewLabel(view)}`, onRemove: () => setView("all") }]),
    ...(filters.dateFrom || filters.dateTo
      ? [{ id: "date", label: `Expected Completion: ${formatDateRangeLabel(filters.dateFrom, filters.dateTo)}`, onRemove: () => patch({ dateFrom: "", dateTo: "" }) }]
      : []),
    ...(filters.amountMin != null || filters.amountMax != null
      ? [{ id: "amount", label: `Contract amount: ${amountLabel}`, onRemove: () => patch({ amountMin: null, amountMax: null }) }]
      : []),
    ...listChips
      .filter(([key]) => (filters[key] as string[]).length > 0)
      .map(([key, name, not]) => ({
        id: key,
        label: `${name}: ${not ? "not " : ""}${(filters[key] as string[]).join(", ")}`,
        onRemove: () => patch({ [key]: [] }),
      })),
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
      columns: csvColumns(visibleKeys),
      link: includeLink ? { label: "Project link", url: (row) => row.viewUrl, origin: window.location.origin } : undefined,
    });
    downloadCsv(exportFilename("Contractor projects", "projects"), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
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
          setView("all");
          setFilters(EMPTY_FILTERS);
        }}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search projects" />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={TOGGLEABLE_KEYS}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={(key) => setVisibleKeys((current) => toggleColumnKey(current, key))}
            />
            <ExportMenu
              disabled={filtered.length === 0}
              title="Export the projects in this list"
              linkLabel="Project link"
              onExport={exportList}
            />
          </>
        }
      >
        <div class="ap-filter-groups">
          <FilterGroup id="cp-group-scope" title="Scope">
            <div class="ap-filter-field">
              <span class="ap-filters-popover__label" id="cp-jobs-label">
                Jobs
              </span>
              <div class="ap-segmented" role="radiogroup" aria-labelledby="cp-jobs-label">
                {JOBS_VIEWS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={view === option.value}
                    class={"ap-segmented__option" + (view === option.value ? " ap-segmented__option--active" : "")}
                    onClick={() => setView(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div class="ap-filter-field">
              <span class="ap-filters-popover__label">Expected Completion Date</span>
              <DateRangePicker
                from={filters.dateFrom}
                to={filters.dateTo}
                label="Date"
                onChange={(next) => patch({ dateFrom: next.from, dateTo: next.to })}
              />
            </div>
          </FilterGroup>
          <FilterGroup id="cp-group-project" title="Project">
            <CheckboxDropdown id="cp-status" label="Status" options={choices.statuses} {...list("statuses", "excludedStatuses")} placeholder="All statuses" emptyMessage="No statuses." />
            <CheckboxDropdown id="cp-ticket" label="Ticket #" options={choices.tickets} {...list("tickets", "excludedTickets")} placeholder="All tickets" emptyMessage="No ticket numbers." />
            <CheckboxDropdown id="cp-property" label="Property" options={choices.properties} {...list("properties", "excludedProperties")} placeholder="All properties" emptyMessage="No properties." />
          </FilterGroup>
          <FilterGroup id="cp-group-money" title="Money">
            <CheckboxDropdown id="cp-invoice" label="Invoice #" options={choices.invoiceNums} {...list("invoiceNums", "excludedInvoiceNums")} placeholder="All invoices" emptyMessage="No invoice numbers." />
            <div class="ap-filter-field">
              <span class="ap-filters-popover__label">Contract amount</span>
              <div class="cp-amount-range">
                <input
                  class="ap-filters-popover__input"
                  inputMode="decimal"
                  placeholder="Min"
                  aria-label="Contract amount at least"
                  value={filters.amountMin ?? ""}
                  onChange={(event) => patch({ amountMin: readAmount((event.currentTarget as HTMLInputElement).value) })}
                />
                <span class="cp-amount-range__sep">to</span>
                <input
                  class="ap-filters-popover__input"
                  inputMode="decimal"
                  placeholder="Max"
                  aria-label="Contract amount at most"
                  value={filters.amountMax ?? ""}
                  onChange={(event) => patch({ amountMax: readAmount((event.currentTarget as HTMLInputElement).value) })}
                />
              </div>
            </div>
          </FilterGroup>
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
        controlledSort={{ sortKey: sortKey as keyof ContractorProjectRow & string, sortDir, toggleSort }}
        sortRows={sortProjects}
        viewKey={`${view}\0${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No projects match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "project" : "projects"}`}
        onRowClick={(row) => openRow(row.viewUrl)}
      />
    </div>
  );
}
