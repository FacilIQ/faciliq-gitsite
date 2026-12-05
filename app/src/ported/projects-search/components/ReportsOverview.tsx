/** @jsxImportSource preact */
import { useMemo, useState } from "preact/hooks";
import {
  Building2,
  ChevronRight,
  Globe,
  Lock,
  Plus,
  Search,
  Shapes,
  Wrench,
  type LucideIcon,
} from "lucide-preact";
import {
  buildReportPresets,
  PRESET_GROUPS,
  type PresetGroupId,
  type ReportPreset,
} from "../lib/reportPresets";
import { withForecastWindow } from "../lib/fiveYearForecast";
import { CALENDAR_BUDGET_YEAR, todayIso, type BudgetYearSettings } from "../lib/projectDate";
import { fiscalYearChip, summarizeReport, type ReportSummary } from "../lib/reportSummary";
import { groupReportsForOverview, type SavedReport } from "../lib/savedReports";

const GROUP_ICONS: Record<PresetGroupId, LucideIcon> = {
  capex: Building2,
  rm: Wrench,
  misc: Shapes,
};

function matches(query: string, ...names: string[]): boolean {
  return !query || names.some((name) => name.toLowerCase().includes(query));
}

interface ReportsOverviewProps {
  reports: SavedReport[];
  reportsLoaded: boolean;
  budgetYear?: BudgetYearSettings;
  onOpen: (reportId: string) => void;
  onNew: () => void;
}

function CardChips({ summary }: { summary: ReportSummary }) {
  return (
    <span class="ap-report-card__chips">
      <span class={`ap-source-pill ap-source-pill--${summary.source}`}>{summary.sourceLabel}</span>
      {summary.chips.map((chip) => (
        <span key={chip} class="ap-report-card__chip">
          {chip}
        </span>
      ))}
      {summary.hiddenChipCount > 0 ? (
        <span class="ap-report-card__chip">+{summary.hiddenChipCount}</span>
      ) : null}
    </span>
  );
}

function PresetCard({ preset, onOpen }: { preset: ReportPreset; onOpen: (id: string) => void }) {
  const summary = summarizeReport(preset.snapshot);
  const display = preset.chip
    ? { ...summary, chips: [preset.chip], hiddenChipCount: 0 }
    : preset.datePolicy === "budgetYear" || preset.datePolicy === "nextBudgetYear"
      ? {
          ...summary,
          chips: [
            fiscalYearChip(
              preset.snapshot.filters.expectedDateFrom,
              preset.snapshot.filters.expectedDateTo,
            ),
            ...summary.chips.slice(1),
          ],
        }
      : summary;
  return (
    <button
      type="button"
      class="ap-report-card ap-preset-card"
      title={preset.description}
      aria-label={preset.name}
      onClick={() => onOpen(preset.id)}
    >
      <span class="ap-report-card__top">
        <span class="ap-report-card__name">{preset.name}</span>
        <ChevronRight class="ap-report-card__chevron" size={16} strokeWidth={2} aria-hidden={true} />
      </span>
      <CardChips summary={display} />
    </button>
  );
}

function ReportCard({
  report,
  shared,
  onOpen,
}: {
  report: SavedReport;
  shared: boolean;
  onOpen: (id: string) => void;
}) {
  const summary = summarizeReport(report.snapshot);
  const isPublic = report.source === "org";
  return (
    <button type="button" class="ap-report-card" onClick={() => onOpen(report.id)}>
      <span class="ap-report-card__top">
        <span class="ap-report-card__name">{report.name}</span>
        <ChevronRight class="ap-report-card__chevron" size={16} strokeWidth={2} aria-hidden={true} />
      </span>
      <CardChips summary={summary} />
      <span class="ap-report-card__foot">
        <span class="ap-report-card__visibility">
          {isPublic ? (
            <Globe size={13} strokeWidth={2} aria-hidden={true} />
          ) : (
            <Lock size={13} strokeWidth={2} aria-hidden={true} />
          )}
          {shared ? "Shared with everyone" : isPublic ? "Public" : "Private"}
        </span>
        <span>
          {summary.columnCount} {summary.columnCount === 1 ? "column" : "columns"}
        </span>
      </span>
    </button>
  );
}

