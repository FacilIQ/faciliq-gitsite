/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";
import { Printer } from "lucide-preact";
import { FilterPanel, VirtualDataTable, printPage, type TableColumn } from "../table-preact";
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
  usableDisplayText,
} from "../table-preact/report";
import { CLASSIC_ORIGIN } from "../../lib/classic";
import type { SiteEvalRow, SiteEvalsPayload } from "./types";
import { classicUrl, openClassic } from "./lib/classicLinks";
import { isPlainClick, spaEvaluationPath, spaHref, spaNavigate } from "./lib/spaLinks";
import {
  COLUMNS,
  EMPTY_FILTERS,
  TOGGLEABLE_KEYS,
  csvColumns,
  filterChips,
  filterSiteEvals,
  monthOptions,
  restoreSiteEvalFilters,
  sortSiteEvals,
  type SiteEvalFilters,
  type YesNo,
} from "./lib/siteEvalView";

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Partial<Record<string, string>> = {
  date: "130px",
  month: "150px",
  evaluationType: "200px",
  createdBy: "180px",
  propertyName: "200px",
  propertyNumber: "130px",
  passFail: "120px",
  passFailTotals: "150px",
  additionalComments: "280px",
  submitted: "230px",
  completed: "230px",
};

/**
 * GitSite port of TicketLink: the evaluation opens in the SPA's entry editor
 * (/properties/<id>/siteAuditForm/<entryId>); plain clicks go through the router, modified
 * clicks keep the browser default (new tab on the SPA). When the link has no ids it opens on the classic site, in a new tab.
 */
function EvaluationLink({ text, row }: { text: string; row: SiteEvalRow }) {
  const path = spaEvaluationPath(row);
  if (path && usableDisplayText(text)) {
    const label = text.trim();
    return (
      <a
        class="font-medium ap-ticket-link ap-cell-ellipsis"
        href={spaHref(path)}
        title={label}
        onClick={(event) => {
          event.stopPropagation();
          if (!isPlainClick(event)) return;
          event.preventDefault();
          spaNavigate(path);
        }}
      >
        {label}
      </a>
    );
  }
  const url = classicUrl(row.viewUrl);
  if (!url || !usableDisplayText(text)) return <CellText value={text} className="font-medium" />;
  const label = text.trim();
  return (
    <a
      class="font-medium ap-ticket-link ap-cell-ellipsis"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      onClick={(event) => event.stopPropagation()}
    >
      {label}
    </a>
  );
}

const TABLE_COLUMNS: TableColumn<SiteEvalRow>[] = COLUMNS.map((column) => ({
  key: column.key,
  label: column.label,
  width: WIDTHS[column.key],
  minWidth: WIDTHS[column.key],
  render: (row: SiteEvalRow) =>
    column.key === "date" ? (
      <EvaluationLink text={row.date || "(no date)"} row={row} />
    ) : column.key === "passFail" ? (
      // Pass/Fail keeps the color it was saved with (status badges are a separate task).
      <CellText value={row.passFail} className="font-semibold" style={row.passFailColor ? `color:${row.passFailColor}` : undefined} />
    ) : (
      <CellText value={row[column.key] as string} />
    ),
}));

