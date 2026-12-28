/** @jsxImportSource preact */
import { useEffect, useMemo, useState } from "preact/hooks";
import { spaProjectPath, spaPropertyPath } from "../lib/spaLinks";
import { ChevronRight, FileText, Search } from "lucide-preact";
import { FilterPanel, printPage, usePrintMode, type TableColumn } from "../../table-preact";
import { fetchProjectPage } from "../lib/fetchPayload";
import { buildForecastCsv, downloadCsv, exportFilename } from "../lib/exportProjects";
import {
  BUDGETED_CAPEX_TYPE,
  buildForecastReport,
  fiscalBasisLabel,
  fiveYearProjectView,
  fiveYearSpanChip,
  forecastDateRange,
  forecastMoney,
  forecastRangeProblem,
  FORECAST_COLUMNS,
  FORECAST_SORT_TICKET,
  FORECAST_SORT_YEAR,
  FORECAST_YEAR_OPTIONS,
  forecastWindowLabel,
  forecastYears,
  lockForecastFilters,
  waterfallSteps,
  withForecastWindow,
  type ForecastProperty,
  type ForecastReport,
} from "../lib/fiveYearForecast";
import { formatDateRangeLabel, todayIso, type BudgetYearSettings } from "../lib/projectDate";
import {
  buildProjectFilterChips,
  EMPTY_PROJECT_FILTERS,
  excludedValues,
  listFilterIds,
  supervisorFilterOptions,
  withoutHiddenPropertyTypes,
  subStatusFilterOptions,
  withoutHiddenPreviousOwnerships,
  withoutHiddenSubStatuses,
  type ProjectFilters,
} from "../lib/projectFilters";
import { applyProjectView } from "../lib/projectView";
import { snapshotsEqual, type SavedReportSnapshot } from "../lib/savedReports";
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from "../lib/staticFilterOptions";
import { useFilterCatalog } from "../lib/useFilterCatalog";
import type { SavedReportsApi } from "../lib/useSavedReports";
import { useMediaQuery } from "../lib/useMediaQuery";
import { useDebouncedValue, type ReportDoc, type ReportDataProps } from "../ReportPage";
import type { Project, ProjectTableRow } from "../types";
import { ColumnVisibilityMenu, type ToggleableColumnKey } from "./ColumnVisibilityMenu";
import { ExpectedDateRangePicker } from "./ExpectedDateRangePicker";
import { ExportMenu } from "./ExportMenu";
import { ProjectFilterFields, type ProjectFilterFieldOptions } from "./ProjectFilterFields";
import { ProjectFiltersPopover } from "./ProjectFiltersPopover";
import { ReportHeader } from "./ReportHeader";

interface FiveYearForecastProps extends ReportDataProps {
  doc: ReportDoc;
  budgetYear: BudgetYearSettings;
  savedReports: SavedReportsApi;
  onBack: () => void;
  onSavedAs: (id: string) => void;
  onRemoved: () => void;
}

type OptionalColumnKey = "supervisor" | "type" | "priority" | "status" | "subStatus";

const OPTIONAL_COLUMNS: Array<{ key: OptionalColumnKey; label: string }> = [
  { key: "supervisor", label: "Supervisor" },
  { key: "type", label: "Type" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "subStatus", label: "Sub status" },
];
const MENU_COLUMNS = OPTIONAL_COLUMNS as TableColumn<ProjectTableRow>[];
const SEARCH_KEYS = [
  "ticketNumber",
  "propertyName",
  "propertyNumber",
  "description",
  "asset",
  "status",
  "subStatus",
  "type",
  "priority",
  "supervisor",
];
const TYPE_CHOICES = [BUDGETED_CAPEX_TYPE];
const SEARCH_DEBOUNCE_MS = 300;

function isTypeChip(id: string): boolean {
  return id === "types" || id === "types-excluded";
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div class="ap-fc-kpi">
      <p class="ap-fc-kpi__label">{label}</p>
      <p class="ap-fc-kpi__value">{value}</p>
      <p class="ap-fc-kpi__note">{note}</p>
    </div>
  );
}

