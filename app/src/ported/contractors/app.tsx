/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";
import { Plus, Printer } from "lucide-preact";
import { inviteContractorClick } from "./lib/inviteContractorChoice";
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
  NO_TABLE_PREFS,
  TablePrefsGate,
  useRememberedColumns,
  useRememberedFilters,
  type TablePrefsApi,
} from "../table-preact/report";
import { CLASSIC_ORIGIN } from "../../lib/classic";
import type { ContractorRow, ContractorStatus } from "./types";
import { classicUrl, isPlainClick, spaNavigate } from "./lib/classicLinks";
import { contractorHref, contractorPath } from "../../lib/contractorLinks";
import {
  COLUMNS,
  EMPTY_FILTERS,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
  TOGGLEABLE_KEYS,
  FILTER_FIELDS,
  csvColumns,
  distinctValues,
  filterChips,
  filterContractors,
  restoreContractorFilters,
  sortContractors,
  type ContractorFilters,
} from "./lib/contractorView";

const TITLE = "Contractors";
const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Partial<Record<string, string>> = {
  company: "260px",
  vendorCode: "140px",
  status: "140px",
  phone: "150px",
  primaryContact: "190px",
  emails: "260px",
  state: "90px",
  city: "160px",
  wcInsurance: "190px",
};