const YES_NO: Array<{ value: YesNo; label: string }> = [
  { value: "", label: "Any" },
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

function YesNoField({ id, label, value, onChange }: { id: string; label: string; value: YesNo; onChange: (value: YesNo) => void }) {
  return (
    <div class="ap-filter-field">
      <span class="ap-filters-popover__label" id={id}>
        {label}
      </span>
      <div class="ap-segmented" role="radiogroup" aria-labelledby={id}>
        {YES_NO.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            class={"ap-segmented__option" + (value === option.value ? " ap-segmented__option--active" : "")}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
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

export interface AppProps {
  payload: SiteEvalsPayload;
  /**
   * GitSite port of reloadWith(): location (setlocation) and the date range (from, to) are read
   * on the server, so the route puts them in the URL and fetches the report again. "" clears one.
   */
  onServerParams: (params: Record<string, string>) => void;
  /** True when the URL carries any of from, to or setlocation. */
  hasServerParams: boolean;
  /** Router navigation, for row clicks that open an evaluation in the SPA. */
  navigate: (path: string) => void;
  prefs?: TablePrefsApi;
}

/** Reports > Site Evaluations, in the CapEx report's table. */
export function App({ payload, onServerParams, hasServerParams, navigate, prefs = NO_TABLE_PREFS }: AppProps) {
  const { rows, units, unit, from, to, users, error } = payload;
  const title = "Site Evaluations";
  const tableColumns = TABLE_COLUMNS;
  const toggleable = TOGGLEABLE_KEYS;
  const reloadWith = onServerParams;

  const categoryOptions = useMemo(
    () => [...new Set(rows.map((row) => row.propertyCategory).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  const months = useMemo(() => monthOptions(rows), [rows]);
  const ownershipOptions = useMemo(
    () => [...new Set(rows.map((row) => row.ownershipEntity).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rows],
  );
  // Date and Location are in the URL and read on the server; only these client filters are remembered.
  const [filters, setFilters] = useState<SiteEvalFilters>(() =>
    prefs.rememberFilters
      ? restoreSiteEvalFilters(prefs.initial.filters, { users })
      : EMPTY_FILTERS,
  );
  useRememberedFilters(prefs, filters);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const { visibleKeys, toggle: toggleColumn, reset: resetColumns } = useRememberedColumns(prefs, toggleable, toggleable);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);
  const [range, setRange] = useState({ from, to });

  const filtered = useMemo(() => filterSiteEvals(rows, filters, search), [rows, filters, search]);
  const columns = useMemo(() => filterVisibleColumns(tableColumns, toggleable, visibleKeys), [tableColumns, toggleable, visibleKeys]);
  const unitName = units.find((u) => u.id === unit)?.name ?? "";

  const chips = [
    { id: "date", label: `Date: ${formatDateRangeLabel(from, to)}`, onRemove: () => reloadWith({ from: "", to: "" }) },
    ...(unitName && units.length > 1
      ? [{ id: "unit", label: `Location: ${unitName}`, onRemove: () => reloadWith({ setlocation: "" }) }]
      : []),
    ...filterChips(filters).map((chip) => ({
      id: chip.id,
      label: chip.label,
      onRemove: () => setFilters((current) => ({ ...current, ...chip.clear })),
    })),
  ];

  function choice(include: keyof SiteEvalFilters, exclude: keyof SiteEvalFilters) {
    return {
      selected: filters[include] as string[],
      excluded: filters[exclude] as string[],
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
    const shown = sortKey ? sortSiteEvals(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: csvColumns(visibleKeys),
      // GitSite port: evaluation links point at the classic site.
      link: includeLink ? { label: "Evaluation link", url: (row) => row.viewUrl, origin: CLASSIC_ORIGIN } : undefined,
    });
    downloadCsv(exportFilename(title, "site-evaluations"), csv);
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
          if (hasServerParams) reloadWith({ from: "", to: "", setlocation: "" });
        }}
        rememberFilters={prefs.rememberFilters}
        onRememberFiltersChange={(on) => prefs.setRememberFilters(on, filters)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search site evaluations" />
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
              title="Export the site evaluations in this list"
              linkLabel="Evaluation link"
              onExport={exportList}
            />
          </>
        }
      >
        <div class="ap-filter-groups">
          <FilterGroup id="se-group-scope" title="Scope">
            <div class="ap-filter-field">
              <span class="ap-filters-popover__label">Date</span>
              <DateRangePicker
                from={range.from}
                to={range.to}
                label="Date"
                onChange={(next) => {
                  setRange(next);
                  // Reload once both ends are set, or when the range is cleared.
                  if ((next.from && next.to) || (!next.from && !next.to)) reloadWith({ from: next.from, to: next.to });
                }}
              />
            </div>
            <CheckboxDropdown
              id="se-month"
              label="Month"
              options={months}
              {...choice("months", "excludedMonths")}
              placeholder="All months"
              emptyMessage="No months."
            />
            {units.length > 1 ? (
              <label class="ap-filter-field">
                <span class="ap-filters-popover__label">Location</span>
                <select
                  class="ap-filters-popover__input"
                  value={unit}
                  onChange={(event) => reloadWith({ setlocation: (event.currentTarget as HTMLSelectElement).value })}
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
          <FilterGroup id="se-group-status" title="Status">
            <YesNoField id="se-submitted" label="Submitted" value={filters.submitted} onChange={(submitted) => setFilters((current) => ({ ...current, submitted }))} />
            <YesNoField id="se-completed" label="Completed" value={filters.completed} onChange={(completed) => setFilters((current) => ({ ...current, completed }))} />
          </FilterGroup>
          <FilterGroup id="se-group-people" title="People and property">
            <CheckboxDropdown
              id="se-user"
              label="User"
              options={users}
              {...choice("users", "excludedUsers")}
              placeholder="All users"
              emptyMessage="No users."
            />
            <CheckboxDropdown
              id="se-category"
              label="Property category"
              options={categoryOptions}
              {...choice("categories", "excludedCategories")}
              placeholder="All categories"
              emptyMessage="No categories."
            />
            <CheckboxDropdown
              id="se-ownership"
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
        controlledSort={{ sortKey: sortKey as keyof SiteEvalRow & string, sortDir, toggleSort }}
        sortRows={sortSiteEvals}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No site evaluations match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "site evaluation" : "site evaluations"}`}
        // GitSite port: the evaluation opens in the SPA entry editor, else on the classic site.
        onRowClick={(row) => {
          const path = spaEvaluationPath(row);
          if (path) navigate(path);
          else openClassic(row.viewUrl);
        }}
      />
    </div>
  );
}

/** The page as mounted: waits for this user's remembered columns and filters first. */
export function SiteEvaluationsPage(props: Omit<AppProps, "prefs">) {
  return <TablePrefsGate tableId="siteEvaluations">{(prefs) => <App {...props} prefs={prefs} />}</TablePrefsGate>;
}