function Waterfall({ report, title }: { report: ForecastReport<ProjectTableRow>; title: string }) {
  const steps = waterfallSteps(report);
  const summary = steps.map((step) => `${step.label} ${forecastMoney(step.amount)}`).join(", ");
  return (
    <figure class="ap-fc-chart">
      <figcaption class="ap-fc-chart__head">
        <span class="ap-fc-chart__title">{title}</span>
        <span class="ap-fc-chart__hint">Each year steps down from the last, top-left to bottom-right; the final bar is the forecast total</span>
      </figcaption>
      <div
        class="ap-fc-chart__plot"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(56px, 1fr))` }}
        role="img"
        aria-label={`${title}: ${summary}`}
      >
        {steps.map((step) => (
          <div key={`track-${step.label}`} class="ap-fc-chart__track">
            <div
              class={"ap-fc-chart__bar" + (step.isTotal ? " ap-fc-chart__bar--total" : "")}
              style={{ top: `${step.topPercent}%`, height: `${step.heightPercent}%` }}
            />
            {step.isTotal ? null : (
              <div class="ap-fc-chart__connector" style={{ top: `${step.topPercent + step.heightPercent}%` }} />
            )}
          </div>
        ))}
        {steps.map((step) => (
          <div key={`label-${step.label}`} class="ap-fc-chart__label">
            <strong>{step.label}</strong>
            <span>{forecastMoney(step.amount)}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

function PropertyName({ property }: { property: ForecastProperty<ProjectTableRow> }) {
  // GitSite port: links open SPA routes (the route wrapper turns plain clicks into router navigation).
  const href = spaPropertyPath(property.viewUrl);
  if (!href) return <span class="ap-fc-group__name">{property.propertyName}</span>;
  return (
    <a class="ap-ticket-link ap-fc-group__name" href={href} title={`Open ${property.propertyName}`}>
      {property.propertyName}
    </a>
  );
}

function PropertyHeading({
  property,
  open,
  onToggle,
}: {
  property: ForecastProperty<ProjectTableRow>;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <span class="ap-fc-group">
      {property.projects.length > 0 ? (
        <button
          type="button"
          class="ap-forecast-toggle"
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} projects for ${property.propertyName}`}
          onClick={onToggle}
        >
          <ChevronRight
            size={16}
            strokeWidth={2}
            aria-hidden={true}
            class={"ap-forecast-toggle__icon" + (open ? " ap-forecast-toggle__icon--open" : "")}
          />
        </button>
      ) : (
        <span class="ap-forecast-toggle ap-forecast-toggle--spacer" aria-hidden={true} />
      )}
      <PropertyName property={property} />
      {property.propertyNumber ? <span class="ap-fc-group__number">#{property.propertyNumber}</span> : null}
      {property.ownership ? <span class="ap-fc-group__meta">{property.ownership}</span> : null}
      {property.supervisors.length > 0 ? (
        <span class="ap-fc-group__meta">Supervisor: {property.supervisors.join("; ")}</span>
      ) : null}
      <span class="ap-fc-group__meta">{plural(property.projects.length, "project")}</span>
    </span>
  );
}

