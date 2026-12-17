/** @jsxImportSource preact */
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Search } from "lucide-preact";
import { FilterPanel, VirtualDataTable, RowCache, type FilterChip } from "../table-preact";
import {
  NO_TABLE_PREFS,
  useRememberedColumns,
  useRememberedFilters,
  type TablePrefsApi,
} from "../table-preact/report";
import {
  ColumnVisibilityMenu,
  DEFAULT_VISIBLE_COLUMN_KEYS,
  filterVisibleColumns,
  TOGGLEABLE_COLUMN_KEYS,
  type ToggleableColumnKey,
} from "./components/ColumnVisibilityMenu";
import { PropertyFiltersInline } from "./components/PropertyFiltersInline";
import { PhotoPreviewModal } from "./components/PropertyPhoto";
import { PropertyMobileCard } from "./components/PropertyMobileCard";
import { buildPropertyColumns } from "./lib/propertyColumns";
import { fetchPropertyOptions, type PropertyFilterOptions } from "./lib/fetchPayload";
import {
  applyPropertyFilters,
  buildPropertyFilterChips,
  collectFilterOptions,
  countActivePropertyFilters,
  EMPTY_PROPERTY_FILTERS,
  type PropertyFilters,
} from "./lib/propertyFilters";
import { PROPERTY_PAGE_SIZE, readPropertyTab, type PropertyPageTab } from "./lib/propertyPageParams";
import { PROPERTY_TABS } from "./lib/propertyTabs";
import {
  readFiltersFromUrl,
  readVisibleColumnsFromUrl,
  writeFiltersAndColumnsToParams,
  urlHasColumnState,
  urlHasFilterState,
} from "./lib/propertyUrlState";
import { dropStaleFilterValues, restorePropertyFilters } from "./lib/propertyTablePrefs";
import { stripBase } from "../../lib/base";
import { spaNavigate, spaPropertyPath } from "./lib/spaLinks";
import { usePropertyPages } from "./lib/usePropertyPages";
import { spreadLevelsForTable } from "./lib/unitFilter";
import type { Property, PropertyTabCounts, PropertyTableRow, UnitTreeNode } from "./types";

interface AppProps {
  properties: Property[];
  levelLabels: string[];
  unitTree: UnitTreeNode[];
  error: string | null;
  loading?: boolean;
  tabCounts?: PropertyTabCounts | null;
  countsLoading?: boolean;
  /** Deferred shell: the table asks /b/propertiesSearch for one page at a time. */
  remote?: boolean;
  /** This user's remembered columns and filters (/b/tablePrefs). */
  prefs?: TablePrefsApi;
}

const EMPTY_OPTIONS: PropertyFilterOptions = {
  cities: [],
  states: [],
  ownershipEntities: [],
  propertyTypes: [],
  managementNames: [],
};

function buildCacheKey(
  tab: PropertyPageTab,
  filters: PropertyFilters,
  rows: PropertyTableRow[],
): string {
  const firstId = rows.length > 0 ? rows[0].id : "";
  const lastId = rows.length > 0 ? rows[rows.length - 1]?.id ?? "" : "";
  return JSON.stringify({ tab, filters, len: rows.length, firstId, lastId });
}

function categoryLabel(tab: PropertyPageTab): string {
  if (tab === "all") return "All";
  return PROPERTY_TABS.find((item) => item.id === tab)?.pillLabel ?? tab;
}