/** A contractor who does not log in (wdxg9fj2ny). Contractors who use FacilIQ show no badge. */
function RecordsOnlyPill() {
  return (
    <span
      title="This contractor does not log in. Your team maintains their information."
      style={{ display: "inline-flex", alignItems: "center", padding: "2px 8px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, lineHeight: 1.4, whiteSpace: "nowrap", color: "#1B2F4E", background: "#F2F1EE", border: "1px solid #8A8680" }}
    >
      Records only
    </span>
  );
}

/** The Contractors list's own Status pill, unchanged (status badges are a separate task). */
function StatusPill({ status }: { status: ContractorStatus }) {
  if (!status) return <CellText value="" />;
  const color = status === "Approved" ? "#15803D" : status === "Pending" ? "#A16207" : "#B91C1C";
  const background = status === "Approved" ? "#DCFCE7" : status === "Pending" ? "#FEF9C3" : "#FEE2E2";
  return (
    <span
      style={`display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;line-height:1.4;white-space:nowrap;color:${color};background:${background}`}
    >
      {status}
    </span>
  );
}

/**
 * GitSite port of TicketLink: the contractor opens in the SPA staff view (/contractors/<id>).
 * A plain click goes through the router; a modified click keeps the browser default (new tab).
 */
function ContractorLink({ text, id }: { text: string; id: string }) {
  const path = contractorPath(id);
  if (!path || !usableDisplayText(text)) return <CellText value={text} className="font-medium" />;
  const label = text.trim();
  return (
    <a
      class="font-medium ap-ticket-link ap-cell-ellipsis"
      href={contractorHref(id)}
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

const TABLE_COLUMNS: TableColumn<ContractorRow>[] = COLUMNS.map((column) => ({
  key: column.key,
  label: column.label,
  width: WIDTHS[column.key],
  minWidth: WIDTHS[column.key],
  render: (row: ContractorRow) => {
    if (column.key === "company") return <ContractorLink text={row.company} id={row.id} />;
    if (column.key === "status") return row.recordsOnly ? <span><StatusPill status={row.status} /> <RecordsOnlyPill /></span> : <StatusPill status={row.status} />;
    return <CellText value={row[column.key]} />;
  },
}));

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

interface AppProps {
  rows: ContractorRow[];
  inviteHref: string;
  error?: string | null;
  prefs?: TablePrefsApi;
}

/** Contractors: every contractor that is not archived, in the CapEx project report's table. */
export function App({ rows, inviteHref, error, prefs = NO_TABLE_PREFS }: AppProps) {
  const choices = useMemo(
    () => ({
      vendorCodes: distinctValues(rows, (row) => row.vendorCode),
      cities: distinctValues(rows, (row) => row.city),
      states: distinctValues(rows, (row) => row.state),
      properties: distinctValues(rows, (row) => row.properties),
    }),
    [rows],
  );
  const [filters, setFilters] = useState<ContractorFilters>(() =>
    prefs.rememberFilters ? restoreContractorFilters(prefs.initial.filters, { statuses: STATUS_OPTIONS, types: TYPE_OPTIONS, ...choices }) : EMPTY_FILTERS,
  );
  useRememberedFilters(prefs, filters);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const { visibleKeys, toggle: toggleColumn, reset: resetColumns } = useRememberedColumns(prefs, TOGGLEABLE_KEYS, TOGGLEABLE_KEYS);
  const [sortKey, setSortKey] = useState<string | null>("company");
  const [sortDir, setSortDir] = useState(1);

  const filtered = useMemo(() => filterContractors(rows, filters, search), [rows, filters, search]);
  const columns = useMemo(() => filterVisibleColumns(TABLE_COLUMNS, TOGGLEABLE_KEYS, visibleKeys), [visibleKeys]);
  function choice(field: (typeof FILTER_FIELDS)[number]) {
    return {
      selected: filters[field.include],
      excluded: filters[field.exclude],
      onChange: (selected: string[], excluded: string[]) =>
        setFilters((current) => ({ ...current, [field.include]: selected, [field.exclude]: excluded })),
    };
  }
  const [statusField, vendorField, cityField, stateField, propertyField, typeField] = FILTER_FIELDS;
  const chips = filterChips(filters).map((chip) => ({
    id: chip.id,
    label: chip.label,
    onRemove: () => setFilters((current) => ({ ...current, ...chip.clear })),
  }));

  function toggleSort(key: string) {
    if (key === sortKey) setSortDir((dir) => -dir);
    else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  function exportList(includeLink: boolean) {
    const shown = sortKey ? sortContractors(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: csvColumns(visibleKeys),
      link: includeLink ? { label: "Contractor link", url: (row) => row.viewUrl, origin: CLASSIC_ORIGIN } : undefined,
    });
    downloadCsv(exportFilename(TITLE, "contractors"), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">{TITLE}</h1>
            </div>
          </div>
          <div class="ap-report-header__actions">
            <button type="button" class="ap-toolbar-btn" onClick={printPage}>
              <Printer {...ICON} />
              Print
            </button>
            {inviteHref ? (
              // GitSite port: the invite wizard is a classic page; it opens there in a new tab.
              <a
                class="ap-primary-btn"
                href={classicUrl(inviteHref)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => {
                  // Asks Records only or invite first; ctrl/middle click still opens the wizard.
                  if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
                  event.preventDefault();
                  void inviteContractorClick(() => window.open(classicUrl(inviteHref), "_blank", "noopener"), spaNavigate);
                }}
              >
                <Plus {...ICON} />
                Invite Contractor
              </a>
            ) : null}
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
        onClearAll={() => setFilters(EMPTY_FILTERS)}
        rememberFilters={prefs.rememberFilters}
        onRememberFiltersChange={(on) => prefs.setRememberFilters(on, filters)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search contractors" />
            <ColumnVisibilityMenu
              columns={TABLE_COLUMNS}
              toggleableKeys={TOGGLEABLE_KEYS}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={toggleColumn}
              onReset={resetColumns}
            />
            <ExportMenu
              disabled={filtered.length === 0}
              title="Export the contractors in this list"
              linkLabel="Contractor link"
              onExport={exportList}
            />
          </>
        }
      >
        <div class="ap-filter-groups">
          <FilterGroup id="cr-group-contractor" title="Contractor">
            <CheckboxDropdown
              id="cr-status"
              label="Status"
              options={[...STATUS_OPTIONS]}
              {...choice(statusField)}
              placeholder="All statuses"
              emptyMessage="No statuses."
            />
            <CheckboxDropdown
              id="cr-vendor-code"
              label="Vendor code"
              options={choices.vendorCodes}
              {...choice(vendorField)}
              placeholder="All vendor codes"
              emptyMessage="No vendor codes."
            />
            <CheckboxDropdown
              id="cr-type"
              label="Type"
              options={[...TYPE_OPTIONS]}
              {...choice(typeField)}
              placeholder="All types"
              emptyMessage="No types."
            />
          </FilterGroup>
          <FilterGroup id="cr-group-location" title="Location">
            <CheckboxDropdown
              id="cr-city"
              label="City"
              options={choices.cities}
              {...choice(cityField)}
              placeholder="All cities"
              emptyMessage="No cities."
            />
            <CheckboxDropdown
              id="cr-state"
              label="State"
              options={choices.states}
              {...choice(stateField)}
              placeholder="All states"
              emptyMessage="No states."
            />
          </FilterGroup>
          <FilterGroup id="cr-group-properties" title="Properties">
            <CheckboxDropdown
              id="cr-properties"
              label="Properties attached to"
              options={choices.properties}
              {...choice(propertyField)}
              placeholder="All properties"
              emptyMessage="No properties."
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
        controlledSort={{ sortKey: sortKey as keyof ContractorRow & string, sortDir, toggleSort }}
        sortRows={sortContractors}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No contractors match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "contractor" : "contractors"}`}
        // GitSite port: the contractor opens in the SPA staff view.
        onRowClick={(row) => spaNavigate(contractorPath(row.id))}
      />
    </div>
  );
}

/** The page as mounted: waits for this user's remembered columns and filters first. */
export function ContractorsPage(props: Omit<AppProps, "prefs">) {
  return <TablePrefsGate tableId="contractors">{(prefs) => <App {...props} prefs={prefs} />}</TablePrefsGate>;
}
