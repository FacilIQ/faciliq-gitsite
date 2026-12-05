/** @jsxImportSource preact */
import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";
import { FilterPanel, VirtualDataTable, type TableColumn } from "../table-preact";
import {
  CellText,
  CheckboxDropdown,
  ColumnVisibilityMenu,
  ExportMenu,
  SearchField,
  buildCsv,
  downloadCsv,
  exportFilename,
  filterVisibleColumns,
  toggleColumnKey,
} from "../table-preact/report";
import { statusStyle } from "../projects-search/shared/statusBadge";
import { statusBadgeStyle } from "./lib/statusPill";
import { classicUrl, entryPath, openLink, spaLink, type RecordLink } from "./lib/spaLinks";
import { RecordLinkCell } from "./RecordLinkCell";
import type { Claim, ClaimsListPayload } from "./types";
import {
  COLUMNS,
  EMPTY_FILTERS,
  assignedLabel,
  cellText,
  csvColumns,
  defaultOrder,
  filterChips,
  filterClaims,
  formatDate,
  queueCounts,
  sortClaims,
  type ClaimFilters,
} from "./lib/claimsView";

/** The shared status pill (shared/statusBadge.ts); plain text when the status is unknown. */
export function ClaimStatus({ status }: { status: string }) {
  const style = statusStyle("claim", status);
  if (!style) return <CellText value={status} />;
  return <span class="fqStatusBadge" style={statusBadgeStyle(style.tone)}>{style.label}</span>;
}

const WIDTHS: Record<string, string> = {
  claimNumber: "230px",
  propertyName: "200px",
  propertyNumber: "150px",
  incidentTicketNumber: "200px",
  claimStatus: "220px",
  assignedToName: "180px",
  nextActionDate: "170px",
  daysOpen: "110px",
  created: "120px",
  determination: "180px",
  paymentAmount: "120px",
};

/** Columns a person turns on when they want them. */
const HIDDEN_AT_FIRST = ["propertyNumber"];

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

