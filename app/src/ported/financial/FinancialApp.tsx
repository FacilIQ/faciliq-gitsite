/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { Printer } from "lucide-preact";
import { FilterPanel, VirtualDataTable, fitTicketColumn, printPage, withColumnWidths, type TableColumn } from "../table-preact";
import {
  CellText,
  ColumnVisibilityMenu,
  DateRangePicker,
  EmptyCell,
  ExportMenu,
  SearchField,
  buildCsv,
  downloadCsv,
  exportFilename,
  filterVisibleColumns,
  formatDateRangeLabel,
  NO_TABLE_PREFS,
  useRememberedColumns,
  usableDisplayText,
  type TablePrefsApi,
  type CsvColumn,
} from "../table-preact/report";
import { CLASSIC_ORIGIN } from "../../lib/classic";
import type { DocumentLink } from "./types";
import { classicUrl, openClassic } from "./lib/links";

/*
 * Reports > Other > Deposits and MIMO Graphs (ported from faciliq-relate-apps
 * apps/merge-reports/bundled/deposits-report and financial-summaries-report, whose two apps differ
 * only in their columns). Entry and document links open on the classic site in a new tab.
 */

export type FinancialRow = Record<string, unknown> & {
  id: string;
  viewUrl: string;
  ticketNumber: string;
  documents: DocumentLink[];
}

export interface FinancialPayload<R> {
  rows: R[];
  from: string;
  to: string;
  error?: string | null;
}

export interface FinancialConfig<R extends FinancialRow> {
  title: string;
  /** Export file slug, e.g. "deposits". */
  slug: string;
  /** "deposit" / "deposits" in the count and messages. */
  one: string;
  many: string;
  linkLabel: string;
  groupId: string;
  /** Table id for /b/tablePrefs, the same key as the classic report (`deposits`, `mimo`). */
  tableId: string;
  columns: Array<{ key: string; label: string }>;
  toggleableKeys: readonly string[];
  widths: Partial<Record<string, string>>;
  moneyKeys?: ReadonlySet<string>;
  moneyText?: (value: number | null) => string;
  cellText: (row: R, key: string) => string;
  filterRows: (rows: readonly R[], search: string) => R[];
  sortRows: (rows: R[], key: string, dir: number) => R[];
  csvColumns: (visibleKeys: ReadonlySet<string>, origin?: string) => CsvColumn<R>[];
}

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

function ClassicLink({ text, href }: { text: string; href: string }) {
  const url = classicUrl(href);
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

function Documents({ documents }: { documents: DocumentLink[] }) {
  if (documents.length === 0) return <EmptyCell />;
  return (
    <span class="ap-cell-ellipsis" title={documents.map((doc) => doc.name).join(", ")}>
      {documents.map((doc, index) => (
        <>
          {index > 0 ? ", " : null}
          <a class="ap-ticket-link" href={classicUrl(doc.url)} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>
            {doc.name}
          </a>
        </>
      ))}
    </span>
  );
}

export function FinancialApp<R extends FinancialRow>({
  config,
  payload,
  onRange,
  prefs = NO_TABLE_PREFS,
}: {
  config: FinancialConfig<R>;
  payload: FinancialPayload<R>;
  /** A new date range: the route reloads the report with it (the server saves it, as before). */
  onRange: (from: string, to: string) => void;
  prefs?: TablePrefsApi;
}) {
  const { rows, from, to, error } = payload;
  const tableColumns = useMemo(() => {
    const base: TableColumn<R>[] = config.columns.map((column) => ({
      key: column.key,
      label: column.label,
      width: config.widths[column.key],
      minWidth: config.widths[column.key],
      ...(config.moneyKeys?.has(column.key)
        ? {
            sum: (row: R) => (row as unknown as Record<string, number | null>)[column.key],
            formatTotal: (total: number) => (config.moneyText ? config.moneyText(total) : String(total)),
          }
        : {}),
      render: (row: R) => {
        if (column.key === "ticketNumber") return <ClassicLink text={row.ticketNumber || "(no ticket)"} href={row.viewUrl} />;
        if (column.key === "documents") return <Documents documents={row.documents} />;
        return <CellText value={config.cellText(row, column.key)} />;
      },
    }));
    // The ticket is never cut: it takes what its longest value needs.
    const fit = fitTicketColumn(rows.map((row) => row.ticketNumber || "(no ticket)"), { ticketPx: parseFloat(config.widths.ticketNumber!) });
    return withColumnWidths(base, { ticketNumber: fit.ticket });
  }, [config, rows]);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  // Remembered per user (/b/tablePrefs), as classic. The Creation Date range stays the server's (userData), so there is no filter toggle.
  const { visibleKeys, toggle: toggleColumn, reset: resetColumns } = useRememberedColumns(prefs, config.toggleableKeys, config.toggleableKeys);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);
  const [range, setRange] = useState({ from, to });

  const filtered = useMemo(() => config.filterRows(rows, search), [config, rows, search]);
  const columns = useMemo(() => filterVisibleColumns(tableColumns, config.toggleableKeys, visibleKeys), [config, tableColumns, visibleKeys]);
  const year = new Date().getFullYear();
  const chips = [
    {
      id: "date",
      label: `Creation Date: ${formatDateRangeLabel(from, to)}`,
      onRemove: () => onRange(`${year}-01-01`, `${year}-12-31`),
    },
  ];

  function toggleSort(key: string) {
    if (key === sortKey) setSortDir((dir) => -dir);
    else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  function exportList(includeLink: boolean) {
    const shown = sortKey ? config.sortRows(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: config.csvColumns(visibleKeys, CLASSIC_ORIGIN),
      link: includeLink ? { label: config.linkLabel, url: (row: R) => classicUrl(row.viewUrl), origin: CLASSIC_ORIGIN } : undefined,
    });
    downloadCsv(exportFilename(config.title, config.slug), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">{config.title}</h1>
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
        <div class="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Data load warning: {error}</div>
      ) : null}

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={chips}
        onClearAll={() => onRange(`${year}-01-01`, `${year}-12-31`)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder={`Search ${config.many}`} />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={config.toggleableKeys}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={toggleColumn}
              onReset={resetColumns}
            />
            <ExportMenu disabled={filtered.length === 0} title={`Export the ${config.many} in this list`} linkLabel={config.linkLabel} onExport={exportList} />
          </>
        }
      >
        <div class="ap-filter-groups">
          <div class="ap-filter-group" role="group" aria-labelledby={config.groupId}>
            <h3 class="ap-filter-group__title" id={config.groupId}>
              Scope
            </h3>
            <div class="ap-filter-group__fields">
              <div class="ap-filter-field">
                <span class="ap-filters-popover__label">Creation Date</span>
                <DateRangePicker
                  from={range.from}
                  to={range.to}
                  label="Creation Date"
                  onChange={(next) => {
                    setRange(next);
                    if (next.from && next.to) onRange(next.from, next.to);
                  }}
                />
              </div>
            </div>
          </div>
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
        controlledSort={{ sortKey: sortKey as keyof R & string, sortDir, toggleSort }}
        sortRows={config.sortRows}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage={`No ${config.many} match this date range or search.`}
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? config.one : config.many}`}
        onRowClick={(row) => openClassic(row.viewUrl)}
      />
    </div>
  );
}