function ForecastTable({
  report,
  optional,
  showCumulative,
  isOpen,
  onToggle,
}: {
  report: ForecastReport<ProjectTableRow>;
  optional: typeof OPTIONAL_COLUMNS;
  showCumulative: boolean;
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
}) {
  const textColumns = 3 + optional.length;
  const { years } = report;
  return (
    // shortcut: renders every project row, because print needs them all; virtualize if an org's forecast reaches thousands of rows.
    <div class="ap-fc-table-wrap">
      <table class="ap-fc-table">
        <thead>
          <tr>
            <th scope="col">Ticket #</th>
            <th scope="col">Asset</th>
            <th scope="col">Description</th>
            {optional.map((column) => (
              <th key={column.key} scope="col">
                {column.label}
              </th>
            ))}
            {years.map((year) => (
              <th key={year.label} scope="col" class="ap-fc-money">
                {year.label}
              </th>
            ))}
            <th scope="col" class="ap-fc-money">
              Total
            </th>
          </tr>
        </thead>
        {report.properties.map((property) => {
          const open = isOpen(property.key);
          return (
            <tbody key={property.key}>
              <tr class="ap-fc-table__group">
                <th scope="rowgroup" colSpan={textColumns + years.length}>
                  <PropertyHeading property={property} open={open} onToggle={() => onToggle(property.key)} />
                </th>
                <td class="ap-fc-money">{forecastMoney(property.total)}</td>
              </tr>
              {open
                ? property.projects.map((project) => (
                    <tr key={project.row.id}>
                      <td class="ap-fc-table__nowrap">
                        {spaProjectPath(project.row) ? (
                          <a class="ap-ticket-link" href={spaProjectPath(project.row)}>
                            {project.row.ticketNumber || "Open project"}
                          </a>
                        ) : (
                          project.row.ticketNumber
                        )}
                      </td>
                      <td>{project.row.asset}</td>
                      <td class="ap-fc-table__description">{project.row.description}</td>
                      {optional.map((column) => (
                        <td key={column.key}>{project.row[column.key]}</td>
                      ))}
                      {years.map((year, index) =>
                        index === project.yearIndex ? (
                          <td key={year.label} class="ap-fc-money">
                            <span class="ap-fc-spend">{forecastMoney(project.amount)}</span>
                          </td>
                        ) : (
                          <td key={year.label} />
                        ),
                      )}
                      <td class="ap-fc-money">{forecastMoney(project.amount)}</td>
                    </tr>
                  ))
                : null}
              {open && property.projects.length > 0 ? (
                <tr class="ap-fc-table__subtotal">
                  <th scope="row" colSpan={textColumns}>
                    {property.propertyNumber || property.propertyName} totals
                  </th>
                  {property.amounts.map((amount, index) => (
                    <td key={years[index].label} class="ap-fc-money">
                      {forecastMoney(amount)}
                    </td>
                  ))}
                  <td class="ap-fc-money">{forecastMoney(property.total)}</td>
                </tr>
              ) : null}
            </tbody>
          );
        })}
        <tfoot>
          <tr class="ap-fc-table__grand">
            <th scope="row" colSpan={textColumns}>
              Grand total
            </th>
            {report.totals.map((total, index) => (
              <td key={years[index].label} class="ap-fc-money">
                {forecastMoney(total)}
              </td>
            ))}
            <td class="ap-fc-money">{forecastMoney(report.grandTotal)}</td>
          </tr>
          {showCumulative ? (
            <tr class="ap-fc-table__cumulative">
              <th scope="row" colSpan={textColumns}>
                Cumulative through year
              </th>
              {report.cumulative.map((total, index) => (
                <td key={years[index].label} class="ap-fc-money">
                  {forecastMoney(total)}
                </td>
              ))}
              <td class="ap-fc-money">{forecastMoney(report.grandTotal)}</td>
            </tr>
          ) : null}
        </tfoot>
      </table>
    </div>
  );
}

function ForecastMobile({
  report,
  isOpen,
  onToggle,
}: {
  report: ForecastReport<ProjectTableRow>;
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
}) {
  return (
    <div class="ap-fc-mobile">
      {report.properties.map((property) => (
        <section key={property.key}>
          <div class="ap-fc-mobile__group">
            <PropertyHeading
              property={property}
              open={isOpen(property.key)}
              onToggle={() => onToggle(property.key)}
            />
            <strong>{forecastMoney(property.total)}</strong>
          </div>
          {isOpen(property.key)
            ? property.projects.map((project) => (
                <article key={project.row.id} class="property-mobile-card">
                  <div class="property-mobile-card__body">
                    <h3 class="property-mobile-card__name">
                      {spaProjectPath(project.row) ? (
                        <a class="ap-ticket-link" href={spaProjectPath(project.row)}>
                          {project.row.ticketNumber || "Open project"}
                        </a>
                      ) : (
                        project.row.ticketNumber
                      )}
                    </h3>
                    <p class="property-mobile-card__meta">{project.row.asset}</p>
                    <p class="property-mobile-card__meta">{project.row.description}</p>
                    <p class="property-mobile-card__meta">
                      {report.years[project.yearIndex].label}: {forecastMoney(project.amount)}
                    </p>
                  </div>
                </article>
              ))
            : null}
        </section>
      ))}
    </div>
  );
}