function distinct(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** The claims form's variable name on the property record (the endpoint reads `property.forms.claims`). */
const CLAIMS_FORM = "claims";

/**
 * GitSite port: a claim is an entry of the property's claims form, and the list sends both ids
 * (`propertyId`, `id` = entry id), so the SPA path needs no parsing of `viewUrl`.
 */
function claimLink(claim: Claim): RecordLink | null {
  if (claim.propertyId && claim.id) return spaLink(entryPath(claim.propertyId, CLAIMS_FORM, claim.id));
  return claim.viewUrl ? { spa: false, href: classicUrl(claim.viewUrl) } : null;
}

/**
 * The Claims page: work queues over one table of every claim the viewer may see. GitSite port:
 * the route loads the list (loading, error and no-access states live there) and passes it in.
 */
export function App({ data, navigate }: { data: ClaimsListPayload; navigate: (path: string) => void }) {

  const [queue, setQueue] = useState("open");
  const [filters, setFilters] = useState<ClaimFilters>(EMPTY_FILTERS);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const toggleable = useMemo(() => COLUMNS.slice(1).map((column) => column.key as string), []);
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(
    () => new Set(toggleable.filter((key) => !HIDDEN_AT_FIRST.includes(key))),
  );
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);

  const claims = data?.claims ?? [];
  const unassigned = data?.meta.unassignedLabel ?? "Claims Department (unassigned)";
  const viewerUserId = data?.viewerUserId ?? "";
  const today = data?.today ?? "";

  const tableColumns = useMemo<TableColumn<Claim>[]>(
    () =>
      COLUMNS.map((column) => ({
        key: column.key,
        label: column.label,
        width: WIDTHS[column.key],
        minWidth: WIDTHS[column.key],
        render: (claim: Claim) => {
          switch (column.key) {
            case "claimNumber":
              return <RecordLinkCell text={claim.claimNumber || "Claim"} link={claimLink(claim)} navigate={navigate} />;
            case "claimStatus":
              return <ClaimStatus status={claim.claimStatus} />;
            case "nextActionDate":
              if (!claim.nextActionDate) return <CellText value="" />;
              return claim.overdue ? (
                <span class="cl-overdue">
                  {formatDate(claim.nextActionDate)}
                  <span class="cl-tag cl-tag--overdue">Overdue</span>
                </span>
              ) : (
                <CellText value={formatDate(claim.nextActionDate)} />
              );
            default:
              return <CellText value={cellText(claim, column.key, unassigned)} />;
          }
        },
      })),
    [unassigned, navigate],
  );
  const columns = useMemo(() => filterVisibleColumns(tableColumns, toggleable, visibleKeys), [tableColumns, toggleable, visibleKeys]);

  const counts = useMemo(
    () => queueCounts(claims, data?.queues ?? [], viewerUserId, today),
    [claims, data, viewerUserId, today],
  );
  const filtered = useMemo(
    () => defaultOrder(filterClaims(claims, { queue, filters, search, viewerUserId, today, unassignedLabel: unassigned })),
    [claims, queue, filters, search, viewerUserId, today, unassigned],
  );

  function choice(include: keyof ClaimFilters, exclude: keyof ClaimFilters) {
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

  const sortRows = (rows: Claim[], key: string, dir: number) => sortClaims(rows, key, dir, unassigned);

  function exportList(includeLink: boolean) {
    const shown = sortKey ? sortRows(filtered, sortKey, sortDir) : filtered;
    const csv = buildCsv({
      rows: shown,
      columns: csvColumns(visibleKeys, unassigned),
      link: includeLink ? { label: "Claim link", url: (claim) => classicUrl(claim.viewUrl) } : undefined,
    });
    downloadCsv(exportFilename("Claims", "claims"), csv);
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">Claims</h1>
            </div>
          </div>
        </div>
      </header>

      <div class="cl-queues" role="tablist" aria-label="Claim queues">
        {(data?.queues ?? []).map((q) => (
          <button
            key={q.id}
            type="button"
            role="tab"
            aria-selected={queue === q.id}
            class={`cl-queue${queue === q.id ? " cl-queue--active" : ""}${q.id === "overdue" && counts[q.id] > 0 ? " cl-queue--alert" : ""}`}
            onClick={() => setQueue(q.id)}
          >
            {q.label}
            <span class="cl-queue__count">{counts[q.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={filterChips(filters).map((chip) => ({
          id: chip.id,
          label: chip.label,
          onRemove: () => setFilters((current) => ({ ...current, ...chip.clear })),
        }))}
        onClearAll={() => setFilters(EMPTY_FILTERS)}
        controls={
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Search claims" />
            <ColumnVisibilityMenu
              columns={tableColumns}
              toggleableKeys={toggleable}
              visibleKeys={visibleKeys}
              open={columnsOpen}
              onOpenChange={setColumnsOpen}
              onToggle={(key) => setVisibleKeys((current) => toggleColumnKey(current, key))}
            />
            <ExportMenu
              disabled={filtered.length === 0}
              title="Export the claims in this list"
              linkLabel="Claim link"
              onExport={exportList}
            />
          </>
        }
      >
        <div class="ap-filter-groups">
          <FilterGroup id="cl-group-claim" title="Claim">
            <CheckboxDropdown
              id="cl-status"
              label="Status"
              options={data?.meta.statuses ?? []}
              {...choice("statuses", "excludedStatuses")}
              placeholder="All statuses"
              emptyMessage="No statuses."
            />
            <CheckboxDropdown
              id="cl-assigned"
              label="Assigned to"
              options={distinct(claims.map((claim) => assignedLabel(claim, unassigned)))}
              {...choice("assigned", "excludedAssigned")}
              placeholder="Anyone"
              emptyMessage="No one."
            />
          </FilterGroup>
          <FilterGroup id="cl-group-property" title="Property">
            <CheckboxDropdown
              id="cl-property"
              label="Property"
              options={distinct(claims.map((claim) => claim.propertyName))}
              {...choice("properties", "excludedProperties")}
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
        controlledSort={{ sortKey: sortKey as keyof Claim & string, sortDir, toggleSort }}
        sortRows={sortRows}
        viewKey={`${queue}\0${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No claims in this queue match these filters or search."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "claim" : "claims"}`}
        onRowClick={(claim) => {
          const link = claimLink(claim);
          if (link) openLink(link, navigate);
        }}
      />
    </div>
  );
}