function mergeOptions(remote: PropertyFilterOptions, fromRows: PropertyFilterOptions): PropertyFilterOptions {
  const merge = (left: string[], right: string[]) =>
    [...new Set([...left, ...right].map((value) => value.trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" }),
    );
  return {
    cities: merge(remote.cities, fromRows.cities),
    states: merge(remote.states, fromRows.states),
    ownershipEntities: merge(remote.ownershipEntities, fromRows.ownershipEntities),
    propertyTypes: merge(remote.propertyTypes, fromRows.propertyTypes),
    propertyTypesTruncated: remote.propertyTypesTruncated,
    managementNames: merge(remote.managementNames, fromRows.managementNames),
  };
}

function propertyCountLabel(tab: PropertyPageTab, counts: PropertyTabCounts): string {
  const total =
    tab === "all"
      ? counts.current + counts.acquisition + counts.disposition + counts.deadDeal
      : counts[tab];
  return `${total.toLocaleString()} ${total === 1 ? "property" : "properties"}`;
}

export function App({
  properties,
  levelLabels: _levelLabels,
  unitTree: _unitTree,
  error,
  loading = false,
  tabCounts: prefetchedTabCounts = null,
  countsLoading: _countsLoading = false,
  remote = false,
  prefs = NO_TABLE_PREFS,
}: AppProps) {
  // State in the link wins over remembered state, as it already wins over the defaults.
  const [fromUrl] = useState(() => ({ filters: urlHasFilterState(), columns: urlHasColumnState() }));
  const [remembered] = useState(() =>
    prefs.rememberFilters && !fromUrl.filters ? restorePropertyFilters(prefs.initial.filters) : null,
  );
  const [activeTab, setActiveTab] = useState<PropertyPageTab>(
    () => remembered?.tab ?? readPropertyTab(window.location.search),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<PropertyFilters>(
    () => remembered?.filters ?? readFiltersFromUrl(),
  );
  const rememberedValue = useMemo(() => ({ ...appliedFilters, tab: activeTab }), [appliedFilters, activeTab]);
  useRememberedFilters(prefs, rememberedValue);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const columnPrefs = useMemo<TablePrefsApi>(
    () =>
      fromUrl.columns
        ? { ...prefs, initial: { ...prefs.initial, columns: { visible: [...readVisibleColumnsFromUrl()], known: [] } } }
        : prefs,
    [prefs, fromUrl],
  );
  const {
    visibleKeys,
    setVisibleKeys,
    reset: resetVisibleKeys,
  } = useRememberedColumns(columnPrefs, TOGGLEABLE_COLUMN_KEYS, DEFAULT_VISIBLE_COLUMN_KEYS);
  const visibleColumnKeys = visibleKeys as Set<ToggleableColumnKey>;
  const [sortKey, setSortKey] = useState<(keyof PropertyTableRow & string) | null>("name");
  const [sortDir, setSortDir] = useState(1);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [remoteOptions, setRemoteOptions] = useState<PropertyFilterOptions>(EMPTY_OPTIONS);
  const rowCache = useMemo(() => new RowCache<PropertyTableRow[]>(48), []);

  const pages = usePropertyPages({
    enabled: remote,
    query: {
      tab: activeTab,
      sortKey: sortKey ?? "name",
      sortDir: sortDir < 0 ? "desc" : "asc",
      q: searchQuery,
      filters: appliedFilters,
    },
  });

  const columns = useMemo(() => buildPropertyColumns(setPreviewPhotoUrl), []);
  const visibleColumns = useMemo(
    () => filterVisibleColumns(columns, visibleColumnKeys),
    [columns, visibleColumnKeys],
  );

  const tabScopedRows = useMemo(() => {
    return properties
      .filter((property) => activeTab === "all" || property.categoryExport === activeTab)
      .map((property) => spreadLevelsForTable(property) as PropertyTableRow);
  }, [properties, activeTab]);

  const localRows = useMemo(() => {
    const cacheKey = buildCacheKey(activeTab, appliedFilters, tabScopedRows);
    return rowCache.get(cacheKey, () => applyPropertyFilters(tabScopedRows, appliedFilters));
  }, [activeTab, appliedFilters, rowCache, tabScopedRows]);

  const tableRows = remote
    ? (pages.rows.map((property) => spreadLevelsForTable(property) as PropertyTableRow))
    : localRows;

  const filterOptions = useMemo<PropertyFilterOptions>(() => {
    const fromRows = collectFilterOptions(remote ? tableRows : filtersOpen ? tabScopedRows : []);
    if (!remote) return fromRows;
    return mergeOptions(remoteOptions, fromRows);
  }, [filtersOpen, remote, remoteOptions, tabScopedRows, tableRows]);

  // Remembered list values that are no longer options are dropped once the options are known.
  const pruneRemembered = useRef(remembered !== null);
  useEffect(() => {
    if (!pruneRemembered.current || (remote && remoteOptions === EMPTY_OPTIONS)) return;
    pruneRemembered.current = false;
    const options = remote ? filterOptions : collectFilterOptions(tabScopedRows);
    setAppliedFilters((current) => {
      const next = dropStaleFilterValues(current, options);
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });
  }, [remote, remoteOptions, filterOptions, tabScopedRows]);

  const filterChips = useMemo(() => buildPropertyFilterChips(appliedFilters), [appliedFilters]);
  const appliedChips = useMemo<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    if (activeTab !== "all") {
      chips.push({
        id: "category",
        label: `Category: ${categoryLabel(activeTab)}`,
        onRemove: () => setActiveTab("all"),
      });
    }
    for (const chip of filterChips) {
      chips.push({
        id: chip.id,
        label: chip.label,
        onRemove: () => setAppliedFilters((current) => chip.onRemove(current)),
      });
    }
    return chips;
  }, [activeTab, filterChips]);

  const toggleSort = useCallback((key: keyof PropertyTableRow & string) => {
    if (sortKey === key) {
      setSortDir((dir) => -dir);
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  }, [sortKey]);

  const openProperty = useCallback((row: PropertyTableRow) => {
    // GitSite port: open the SPA property page through the router (was the Relate viewUrl).
    spaNavigate(spaPropertyPath(row));
  }, []);

  useEffect(() => {
    // GitSite port: one router replace (basename stripped) instead of window.history writes.
    const url = new URL(window.location.href);
    writeFiltersAndColumnsToParams(url.searchParams, appliedFilters, visibleColumnKeys);
    if (activeTab === "current") url.searchParams.delete("tab");
    else url.searchParams.set("tab", activeTab);
    const search = url.searchParams.toString();
    const nextUrl = `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      spaNavigate(`${stripBase(url.pathname)}${search ? `?${search}` : ""}${url.hash}`, { replace: true });
    }
  }, [activeTab, appliedFilters, visibleColumnKeys]);

  useEffect(() => {
    if (!remote) return;
    const controller = new AbortController();
    fetchPropertyOptions(activeTab, controller.signal)
      .then((options) => {
        if (!controller.signal.aborted) setRemoteOptions(options);
      })
      .catch(() => {
        // The open page still supplies the dropdowns.
      });
    return () => controller.abort();
  }, [activeTab, remote]);

  useEffect(() => {
    if (!previewPhotoUrl) {
      document.body.classList.remove("property-photo-modal-open");
      return;
    }

    document.body.classList.add("property-photo-modal-open");
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewPhotoUrl(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("property-photo-modal-open");
    };
  }, [previewPhotoUrl]);

  function toggleVisibleColumn(key: ToggleableColumnKey) {
    const next = new Set(visibleColumnKeys);
    if (next.has(key)) {
      if (next.size <= 1) return;
      next.delete(key);
      if (sortKey === key) {
        setSortKey(null);
        setSortDir(1);
      }
    } else {
      next.add(key);
    }
    setVisibleKeys(next);
  }

  function resetColumns() {
    resetVisibleKeys();
    if (sortKey && !(DEFAULT_VISIBLE_COLUMN_KEYS as string[]).includes(sortKey)) {
      setSortKey(null);
      setSortDir(1);
    }
  }

  function clearAllFilters() {
    setActiveTab("all");
    setAppliedFilters(EMPTY_PROPERTY_FILTERS);
  }

  const pageError = error || (remote ? pages.error : null);
  const filtered = countActivePropertyFilters(appliedFilters) > 0 || Boolean(searchQuery.trim());
  const knownTotal =
    remote && !filtered && prefetchedTabCounts ? propertyCountLabel(activeTab, prefetchedTabCounts) : null;

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <header class="ap-report-header">
        <h1 class="ap-page-title">Properties</h1>
        <p class="ap-page-lede">Search and open a property.</p>
      </header>

      {pageError && (
        <div class="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Data load warning: {pageError}
        </div>
      )}

      <FilterPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        chips={appliedChips}
        onClearAll={clearAllFilters}
        rememberFilters={prefs.rememberFilters}
        onRememberFiltersChange={(on) => prefs.setRememberFilters(on, rememberedValue)}
        controls={
          <>
            <div class="ap-search-field">
              <Search class="ap-search-field__icon" size={16} strokeWidth={2} aria-hidden={true} />
              <input
                type="text"
                placeholder="Search properties..."
                value={searchQuery}
                onInput={(event) => setSearchQuery((event.currentTarget as HTMLInputElement).value)}
                class="ap-search-field__input"
              />
            </div>
            <ColumnVisibilityMenu
              columns={columns}
              visibleKeys={visibleColumnKeys}
              open={columnsMenuOpen}
              onOpenChange={setColumnsMenuOpen}
              onToggle={toggleVisibleColumn}
              onReset={resetColumns}
            />
          </>
        }
      >
        <PropertyFiltersInline
          filters={appliedFilters}
          category={activeTab}
          onCategoryChange={setActiveTab}
          cityOptions={filterOptions.cities}
          stateOptions={filterOptions.states}
          ownershipOptions={filterOptions.ownershipEntities}
          propertyTypeOptions={filterOptions.propertyTypes}
          propertyTypesTruncated={filterOptions.propertyTypesTruncated === true}
          managementOptions={filterOptions.managementNames}
          onChange={setAppliedFilters}
        />
      </FilterPanel>

      <VirtualDataTable
        rows={tableRows}
        columns={visibleColumns}
        rowId="id"
        rowHeight={84}
        minVisibleRows={8}
        pageSize={PROPERTY_PAGE_SIZE}
        loadDelayMs={0}
        loading={remote ? pages.loading : loading}
        busy={remote && pages.fetching && !pages.loading}
        searchPlaceholder="Search properties..."
        emptyMessage="No properties match the current filters or search."
        showSearchBar={false}
        controlledSearch={{ query: remote ? "" : searchQuery, onQueryChange: setSearchQuery }}
        controlledSort={{ sortKey, sortDir, toggleSort }}
        preserveRowSlots={remote}
        rowCount={remote ? pages.rowCount : undefined}
        onNeedRows={remote ? pages.needRows : undefined}
        viewKey={remote ? pages.viewKey : `${activeTab}\0${sortKey ?? ""}\0${sortDir}`}
        countLabel={
          remote
            ? () => {
                if (knownTotal) return knownTotal;
                const count = pages.rows.length;
                if (pages.hasMore) return `${count.toLocaleString()}+ properties`;
                return `${count.toLocaleString()} ${count === 1 ? "property" : "properties"}`;
              }
            : undefined
        }
        onRowClick={openProperty}
        renderMobileCard={(row) => (
          <PropertyMobileCard row={row} onPhotoPreview={setPreviewPhotoUrl} />
        )}
      />

      <PhotoPreviewModal fullUrl={previewPhotoUrl} onClose={() => setPreviewPhotoUrl(null)} />
    </div>
  );
}