export function ReportsOverview({
  reports,
  reportsLoaded,
  budgetYear = CALENDAR_BUDGET_YEAR,
  onOpen,
  onNew,
}: ReportsOverviewProps) {
  const [query, setQuery] = useState("");
  const presets = useMemo(() => buildReportPresets({ budgetYear }), [budgetYear]);
  // A saved year-count forecast moves forward with today, so its card shows today's window.
  const { mine, shared } = useMemo(
    () =>
      groupReportsForOverview(
        reports.map((report) =>
          report.snapshot.forecast
            ? { ...report, snapshot: withForecastWindow(report.snapshot, todayIso(), budgetYear) }
            : report,
        ),
      ),
    [budgetYear, reports],
  );

  const normalized = query.trim().toLowerCase();
  const searching = normalized.length > 0;

  const presetGroups = PRESET_GROUPS.map((group) => ({
    ...group,
    presets: presets.filter(
      (preset) => preset.group === group.id && matches(normalized, preset.name, preset.shortName),
    ),
  })).filter((group) => group.presets.length > 0);
  const presetCount = presetGroups.reduce((total, group) => total + group.presets.length, 0);
  const mineVisible = mine.filter((report) => matches(normalized, report.name));
  const sharedVisible = shared.filter((report) => matches(normalized, report.name));
  const nothingMatches =
    searching && presetCount === 0 && mineVisible.length === 0 && sharedVisible.length === 0;

  return (
    <div class="ap-wrap ap-overview">
      <header class="ap-overview__header">
        <div class="ap-overview__heading">
          <h1 class="ap-page-title">Project Reports</h1>
          <p class="ap-overview__subtitle">Start from a preset, or pick up one of your saved reports.</p>
        </div>
        <div class="ap-overview__actions">
          <div class="ap-search-field ap-overview__search">
            <Search class="ap-search-field__icon" size={16} strokeWidth={2} aria-hidden={true} />
            <input
              type="text"
              placeholder="Search reports"
              aria-label="Search reports"
              value={query}
              onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
              class="ap-search-field__input"
            />
          </div>
          <button type="button" class="ap-overview__new" onClick={onNew}>
            <Plus size={16} strokeWidth={2.25} aria-hidden={true} />
            New Report
          </button>
        </div>
      </header>

      {presetCount > 0 ? (
        <section class="ap-overview__section ap-presets" aria-labelledby="ap-presets-heading">
          <div class="ap-overview__section-label">
            <h2 id="ap-presets-heading" class="ap-overview__section-title">
              Presets
            </h2>
            <span class="ap-overview__count">{presetCount}</span>
          </div>
          <div class="ap-preset-groups">
            {presetGroups.map((group) => {
              const GroupIcon = GROUP_ICONS[group.id];
              return (
                <section key={group.id} class="ap-preset-group" aria-label={`${group.label} presets`}>
                  <div class="ap-preset-group__head">
                    <span class={`ap-overview-tile ap-overview-tile--sm ap-overview-tile--${group.id}`}>
                      <GroupIcon size={15} strokeWidth={2} aria-hidden={true} />
                    </span>
                    <h3 class="ap-preset-group__title">{group.label}</h3>
                  </div>
                  <div class="ap-report-grid">
                    {group.presets.map((preset) => (
                      <PresetCard key={preset.id} preset={preset} onOpen={onOpen} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </section>
      ) : null}

      {!searching || mineVisible.length > 0 ? (
        <section class="ap-overview__section" aria-labelledby="ap-my-reports-heading">
          <div class="ap-overview__section-label">
            <h2 id="ap-my-reports-heading" class="ap-overview__section-title">
              My Reports
            </h2>
            {mine.length > 0 ? <span class="ap-overview__count">{mineVisible.length}</span> : null}
          </div>
          {!reportsLoaded && mine.length === 0 ? (
            <p class="ap-overview__empty">Loading your reports…</p>
          ) : (
            <div class="ap-report-grid">
              {mineVisible.map((report) => (
                <ReportCard key={report.id} report={report} shared={false} onOpen={onOpen} />
              ))}
              {!searching ? (
                <button type="button" class="ap-report-card ap-report-card--new" onClick={onNew}>
                  <span class="ap-overview-tile ap-overview-tile--new">
                    <Plus size={18} strokeWidth={2} aria-hidden={true} />
                  </span>
                  {mine.length === 0 ? "Create your first report" : "Start a new report"}
                </button>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {sharedVisible.length > 0 ? (
        <section class="ap-overview__section" aria-labelledby="ap-shared-reports-heading">
          <div class="ap-overview__section-label">
            <h2 id="ap-shared-reports-heading" class="ap-overview__section-title">
              Shared with me
            </h2>
            <span class="ap-overview__count">{sharedVisible.length}</span>
          </div>
          <div class="ap-report-grid">
            {sharedVisible.map((report) => (
              <ReportCard key={report.id} report={report} shared={true} onOpen={onOpen} />
            ))}
          </div>
        </section>
      ) : null}

      {nothingMatches ? <p class="ap-overview__empty">No reports match “{query.trim()}”.</p> : null}
    </div>
  );
}
