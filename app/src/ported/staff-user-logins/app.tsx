/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { Printer } from "lucide-preact";
import { FilterPanel, VirtualDataTable, printPage, type TableColumn } from "../table-preact";
import {
  CellText,
  CheckboxDropdown,
  ColumnVisibilityMenu,
  ExportMenu,
  SearchField,
  usableDisplayText,
  buildCsv,
  downloadCsv,
  exportFilename,
  filterVisibleColumns,
  toggleColumnKey,
} from "../table-preact/report";
import type { LoginRow, LoginsPayload } from "./types";
import { CLASSIC_ORIGIN } from "../../lib/classic";
import { classicUrl, openClassic } from "../financial/lib/links";
import {
  COLUMNS,
  EMPTY_FILTERS,
  TOGGLEABLE_KEYS,
  columnLabel,
  csvColumns,
  filterChips,
  filterLogins,
  formatDay,
  formatLogin,
  loginsLabel,
  sortLogins,
  titleOptions,
  type LoginFilters,
} from "./lib/loginView";

const TITLE = "Staff User Logins";
const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Partial<Record<string, string>> = {
  name: "220px",
  email: "260px",
  title: "220px",
  lastLogin: "190px",
  logins: "170px",
};

/** The user's record is on the classic site: it opens there, in a new tab. */
function ClassicLink({ text, href }: { text: string; href: string }) {
  const url = classicUrl(href);
  if (!url || !usableDisplayText(text)) return <CellText value={text} className="font-medium" />;
  const label = text.trim();
  return (
    <a class="font-medium ap-ticket-link ap-cell-ellipsis" href={url} target="_blank" rel="noopener noreferrer" title={label} onClick={(event) => event.stopPropagation()}>
      {label}
    </a>
  );
}

function tableColumns(logins: string): TableColumn<LoginRow>[] {
  return COLUMNS.map((column) => ({
    key: column.key,
    label: columnLabel(column.key, column.label, logins),
    width: WIDTHS[column.key],
    minWidth: WIDTHS[column.key],
    render: (row: LoginRow) => {
      if (column.key === "name") return <ClassicLink text={row.name} href={row.viewUrl} />;
      if (column.key === "lastLogin") return <CellText value={formatLogin(row.lastLogin)} />;
      if (column.key === "logins") return <CellText value={String(row.logins)} />;
      return <CellText value={row[column.key]} />;
    },
  }));
}

/** Staff User Logins: the users the viewer may see, in the CapEx project report's table. */
export function App({ rows, trackingSince, denied, error }: LoginsPayload) {
  const logins = loginsLabel(trackingSince);
  const tableCols = useMemo(() => tableColumns(logins), [logins]);
  const [filters, setFilters] = useState<LoginFilters>(EMPTY_FILTERS);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(() => new Set(TOGGLEABLE_KEYS));
  const [sortKey, setSortKey] = useState<string | null>("lastLogin");
  const [sortDir, setSortDir] = useState(-1);

  const filtered = useMemo(() => filterLogins(rows, filters, search), [rows, filters, search]);
  const columns = useMemo(() => filterVisibleColumns(tableCols, TOGGLEABLE_KEYS, visibleKeys), [tableCols, visibleKeys]);
  const titles = useMemo(() => titleOptions(rows), [rows]);
  const chips = filterChips(filters).map((chip) => ({
    id: chip.id,
    label: chip.label,
    onRemove: () => setFilters((current) => ({ ...current, ...chip.clear })),
  }));

  function toggleSort(key: string) {
    if (key === sortKey) setSortDir((dir) => -dir);
    else {
      setSortKey(key);
      setSortDir(key === "lastLogin" || key === "logins" ? -1 : 1);
    }
  }

  function exportList(includeLink: boolean) {
    // The export is the rows on screen, in the current sort: the server never sends anyone else.
    const shown = sortKey ? sortLogins(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: csvColumns(visibleKeys, undefined, logins),
      link: includeLink ? { label: "User link", url: (row) => classicUrl(row.viewUrl), origin: CLASSIC_ORIGIN } : undefined,
    });
    downloadCsv(exportFilename(TITLE, "staff-user-logins"), csv);
  }

  if (denied) {
    return (
      <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
        <header class="ap-report-header">
          <h1 class="ap-page-title">{TITLE}</h1>
        </header>
        <p class="text-sm text-[#5B6B7C]">This report is not available for your role.</p>
      </div>
    );
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">{TITLE}</h1>
            </div>
            {trackingSince ? (
              <p class="text-sm text-[#5B6B7C]">Logins are counted from {formatDay(trackingSince)}, so the count covers less than 30 days for now.</p>
            ) : null}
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
        <div class="rounded-md border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">Data load warning: {error}</div>
      ) : null}

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={chips}
        onClearAll={() => setFilters(EMPTY_FILTERS)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search users" />
            <ColumnVisibilityMenu
              columns={tableCols}
              toggleableKeys={TOGGLEABLE_KEYS}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={(key) => setVisibleKeys((current) => toggleColumnKey(current, key))}
            />
            <ExportMenu disabled={filtered.length === 0} title="Export the users in this list" linkLabel="User link" onExport={exportList} />
          </>
        }
      >
        <div class="ap-filter-groups">
          <div class="ap-filter-group" role="group" aria-labelledby="sul-group-user">
            <h3 class="ap-filter-group__title" id="sul-group-user">
              User
            </h3>
            <div class="ap-filter-group__fields">
              <CheckboxDropdown
                id="sul-title"
                label="Title"
                options={titles}
                selected={filters.titles}
                excluded={filters.excludedTitles}
                onChange={(selected: string[], excluded: string[]) => setFilters({ titles: selected, excludedTitles: excluded })}
                placeholder="All titles"
                emptyMessage="No titles."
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
        minVisibleRows={8}
        loadDelayMs={0}
        showSearchBar={false}
        searchDebounceMs={0}
        controlledSearch={{ query: "", onQueryChange: setSearch }}
        controlledSort={{ sortKey: sortKey as keyof LoginRow & string, sortDir, toggleSort }}
        sortRows={sortLogins}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No users match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "user" : "users"}`}
        onRowClick={(row) => {
          openClassic(row.viewUrl);
        }}
      />
    </div>
  );
}
