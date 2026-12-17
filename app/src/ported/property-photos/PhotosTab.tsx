/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import { Printer } from "lucide-preact";
import { FilterPanel, VirtualDataTable, printPage, type TableColumn } from "../table-preact";
import { CellText, CheckboxDropdown, DateRangePicker, formatDateRangeLabel } from "../table-preact/report";
import { PhotoDialog } from "./PhotoDialog";
import type { PhotoRow, PhotosTabPayload } from "./types";
import { COLUMNS, EMPTY_FILTERS, KIND_CHOICES, filterPhotos, sortPhotos, type PhotoFilters } from "./view";

const ICON = { size: 16, strokeWidth: 2, "aria-hidden": true } as const;

const WIDTHS: Record<string, string> = {
  photo: "120px",
  sourceLabel: "360px",
  photoType: "120px",
  date: "150px",
};

const IMAGE_NAME = /\.(jpe?g|png|gif|webp|bmp|svg)$/i;

/** The table's thumbnail; a PDF shows a "PDF" marker, as in Attached Photos. A button, so a keyboard opens it too. */
function Thumb({ row, onOpen }: { row: PhotoRow; onOpen: (row: PhotoRow) => void }) {
  return (
    <button
      type="button"
      class="pp-thumb-btn"
      aria-label={`Open ${row.isPdf ? "PDF" : "photo"} from ${row.sourceLabel}`}
      onClick={(event) => {
        // The row click opens it too; open once.
        event.stopPropagation();
        onOpen(row);
      }}
    >
      {row.isPdf || !row.thumbUrl ? (
        <span class="pp-file">{row.isPdf ? "PDF" : "File"}</span>
      ) : (
        <img class="pp-thumb" src={row.thumbUrl} alt="" loading="lazy" />
      )}
    </button>
  );
}

/** Photos on a property, from Property Information, its projects, R&M items and site evaluations. */
export function PhotosTab({ payload }: { payload: PhotosTabPayload }) {
  const { rows, error } = payload;
  const [open, setOpen] = useState<PhotoRow | null>(null);

  function openRow(row: PhotoRow) {
    // A PDF, or a file the browser cannot show as an image, opens in a new tab, as in Attached
    // Photos; an image opens full size here.
    if (row.isPdf || (row.fileName && !IMAGE_NAME.test(row.fileName))) window.open(row.url, "_blank", "noopener");
    else setOpen(row);
  }

  const tableColumns = useMemo<TableColumn<PhotoRow>[]>(
    () =>
      COLUMNS.map((column) => ({
        key: column.key as keyof PhotoRow & string,
        label: column.label,
        width: WIDTHS[column.key],
        minWidth: WIDTHS[column.key],
        sortable: column.key !== "photo",
        render: (row: PhotoRow) =>
          column.key === "photo" ? (
            <Thumb row={row} onOpen={openRow} />
          ) : column.key === "photoType" ? (
            row.photoType ? <span class={`pp-type pp-type--${row.photoType.toLowerCase()}`}>{row.photoType}</span> : <CellText value="" />
          ) : (
            <CellText value={column.key === "sourceLabel" ? row.sourceLabel : row.date} />
          ),
      })),
    [],
  );

  const [filters, setFilters] = useState<PhotoFilters>(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(true);
  // Newest photo first.
  const [sortKey, setSortKey] = useState<string | null>("date");
  const [sortDir, setSortDir] = useState(-1);

  const filtered = useMemo(() => filterPhotos(rows, filters), [rows, filters]);

  const chips = [
    ...(filters.from || filters.to
      ? [{ id: "date", label: `Date attached: ${formatDateRangeLabel(filters.from, filters.to)}`, onRemove: () => setFilters((f) => ({ ...f, from: "", to: "" })) }]
      : []),
    ...(filters.kinds.length ? [{ id: "kinds", label: `Source: ${filters.kinds.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, kinds: [] })) }] : []),
    ...(filters.excludedKinds.length
      ? [{ id: "kinds-x", label: `Source: not ${filters.excludedKinds.join(", ")}`, onRemove: () => setFilters((f) => ({ ...f, excludedKinds: [] })) }]
      : []),
  ];

  function toggleSort(key: string) {
    if (key === "photo") return;
    if (key === sortKey) setSortDir((dir) => -dir);
    else {
      setSortKey(key);
      // A date sorts newest first on its first click; text A–Z.
      setSortDir(key === "date" ? -1 : 1);
    }
  }

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <div class="ap-report-header__row">
          <div class="ap-report-header__titles">
            <div class="ap-report-header__title-line">
              <h1 class="ap-page-title">Photos</h1>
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

      {error ? <div class="rounded-md border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-900">Data load warning: {error}</div> : null}

      <FilterPanel open={filtersOpen} onOpenChange={setFiltersOpen} chips={chips} onClearAll={() => setFilters(EMPTY_FILTERS)}>
        <div class="ap-filter-groups">
          <div class="ap-filter-group" role="group" aria-labelledby="pp-group-photos">
            <h3 class="ap-filter-group__title" id="pp-group-photos">
              Photos
            </h3>
            <div class="ap-filter-group__fields">
              <div class="ap-filter-field">
                <span class="ap-filters-popover__label">Date attached</span>
                <DateRangePicker from={filters.from} to={filters.to} label="Date attached" onChange={(next) => setFilters((f) => ({ ...f, from: next.from, to: next.to }))} />
              </div>
              <CheckboxDropdown
                id="pp-source"
                label="Source"
                options={KIND_CHOICES}
                selected={filters.kinds}
                excluded={filters.excludedKinds}
                onChange={(kinds, excludedKinds) => setFilters((f) => ({ ...f, kinds, excludedKinds }))}
                placeholder="All sources"
                emptyMessage="No sources."
              />
            </div>
          </div>
        </div>
      </FilterPanel>

      <VirtualDataTable
        rows={filtered}
        columns={tableColumns}
        rowId="id"
        rowHeight={88}
        minVisibleRows={6}
        loadDelayMs={0}
        showSearchBar={false}
        searchDebounceMs={0}
        controlledSort={{ sortKey: sortKey as keyof PhotoRow & string, sortDir, toggleSort }}
        sortRows={sortPhotos}
        viewKey={`${sortKey ?? ""}\0${sortDir}`}
        emptyMessage="No photos match these filters."
        countLabel={(total) => `${total.toLocaleString()} ${total === 1 ? "photo" : "photos"}`}
        onRowClick={openRow}
      />

      {open ? <PhotoDialog row={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