export function FiveYearForecast({
  doc,
  budgetYear,
  savedReports,
  onBack,
  onSavedAs,
  onRemoved,
  projects: initialProjects = [],
  initialComplete = false,
}: FiveYearForecastProps) {
  const isMobile = useMediaQuery("screen and (max-width: 767px)");
  const printing = usePrintMode();
  const today = useMemo(() => todayIso(), []);
  // A saved 5 Year report opens on today's window without reading as edited.
  const baseline = useMemo(() => withForecastWindow(doc.snapshot, today, budgetYear), [budgetYear, doc.snapshot, today]);
  const [view, setView] = useState<SavedReportSnapshot>(baseline);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialComplete);
  const catalogState = useFilterCatalog(initialComplete ? initialProjects : null);
  const catalog = catalogState.catalog;

  const forecast = view.forecast!;
  const filters = useMemo(
    () =>
      catalog
        ? withoutHiddenSubStatuses(
            withoutHiddenPreviousOwnerships(withoutHiddenPropertyTypes(view.filters, catalog.propertyTypes), catalog.previousOwnerships),
            catalog.subStatuses,
          )
        : view.filters,
    [catalog, view.filters],
  );
  const years = useMemo(() => forecastYears(forecast, today, budgetYear), [budgetYear, forecast, today]);
  const rangeProblem = forecastRangeProblem(forecast);
  const fetchKey = years.length > 0 ? `${years[0].from}|${years[years.length - 1].to}` : "";

  useEffect(() => {
    if (initialComplete || !fetchKey) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchProjectPage({ offset: 0, limit: null, source: "capex", view: fiveYearProjectView(years) }, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setProjects(payload.projects);
        setError(payload.error);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        setProjects([]);
        setError(caught instanceof Error ? caught.message : "Could not load the forecast.");
        setLoading(false);
      });
    return () => controller.abort();
    // `years` is rebuilt whenever the settings change; refetch only when its dates do.
  }, [fetchKey, initialComplete]);

  const search = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);
  const matchingRows = useMemo(
    () =>
      applyProjectView(projects, {
        source: "capex",
        sortKey: null,
        sortDir: 1,
        filters,
        search,
        searchKeys: SEARCH_KEYS,
      }),
    [filters, projects, search],
  );
  // Listing $0 properties only makes sense when nothing narrows the report to certain projects.
  const zeroProperties = useMemo(() => {
    if (forecast.hideEmpty || search) return [];
    const picked = filters.properties;
    const excluded = excludedValues(filters, "properties");
    return (catalog?.properties ?? []).filter(
      (name) => (picked.length === 0 || picked.includes(name)) && !excluded.includes(name),
    );
  }, [catalog, filters, forecast.hideEmpty, search]);
  const report = useMemo(
    () =>
      buildForecastReport(matchingRows, years, {
        sort: view.sortKey,
        propertyNames: zeroProperties,
        propertyPages: catalog?.propertyPages ?? [],
      }),
    [catalog, matchingRows, view.sortKey, years, zeroProperties],
  );

  const optional = OPTIONAL_COLUMNS.filter((column) => view.columns.includes(column.key));
  const visibleKeys = useMemo(() => new Set(view.columns), [view.columns]);
  const isOpen = (key: string) => printing || !collapsed.has(key);
  const toggleOpen = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  function patchForecast(partial: Partial<typeof forecast>) {
    setView((current) => withForecastWindow({ ...current, forecast: { ...current.forecast!, ...partial } }, today, budgetYear));
  }
  function patchFilters(next: ProjectFilters) {
    setView((current) => ({
      ...current,
      filters: {
        ...lockForecastFilters(next),
        expectedDateFrom: current.filters.expectedDateFrom,
        expectedDateTo: current.filters.expectedDateTo,
      },
    }));
  }
  function toggleColumn(key: ToggleableColumnKey) {
    setView((current) => ({
      ...current,
      columns: current.columns.includes(key)
        ? current.columns.filter((column) => column !== key)
        : [...current.columns, key],
    }));
  }
  function resetColumns() {
    setView((current) =>
      withForecastWindow(
        { ...current, columns: [...FORECAST_COLUMNS], forecast: { ...current.forecast!, cumulative: true, hideEmpty: true } },
        today,
        budgetYear,
      ),
    );
  }
  function pickWindow(value: string) {
    if (value !== "custom") {
      patchForecast({ years: Number(value), from: "", to: "" });
      return;
    }
    const range = forecastDateRange(forecast, years);
    patchForecast({ years: null, from: range.from, to: range.to });
  }
  function clearAll() {
    setView((current) =>
      withForecastWindow(
        {
          ...current,
          filters: EMPTY_PROJECT_FILTERS,
          forecast: { ...current.forecast!, years: 5, from: "", to: "", yearBasis: "calendar" },
        },
        today,
        budgetYear,
      ),
    );
  }
  function exportReport(includeProjectLink: boolean) {
    const columns = [
      { key: "ticketNumber" as const, label: "Ticket #" },
      { key: "asset" as const, label: "Asset" },
      { key: "description" as const, label: "Description" },
      ...optional,
    ];
    const csv = buildForecastCsv({ report, columns, includeProjectLink, origin: window.location.origin });
    downloadCsv(exportFilename(doc.name), csv);
  }

  const chipLabels = useMemo(() => {
    const units = new Map((catalog?.units ?? []).map((unit) => [unit.id, unit.label]));
    const people = new Map((catalog?.people ?? []).map((person) => [person.id, person.label]));
    return { units, people };
  }, [catalog]);
  const filterChips = buildProjectFilterChips(filters, chipLabels).filter((chip) => !isTypeChip(chip.id));
  const windowLabel = rangeProblem ? "Custom" : forecastWindowLabel(forecast, years);
  const fiscalLabel = fiscalBasisLabel(budgetYear);
  const chips = [
    {
      id: "forecast",
      label: `Forecast: ${windowLabel}`,
      onRemove: () => patchForecast({ years: 5, from: "", to: "" }),
    },
    ...(forecast.yearBasis === "fiscal" && fiscalLabel
      ? [
          {
            id: "year-basis",
            label: `Year basis: ${fiscalLabel}`,
            onRemove: () => patchForecast({ yearBasis: "calendar" }),
          },
        ]
      : []),
    ...filterChips.map((chip) => ({
      id: chip.id,
      label: chip.label,
      onRemove: () => patchFilters(chip.onRemove(filters)),
    })),
  ];

  const fieldOptions: ProjectFilterFieldOptions = {
    statusOptions: STATUS_OPTIONS,
    typeOptions: TYPE_CHOICES,
    propertyOptions: catalog?.properties ?? [],
    supervisorOptions: supervisorFilterOptions(
      catalog?.supervisors ?? [],
      projects,
      listFilterIds(filters, "supervisors"),
    ),
    priorityOptions: PRIORITY_OPTIONS,
    assetOptions: catalog?.assets ?? [],
    unitOptions: catalog?.units ?? [],
    peopleOptions: catalog?.people ?? [],
    ownershipOptions: catalog?.ownershipEntities ?? [],
    propertyTypeOptions: catalog?.propertyTypes ?? [],
    previousOwnershipOptions: catalog?.previousOwnerships ?? [],
    subStatusOptions: subStatusFilterOptions(catalog?.subStatuses),
    optionsLoading: catalogState.loading,
    supervisorOptionsLoading: loading,
  };

  const range = rangeProblem ? null : forecastDateRange(forecast, years);
  const scope = (
    <>
      <div class="ap-filter-field">
        <label class="ap-filters-popover__label" for="ap-fc-window">
          Forecast
        </label>
        <select
          id="ap-fc-window"
          class="ap-fc-select"
          value={forecast.years == null ? "custom" : String(forecast.years)}
          onChange={(event) => pickWindow((event.currentTarget as HTMLSelectElement).value)}
        >
          {FORECAST_YEAR_OPTIONS.map((count) => (
            <option key={count} value={String(count)}>
              {count} Year
            </option>
          ))}
          <option value="custom">Custom date range</option>
        </select>
        {forecast.years != null && range ? (
          <span class="ap-fc-hint">{formatDateRangeLabel(range.from, range.to)}</span>
        ) : null}
      </div>
      {forecast.years == null ? (
        <div class="ap-filter-field">
          <span class="ap-filters-popover__label">Date range</span>
          <ExpectedDateRangePicker
            from={forecast.from}
            to={forecast.to}
            onChange={({ from, to }) => patchForecast({ from, to })}
          />
        </div>
      ) : null}
      {fiscalLabel ? (
        <div class="ap-filter-field">
          <span class="ap-filters-popover__label" id="ap-fc-basis-label">
            Year basis
          </span>
          <div class="ap-fc-basis" role="group" aria-labelledby="ap-fc-basis-label">
            {(
              [
                { value: "calendar", label: "Calendar" },
                { value: "fiscal", label: fiscalLabel },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                class={"ap-fc-basis__option" + (forecast.yearBasis === option.value ? " ap-fc-basis__option--on" : "")}
                aria-pressed={forecast.yearBasis === option.value}
                onClick={() => patchForecast({ yearBasis: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );

  const toolbarControls = (
    <>
      <div class="ap-desktop-toolbar__search ap-search-field">
        <Search class="ap-search-field__icon" size={16} strokeWidth={2} aria-hidden={true} />
        <input
          type="text"
          placeholder="Search projects"
          aria-label="Search projects"
          value={query}
          onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
          class="ap-search-field__input"
        />
      </div>
      <ColumnVisibilityMenu
        columns={MENU_COLUMNS}
        visibleKeys={visibleKeys}
        open={columnsOpen}
        onOpenChange={setColumnsOpen}
        onToggle={toggleColumn}
        leading={
          <>
            <p class="ap-fc-menu__title">Show columns</p>
            <label class="ap-columns-menu__option">
              <input type="checkbox" checked={true} disabled={true} />
              <span>Ticket #, Asset, Description, years (always shown)</span>
            </label>
          </>
        }
        trailing={
          <>
            <p class="ap-fc-menu__title">Display</p>
            <label class="ap-columns-menu__option">
              <input
                type="checkbox"
                checked={forecast.cumulative}
                onChange={() => patchForecast({ cumulative: !forecast.cumulative })}
              />
              <span>Cumulative (running) totals row</span>
            </label>
            <label class="ap-columns-menu__option">
              <input
                type="checkbox"
                checked={forecast.hideEmpty}
                onChange={() => patchForecast({ hideEmpty: !forecast.hideEmpty })}
              />
              <span>Hide properties with no forecast</span>
            </label>
            <div class="ap-fc-menu__actions">
              <button type="button" class="ap-fc-menu__btn" onClick={resetColumns}>
                Reset
              </button>
              <button type="button" class="ap-fc-menu__btn ap-fc-menu__btn--primary" onClick={() => setColumnsOpen(false)}>
                Done
              </button>
            </div>
          </>
        }
      />
      <ExportMenu
        disabled={loading}
        title={loading ? "Loading projects" : "Export the projects in this report"}
        onExport={exportReport}
      />
      <button
        type="button"
        class="ap-toolbar-btn"
        disabled={loading}
        title={loading ? "Loading projects" : "Opens the print dialog. Choose Save as PDF as the printer."}
        onClick={printPage}
      >
        <FileText size={16} strokeWidth={2} aria-hidden={true} />
        PDF View
      </button>
    </>
  );

  const countsLabel = forecast.years == null ? "Forecast" : `${forecast.years}-Year forecast`;
  const printLabels = chips.map((chip) => chip.label);

  return (
    <div class="ap-wrap flex w-full min-w-0 max-w-full flex-col gap-4 sm:gap-5">
      <ReportHeader
        doc={doc}
        view={view}
        dirty={!snapshotsEqual(baseline, view)}
        printReady={!loading}
        savedReports={savedReports}
        onBack={onBack}
        onReset={() => setView(baseline)}
        onSavedAs={onSavedAs}
        onRemoved={onRemoved}
      />
      {printing ? (
        <dl class="ap-print-meta">
          <div class="ap-print-meta__item">
            <dt>Filters</dt>
            <dd>{printLabels.join(" · ")}</dd>
          </div>
          {search ? (
            <div class="ap-print-meta__item">
              <dt>Search</dt>
              <dd>“{search}”</dd>
            </div>
          ) : null}
          <div class="ap-print-meta__item">
            <dt>Printed</dt>
            <dd>{new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</dd>
          </div>
        </dl>
      ) : null}

      {catalogState.error ? (
        <p class="ap-overview__empty">Filter lists didn't load: {catalogState.error}</p>
      ) : null}

      {isMobile ? (
        <div class="ap-mobile-toolbar">
          <div class="ap-mobile-toolbar__search-row">
            <div class="ap-mobile-toolbar__search ap-search-field">
              <Search class="ap-search-field__icon" size={16} strokeWidth={2} aria-hidden={true} />
              <input
                type="text"
                placeholder="Search projects"
                aria-label="Search projects"
                value={query}
                onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
                class="ap-search-field__input"
              />
            </div>
            <ProjectFiltersPopover
              variant="mobile"
              appliedSource="capex"
              applied={filters}
              {...fieldOptions}
              activeFilterCount={chips.length - 1 /* the Forecast chip is always present */}
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              onApply={(next) => patchFilters(next)}
              scope={scope}
              coreFieldsOnly
            />
          </div>
        </div>
      ) : (
        <FilterPanel
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          chips={chips}
          onClearAll={clearAll}
          controls={toolbarControls}
        >
          <ProjectFilterFields
            idPrefix="forecast-filter"
            source="capex"
            onSourceChange={() => {}}
            filters={filters}
            onPatch={(partial) => patchFilters({ ...filters, ...partial })}
            scope={scope}
            coreFieldsOnly
            {...fieldOptions}
          />
        </FilterPanel>
      )}

      {error ? <p class="ap-overview__empty">{error}</p> : null}
      {rangeProblem ? <p class="ap-overview__empty">{rangeProblem}</p> : null}
      {loading ? <p class="ap-overview__empty">Loading forecast…</p> : null}

      {!loading && !error && !rangeProblem ? (
        <>
          <div class="ap-fc-summary">
            <div class="ap-fc-kpis">
              <Kpi label={countsLabel} value={forecastMoney(report.grandTotal)} note={forecast.years == null ? formatDateRangeLabel(forecast.from, forecast.to) : fiveYearSpanChip(years)} />
              <Kpi
                label={`First year (${report.firstYear?.label ?? "—"})`}
                value={forecastMoney(report.firstYear?.amount ?? 0)}
                note={`${report.firstYear?.sharePercent ?? 0}% of forecast total`}
              />
              <Kpi
                label="Peak year"
                value={report.peakYear?.label ?? "—"}
                note={report.peakYear ? forecastMoney(report.peakYear.amount) : "No forecasted projects"}
              />
              <Kpi
                label="Properties / projects"
                value={`${report.propertyCount.toLocaleString()} / ${report.projectCount.toLocaleString()}`}
                note="With forecasted projects"
              />
            </div>
            <Waterfall report={report} title={forecast.years == null ? "Forecast waterfall" : `${forecast.years}-Year waterfall`} />
          </div>

          <div class="ap-fc-bar">
            <p class="ap-fc-bar__count">
              {plural(report.propertyCount, "property", "properties")} · {plural(report.projectCount, "forecasted project")}
            </p>
            <div class="ap-fc-bar__actions">
              <button type="button" class="ap-fc-link" onClick={() => setCollapsed(new Set())}>
                Expand all
              </button>
              <button
                type="button"
                class="ap-fc-link"
                onClick={() => setCollapsed(new Set(report.properties.map((property) => property.key)))}
              >
                Collapse all
              </button>
              <span class="ap-fc-bar__sort" role="group" aria-label="Sort projects">
                <span>Sort</span>
                {[
                  { key: FORECAST_SORT_YEAR, label: "Waterfall (by year)" },
                  { key: FORECAST_SORT_TICKET, label: "Ticket #" },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    class={"ap-fc-seg" + ((view.sortKey === FORECAST_SORT_TICKET) === (option.key === FORECAST_SORT_TICKET) ? " ap-fc-seg--on" : "")}
                    aria-pressed={(view.sortKey === FORECAST_SORT_TICKET) === (option.key === FORECAST_SORT_TICKET)}
                    onClick={() => setView((current) => ({ ...current, sortKey: option.key }))}
                  >
                    {option.label}
                  </button>
                ))}
              </span>
            </div>
          </div>

          {report.properties.length === 0 ? (
            <p class="ap-overview__empty">No projects match this report's filters or search.</p>
          ) : isMobile && !printing ? (
            <ForecastMobile report={report} isOpen={isOpen} onToggle={toggleOpen} />
          ) : (
            <ForecastTable
              report={report}
              optional={optional}
              showCumulative={forecast.cumulative}
              isOpen={isOpen}
              onToggle={toggleOpen}
            />
          )}
        </>
      ) : null}
    </div>
  );
}
