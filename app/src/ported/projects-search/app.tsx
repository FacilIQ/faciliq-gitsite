/** @jsxImportSource preact */
import { useMemo } from "preact/hooks";
import { FiveYearForecast } from "./components/FiveYearForecast";
import { ReportsOverview } from "./components/ReportsOverview";
import { ReportPage, type ReportDataProps, type ReportDoc } from "./ReportPage";
import { CALENDAR_BUDGET_YEAR, type BudgetYearSettings } from "./lib/projectDate";
import { findReportPreset } from "./lib/reportPresets";
import { NEW_REPORT_ID, useReportRoute } from "./lib/reportRoute";
import { emptySnapshot } from "./lib/savedReports";
import { useSavedReports, type SavedReportsApi } from "./lib/useSavedReports";
import { reportTableId } from "./lib/rememberedView";
import { TablePrefsGate } from "../table-preact/report";

interface AppProps extends ReportDataProps {
  budgetYear?: BudgetYearSettings;
  /** GitSite port: report opened when the URL names none (per route). */
  defaultReportId?: string;
}

function resolveReportDoc(
  reportId: string,
  savedReports: SavedReportsApi,
  newSnapshot: ReportDoc["snapshot"],
  budgetYear: BudgetYearSettings,
): ReportDoc | "loading" | null {
  if (reportId === NEW_REPORT_ID) {
    return {
      id: NEW_REPORT_ID,
      kind: "new",
      name: "Untitled report",
      description: null,
      snapshot: newSnapshot,
      saved: null,
    };
  }
  const preset = findReportPreset(reportId, { budgetYear });
  if (preset) {
    return {
      id: preset.id,
      kind: "preset",
      name: preset.name,
      description: preset.description,
      snapshot: preset.snapshot,
      saved: null,
    };
  }
  const saved = savedReports.find(reportId);
  if (saved && saved.source !== "default") {
    return {
      id: saved.id,
      kind: "saved",
      name: saved.name,
      description: null,
      snapshot: saved.snapshot,
      saved,
    };
  }
  return savedReports.loaded ? null : "loading";
}

export function App({ budgetYear = CALENDAR_BUDGET_YEAR, defaultReportId, ...data }: AppProps) {
  const { route, visit, navigate, replaceReportId } = useReportRoute(defaultReportId);
  const savedReports = useSavedReports();
  // One fresh "new report" snapshot per visit, so the dirty check has a stable baseline.
  const newSnapshot = useMemo(() => emptySnapshot(), [visit]);

  if (route.page === "overview") {
    return (
      <ReportsOverview
        reports={savedReports.reports}
        reportsLoaded={savedReports.loaded}
        onOpen={(reportId) => navigate({ page: "report", reportId })}
        budgetYear={budgetYear}
        onNew={() => navigate({ page: "report", reportId: NEW_REPORT_ID })}
      />
    );
  }

  const goToOverview = () => navigate({ page: "overview" });
  const doc = resolveReportDoc(route.reportId, savedReports, newSnapshot, budgetYear);

  if (doc === "loading" || doc === null) {
    return (
      <div class="ap-wrap ap-report-missing">
        <nav class="ap-breadcrumb" aria-label="Breadcrumb">
          <button type="button" class="ap-breadcrumb__link" onClick={goToOverview}>
            Project Reports
          </button>
        </nav>
        <p class="ap-overview__empty">
          {doc === "loading"
            ? "Loading report…"
            : "This report doesn’t exist or is no longer shared with you."}
        </p>
      </div>
    );
  }

  if (doc.snapshot.forecast) {
    return (
      <FiveYearForecast
        key={visit}
        {...data}
        doc={doc}
        budgetYear={budgetYear}
        savedReports={savedReports}
        onBack={goToOverview}
        onSavedAs={replaceReportId}
        onRemoved={goToOverview}
      />
    );
  }

  // Each built-in report remembers its own columns and filters; a named saved report keeps its own.
  return (
    <TablePrefsGate key={visit} tableId={reportTableId(doc)}>
      {(prefs) => (
        <ReportPage
          {...data}
          doc={doc}
          prefs={prefs}
          savedReports={savedReports}
          onBack={goToOverview}
          onSavedAs={replaceReportId}
          onRemoved={goToOverview}
        />
      )}
    </TablePrefsGate>
  );
}
