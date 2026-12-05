/** @jsxImportSource preact */
import { useEffect, useState } from "preact/hooks";
import { useSearchParams } from "react-router-dom";
import { TablePrefsGate } from "../table-preact/report";
import { FinancialApp, type FinancialConfig, type FinancialPayload, type FinancialRow } from "./FinancialApp";
import { fetchReport, reportUrl, type ReportResult } from "../site-evaluations/lib/fetchReport";
import * as deposits from "./lib/depositsView";
import * as summaries from "./lib/summariesView";
import type { DepositRow, SummaryRow } from "./types";
import "./styles.css";

/*
 * GitSite mount for the Financial reports (Deposits, MIMO Graphs). The payload comes from the
 * Maestro (action=report) instead of #ap-data. The date range rides in this page's URL as the
 * classic page's minDateVal / maxDateVal; when present the server saves it for the user, as the
 * classic reload did, and without it the server uses the saved range.
 */

export type FinancialKind = "deposits" | "summaries";

const DEPOSITS: FinancialConfig<DepositRow> = {
  title: "Deposits",
  slug: "deposits",
  one: "deposit",
  many: "deposits",
  linkLabel: "Deposit link",
  groupId: "dep-group-date",
  tableId: "deposits",
  columns: deposits.COLUMNS,
  toggleableKeys: deposits.TOGGLEABLE_KEYS,
  widths: {
    ticketNumber: "160px",
    propertyName: "220px",
    propertyNumber: "130px",
    date: "150px",
    cashTotal: "150px",
    checkTotal: "150px",
    depositTotal: "160px",
    documents: "260px",
  },
  moneyKeys: deposits.MONEY_KEYS,
  moneyText: deposits.moneyText,
  cellText: deposits.cellText,
  filterRows: deposits.filterDeposits,
  sortRows: deposits.sortDeposits,
  csvColumns: deposits.csvColumns,
};

const SUMMARIES: FinancialConfig<SummaryRow> = {
  title: "MIMO Graphs",
  slug: "mimo-graphs",
  one: "MIMO graph",
  many: "MIMO graphs",
  linkLabel: "Summary link",
  groupId: "mimo-group-date",
  tableId: "mimo",
  columns: summaries.COLUMNS,
  toggleableKeys: summaries.TOGGLEABLE_KEYS,
  widths: {
    ticketNumber: "160px",
    propertyName: "220px",
    propertyNumber: "130px",
    date: "150px",
    documents: "260px",
  },
  cellText: summaries.cellText,
  filterRows: summaries.filterSummaries,
  sortRows: summaries.sortSummaries,
  csvColumns: summaries.csvColumns,
};

const REPORT: Record<FinancialKind, { name: string; config: FinancialConfig<any> }> = {
  deposits: { name: "deposits", config: DEPOSITS },
  summaries: { name: "financialSummaries", config: SUMMARIES },
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

type LoadState = { status: "loading" } | ReportResult<FinancialPayload<FinancialRow>>;

export function FinancialRoute({ kind }: { kind: FinancialKind }) {
  const { name, config } = REPORT[kind];
  const [searchParams, setSearchParams] = useSearchParams();
  const min = searchParams.get("minDateVal")?.trim() ?? "";
  const max = searchParams.get("maxDateVal")?.trim() ?? "";
  const requestUrl = reportUrl(name, ISO.test(min) && ISO.test(max) ? { minDateVal: min, maxDateVal: max } : {});

  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    document.title = `${config.title} · FacilIQ`;
  }, [config]);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchReport<FinancialPayload<FinancialRow>>(requestUrl, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.status === "ready" && !Array.isArray(result.payload.rows)) {
          setState({ status: "error", message: "The report sent no rows." });
          return;
        }
        setState(result);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
      });
    return () => controller.abort();
  }, [requestUrl, attempt]);

  function onRange(from: string, to: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("minDateVal", from);
      next.set("maxDateVal", to);
      return next;
    });
  }

  return (
    <div id="ap-root" data-app="financial">
      {state.status === "loading" ? (
        <div class="ap-route-state" role="status">
          Loading {config.many}…
        </div>
      ) : state.status === "forbidden" ? (
        <div class="ap-route-state" role="alert">
          Not available for your account.
        </div>
      ) : state.status === "error" ? (
        <div class="ap-route-state ap-route-state--error" role="alert">
          <strong>{config.title} failed to load.</strong> {state.message}{" "}
          <button type="button" class="ap-toolbar-btn" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        // A new payload (new range) starts the app fresh, as the classic reload did.
        <TablePrefsGate key={requestUrl} tableId={config.tableId}>
          {(prefs) => <FinancialApp config={config} payload={state.payload} onRange={onRange} prefs={prefs} />}
        </TablePrefsGate>
      )}
    </div>
  );
}
